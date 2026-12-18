import type { TransportKind } from "@/features/call/transports/types";

export type ThinkingLevel = "minimal" | "low" | "medium" | "high";
export type ContextSource = "sample" | "custom";

export interface AgentConfig {
  callerName: string;
  model: string;
  voice: string;
  language: string;
  thinkingLevel: ThinkingLevel;
  transport: TransportKind;
  proactiveAudio: boolean;
  ringback: boolean;
  /** Empty means the backend's default greeting. Supports {{user_name}}. */
  openingLine: string;
  contextSource: ContextSource;
  customContext: string;
}

export const DEFAULT_CONFIG: AgentConfig = {
  callerName: "Rahul",
  model: "gemini-live-1",
  voice: "Fola",
  language: "hi-IN",
  thinkingLevel: "low",
  transport: "webrtc",
  proactiveAudio: false,
  ringback: true,
  openingLine: "",
  contextSource: "sample",
  customContext: "",
};

export const MODEL_OPTIONS = [
  { value: "gemini-live-1", label: "gemini-live-1" },
  { value: "gemini-live-duplex-1", label: "gemini-live-duplex-1" },
] as const;

export const VOICE_OPTIONS = ["Fola", "Puck", "Aoede", "Charon", "Kore", "Fenrir"] as const;

export const LANGUAGE_OPTIONS = [
  { value: "hi-IN", label: "Hindi" },
  { value: "en-IN", label: "English (India)" },
  { value: "en-US", label: "English (US)" },
] as const;

export const THINKING_OPTIONS: readonly ThinkingLevel[] = ["minimal", "low", "medium", "high"];

/** gemini-live-1 waits for input, so the line is opened with a nudge carrying the greeting. */
export const needsOpeningNudge = (model: string) => model === "gemini-live-1";
