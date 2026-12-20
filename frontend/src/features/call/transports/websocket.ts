import { buildLiveWebSocketUrl } from "@/lib/api";
import { PcmAudioPlayer, PcmAudioRecorder } from "@/lib/audio";
import type { LiveServerEvent } from "@/types/gemini";
import { createAgentEndController, type LiveControlEvent, withAgentEnd } from "./end-call";
import { createTranscriptRouter, type TranscriptEvent } from "./transcript-router";
import type { CallTransport, ConnectOptions } from "./types";

function openSocket(url: string): Promise<WebSocket> {
  return new Promise((resolve, reject) => {
    const socket = new WebSocket(url);
    socket.binaryType = "arraybuffer";
    const fail = () => reject(new Error("Couldn't open the WebSocket relay."));
    socket.addEventListener("open", () => resolve(socket), { once: true });
    socket.addEventListener("error", fail, { once: true });
  });
}

/**
 * Line relayed through the FastAPI bridge: 16 kHz PCM up as binary frames,
 * 24 kHz PCM down as base64 events.
 */
export async function connectWebSocket({
  session,
  autoEndCall,
  events: callEvents,
}: ConnectOptions): Promise<CallTransport> {
  const recorder = new PcmAudioRecorder();
  const player = new PcmAudioPlayer(24000);
  const socket = await openSocket(
    buildLiveWebSocketUrl(session.websocket_path, session.auth_token),
  );

  let closedLocally = false;

  const send = (payload: object) => {
    if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify(payload));
  };

  const agentEnd = createAgentEndController({
    enabled: autoEndCall,
    onEvent: callEvents.onEvent,
    sendResult: (callId, name, result) =>
      send({
        type: "function_result",
        call_id: callId,
        name,
        result,
      }),
    isAgentAudible: () => player.getRemainingPlaybackMs() > 0,
    onEnd: () => {
      if (!closedLocally) callEvents.onRemoteEnd();
    },
  });
  const events = withAgentEnd(callEvents, agentEnd);
  const routeTranscript = createTranscriptRouter(events);

  // The socket opening only means the relay is up; the call is answered once Gemini says so.
  let answer!: () => void;
  let refuse!: (error: Error) => void;
  const answered = new Promise<void>((resolve, reject) => {
    answer = resolve;
    refuse = reject;
  });
  // Refusals after the call is answered (or abandoned) have nobody waiting on them.
  answered.catch(() => {});
  const answerTimeout = window.setTimeout(
    () => refuse(new Error("Gemini didn't answer within 30 seconds.")),
    30_000,
  );

  socket.addEventListener("message", (message: MessageEvent<string>) => {
    let event: LiveServerEvent;
    try {
      event = JSON.parse(message.data) as LiveServerEvent;
    } catch {
      events.onEvent("non-json frame");
      return;
    }
    events.onEvent(event.event_type);
    agentEnd.handleEvent(event as LiveControlEvent);
    if (routeTranscript(event as TranscriptEvent)) return;

    switch (event.event_type) {
      case "interaction.connected":
        answer();
        break;
      case "step.delta":
        if (event.delta?.type === "audio" && event.delta.data) {
          player.enqueueBase64Pcm(event.delta.data);
        }
        break;
      case "output.audio.append":
        if (event.data) player.enqueueBase64Pcm(event.data);
        break;
      case "output.interrupted":
        player.interrupt();
        events.onInterrupted();
        break;
      case "interaction.completed":
        agentEnd.cancel();
        if (!closedLocally) events.onRemoteEnd();
        break;
      case "error": {
        agentEnd.cancel();
        const message = event.message ?? "Gemini Live reported an error.";
        refuse(new Error(message));
        events.onError(message);
        break;
      }
      default:
        break;
    }
  });

  socket.addEventListener("close", (close) => {
    agentEnd.cancel();
    void recorder.stop();
    refuse(new Error(close.reason || "The relay closed before the call was answered."));
    if (closedLocally) return;
    if (close.code === 1000) events.onRemoteEnd();
    else events.onError(close.reason || `The relay closed (code ${close.code}).`);
  });

  try {
    await recorder.start((chunk) => {
      if (socket.readyState === WebSocket.OPEN) socket.send(chunk);
    });
    await answered;
  } catch (error) {
    closedLocally = true;
    agentEnd.cancel();
    socket.close();
    await recorder.stop();
    await player.close();
    throw error;
  } finally {
    window.clearTimeout(answerTimeout);
  }

  return {
    getAgentAnalyser: () => player.analyser,
    getCallerAnalyser: () => recorder.analyser,
    setMicMuted: (muted) => recorder.setEnabled(!muted),
    setSpeakerMuted: (muted) => player.setMuted(muted),
    sendText: async (text, from = "caller") => {
      if (from === "caller") agentEnd.onCallerText(text);
      send({ type: "text", text });
    },
    hangUp: async () => {
      closedLocally = true;
      agentEnd.cancel();
      send({ type: "audio_stream_stop" });
      send({ type: "complete" });
      await recorder.stop();
      socket.close(1000, "caller hung up");
      await player.close();
    },
  };
}
