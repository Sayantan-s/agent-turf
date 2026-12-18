import { buildLiveWebSocketUrl } from "@/lib/api";
import { PcmAudioPlayer, PcmAudioRecorder } from "@/lib/audio";
import type { LiveServerEvent } from "@/types/gemini";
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
export async function connectWebSocket({ session, events }: ConnectOptions): Promise<CallTransport> {
  const recorder = new PcmAudioRecorder();
  const player = new PcmAudioPlayer(24000);
  const socket = await openSocket(
    buildLiveWebSocketUrl(session.websocket_path, session.auth_token),
  );

  const routeTranscript = createTranscriptRouter(events);
  let closedLocally = false;

  socket.addEventListener("message", (message: MessageEvent<string>) => {
    let event: LiveServerEvent;
    try {
      event = JSON.parse(message.data) as LiveServerEvent;
    } catch {
      events.onEvent("non-json frame");
      return;
    }
    events.onEvent(event.event_type);
    if (routeTranscript(event as TranscriptEvent)) return;

    switch (event.event_type) {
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
        if (!closedLocally) events.onRemoteEnd();
        break;
      case "error":
        events.onError(event.message ?? "Gemini Live reported an error.");
        break;
      default:
        break;
    }
  });

  socket.addEventListener("close", (close) => {
    void recorder.stop();
    if (closedLocally) return;
    if (close.code === 1000) events.onRemoteEnd();
    else events.onError(close.reason || `The relay closed (code ${close.code}).`);
  });

  try {
    await recorder.start((chunk) => {
      if (socket.readyState === WebSocket.OPEN) socket.send(chunk);
    });
  } catch (error) {
    closedLocally = true;
    socket.close();
    await player.close();
    throw error;
  }

  const send = (payload: object) => {
    if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify(payload));
  };

  return {
    getAgentAnalyser: () => player.analyser,
    getCallerAnalyser: () => recorder.analyser,
    setMicMuted: (muted) => recorder.setEnabled(!muted),
    setSpeakerMuted: (muted) => player.setMuted(muted),
    sendText: async (text) => send({ type: "text", text }),
    hangUp: async () => {
      closedLocally = true;
      send({ type: "audio_stream_stop" });
      send({ type: "complete" });
      await recorder.stop();
      socket.close(1000, "caller hung up");
      await player.close();
    },
  };
}
