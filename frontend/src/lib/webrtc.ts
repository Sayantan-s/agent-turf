import {
  GoogleGenAI,
  InteractionWebRTCConnection,
  InteractionWebRTCTransport,
} from "@google/genai";

export interface WebRtcLiveCallbacks {
  onEventType?: (eventType: string) => void;
  onTranscript?: (source: string, text: string) => void;
  onStatusUpdate?: (status: string) => void;
  onCompleted?: () => void;
  onError?: (message: string) => void;
}

export interface WebRtcLiveHandle {
  session: InteractionWebRTCConnection;
  setMuted: (muted: boolean) => boolean;
  sendText: (text: string) => Promise<void>;
  stop: () => Promise<void>;
}

export async function connectLiveWebRtc(
  interactionId: string,
  authToken: string,
  audioElement: HTMLAudioElement,
  callbacks: WebRtcLiveCallbacks,
): Promise<WebRtcLiveHandle> {
  const mediaStream = await navigator.mediaDevices.getUserMedia({
    audio: {
      echoCancellation: true,
      noiseSuppression: true,
      autoGainControl: true,
    },
  });

  const clientAi = new GoogleGenAI({ apiKey: authToken, apiVersion: "v1beta" });
  const transport = new InteractionWebRTCTransport({ mediaStream, audioElement });

  let session: InteractionWebRTCConnection;
  try {
    session = await clientAi.interactions.connect(
      interactionId,
      {
        transport,
        api_version: "v1beta",
      },
      { timeout_ms: 30_000 },
    );
  } catch (err) {
    for (const track of mediaStream.getTracks()) {
      track.stop();
    }
    throw err;
  }

  const transcripts = new Map<string, { source: string; parts: string[] }>();

  void (async () => {
    try {
      for await (const event of session.receive()) {
        callbacks.onEventType?.(event.event_type);

        if (event.event_type === "output.transcript.start") {
          if (event.transcript_id) {
            transcripts.set(event.transcript_id, {
              source: event.source ?? "model",
              parts: [],
            });
          }
        } else if (
          event.event_type === "output.transcript.delta" &&
          event.transcription_type !== "interim" &&
          event.text &&
          event.transcript_id
        ) {
          transcripts.get(event.transcript_id)?.parts.push(event.text);
        } else if (event.event_type === "output.transcript.stop") {
          if (event.transcript_id) {
            const entry = transcripts.get(event.transcript_id);
            if (entry) {
              const fullText = entry.parts.join("").trim();
              if (fullText) {
                callbacks.onTranscript?.(entry.source, fullText);
              }
              transcripts.delete(event.transcript_id);
            }
          }
        } else if (event.event_type === "interaction.status_update") {
          if (event.status) {
            callbacks.onStatusUpdate?.(event.status);
          }
        } else if (event.event_type === "interaction.completed") {
          callbacks.onCompleted?.();
        } else if (event.event_type === "error") {
          const message = event.error?.message ?? "Gemini Live WebRTC server error";
          callbacks.onError?.(message);
        }
      }
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : "WebRTC receive loop ended with error";
      callbacks.onError?.(message);
    }
  })();

  return {
    session,
    setMuted: (muted: boolean) => session.transport.setAudioEnabled(!muted),
    sendText: (text: string) => session.send(text),
    stop: async () => {
      try {
        await session.complete();
      } finally {
        for (const track of mediaStream.getTracks()) {
          track.stop();
        }
      }
    },
  };
}
