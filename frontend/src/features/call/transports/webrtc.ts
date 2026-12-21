import {
  GoogleGenAI,
  type InteractionWebRTCConnection,
  InteractionWebRTCTransport,
} from "@google/genai";
import { createAnalyser } from "@/lib/audio";
import { createAgentEndController, type LiveControlEvent, withAgentEnd } from "./end-call";
import { createTranscriptRouter, type TranscriptEvent } from "./transcript-router";
import type { CallTransport, ConnectOptions } from "./types";

/** Byte-scale deviation from silence that counts as speech; comfort noise stays below it. */
const AUDIBLE_LEVEL = 2;

/**
 * Direct browser ↔ Gemini line over WebRTC, authenticated with the
 * backend-minted ephemeral token. Lowest latency path.
 */
export async function connectWebRtc({
  session,
  audioElement,
  autoEndCall,
  events: callEvents,
}: ConnectOptions): Promise<CallTransport> {
  if (!session.auth_token) {
    throw new Error("The backend did not mint an ephemeral token, so WebRTC can't connect.");
  }

  const mediaStream = await navigator.mediaDevices.getUserMedia({
    audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
  });

  const analysisContext = new AudioContext();
  const callerAnalyser = createAnalyser(analysisContext);
  analysisContext.createMediaStreamSource(mediaStream).connect(callerAnalyser);
  let agentAnalyser: AnalyserNode | null = null;

  const releaseLocal = () => {
    for (const track of mediaStream.getTracks()) track.stop();
    void analysisContext.close();
  };

  const client = new GoogleGenAI({ apiKey: session.auth_token, apiVersion: "v1beta" });
  const transport = new InteractionWebRTCTransport({ mediaStream, audioElement });

  let connection: InteractionWebRTCConnection;
  try {
    connection = await client.interactions.connect(
      session.interaction_id,
      { transport, api_version: "v1beta" },
      { timeout_ms: 30_000 },
    );
  } catch (error) {
    releaseLocal();
    throw error;
  }

  // Remote tracks can arrive after `connect` resolves; attach the analyser when they do.
  const attachAgentAnalyser = () => {
    const remote = transport.remoteMediaStream as MediaStream | undefined;
    if (agentAnalyser || !remote || remote.getAudioTracks().length === 0) return;
    agentAnalyser = createAnalyser(analysisContext);
    analysisContext.createMediaStreamSource(remote).connect(agentAnalyser);
  };
  attachAgentAnalyser();
  const peer = transport.peerConnection as RTCPeerConnection | undefined;
  peer?.addEventListener("track", attachAgentAnalyser);

  let closedLocally = false;

  const levels = new Uint8Array(512);
  const isAgentAudible = () => {
    if (!agentAnalyser) return false;
    agentAnalyser.getByteTimeDomainData(levels);
    return levels.some((level) => Math.abs(level - 128) > AUDIBLE_LEVEL);
  };

  const agentEnd = createAgentEndController({
    enabled: autoEndCall,
    onEvent: callEvents.onEvent,
    sendResult: (callId, name, result) =>
      connection.send({
        event_type: "function_result",
        call_id: callId,
        name,
        result,
      }),
    isAgentAudible,
    onEnd: () => {
      if (!closedLocally) callEvents.onRemoteEnd();
    },
  });
  const events = withAgentEnd(callEvents, agentEnd);
  const routeTranscript = createTranscriptRouter(events);

  void (async () => {
    try {
      for await (const event of connection.receive()) {
        events.onEvent(event.event_type);
        agentEnd.handleEvent(event as LiveControlEvent);
        if (routeTranscript(event as TranscriptEvent)) continue;
        switch (event.event_type) {
          case "output.interrupted":
            events.onInterrupted();
            break;
          case "interaction.completed":
            agentEnd.cancel();
            if (!closedLocally) events.onRemoteEnd();
            break;
          case "error":
            agentEnd.cancel();
            events.onError(event.error?.message ?? "Gemini Live reported an error.");
            break;
          default:
            break;
        }
      }
    } catch (error) {
      agentEnd.cancel();
      if (!closedLocally) {
        events.onError(error instanceof Error ? error.message : "The WebRTC line dropped.");
      }
    }
  })();

  return {
    getAgentAnalyser: () => {
      attachAgentAnalyser();
      return agentAnalyser;
    },
    getCallerAnalyser: () => callerAnalyser,
    setMicMuted: (muted) => {
      connection.transport.setAudioEnabled(!muted);
    },
    setSpeakerMuted: (muted) => {
      audioElement.muted = muted;
    },
    sendText: (text, from = "caller") => {
      if (from === "caller") agentEnd.onCallerText(text);
      return connection.send(text);
    },
    hangUp: async () => {
      closedLocally = true;
      agentEnd.cancel();
      peer?.removeEventListener("track", attachAgentAnalyser);
      // Cut the agent's voice now; the peer connection only closes once cancel has flushed.
      audioElement.srcObject = null;
      try {
        // Not `complete()`: that asks the server to finish the turn and keeps the peer open,
        // so the agent would carry on talking after the caller hung up.
        await connection.cancel();
      } finally {
        releaseLocal();
      }
    },
  };
}