import type { CreditCallSessionResponse } from "@/types/gemini";

export type Speaker = "agent" | "caller";

/** Signals every transport reports back to the call controller. */
export interface TransportEvents {
  /** Raw protocol event, for the event log. */
  onEvent: (type: string, detail?: string) => void;
  onTranscriptDelta: (turnId: string, speaker: Speaker, text: string) => void;
  onTranscriptEnd: (turnId: string) => void;
  /** Caller barged in; queued agent speech was dropped. */
  onInterrupted: () => void;
  /** The remote side finished the interaction. */
  onRemoteEnd: () => void;
  onError: (message: string) => void;
}

/** A live phone line to the agent, independent of how audio travels. */
export interface CallTransport {
  /** Analyser on the agent's voice, once audio is flowing. */
  getAgentAnalyser: () => AnalyserNode | null;
  /** Analyser on the caller's microphone. */
  getCallerAnalyser: () => AnalyserNode | null;
  setMicMuted: (muted: boolean) => void;
  setSpeakerMuted: (muted: boolean) => void;
  sendText: (text: string) => Promise<void>;
  hangUp: () => Promise<void>;
}

export interface ConnectOptions {
  session: CreditCallSessionResponse;
  audioElement: HTMLAudioElement;
  events: TransportEvents;
}

export type TransportKind = "webrtc" | "websocket";
