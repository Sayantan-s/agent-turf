import type { TransportKind } from "@/features/call/transports/types";
import type { AgentGender } from "@/types/gemini";

export type { AgentGender };
export type ThinkingLevel = "minimal" | "low" | "medium" | "high";
export type ContextSource = "sample" | "paste" | "api";

export interface HeaderRow {
  id: string;
  key: string;
  value: string;
}

export interface ApiRequestConfig {
  method: "GET" | "POST";
  url: string;
  headers: HeaderRow[];
  /** JSON text, sent with POST only. */
  body: string;
}

export interface AgentConfig {
  agentName: string;
  agentGender: AgentGender;
  callerName: string;
  model: string;
  voice: string;
  language: string;
  thinkingLevel: ThinkingLevel;
  transport: TransportKind;
  proactiveAudio: boolean;
  ringback: boolean;
  /** The agent hangs up once the conversation is over. Independent of the system prompt. */
  autoEndCall: boolean;
  /** null means the backend's default greeting for the agent's gender. */
  openingLine: string | null;
  /** null means the backend's default persona prompt. */
  systemPrompt: string | null;
  contextSource: ContextSource;
  pastedContext: string;
  api: ApiRequestConfig;
  /** Fetch the API again while the call dials, so the agent reads fresh data. */
  refetchOnCall: boolean;
}

export const DEFAULT_AGENT_NAME = "Ayushi";
export const AGENT_NAME_MAX = 40;

export const DEFAULT_CONFIG: AgentConfig = {
  agentName: DEFAULT_AGENT_NAME,
  agentGender: "female",
  callerName: "Rahul",
  model: "gemini-live-1",
  voice: "Fola",
  language: "hi-IN",
  thinkingLevel: "low",
  transport: "webrtc",
  proactiveAudio: false,
  ringback: true,
  autoEndCall: true,
  openingLine: null,
  systemPrompt: null,
  contextSource: "sample",
  pastedContext: "",
  api: { method: "GET", url: "", headers: [], body: "" },
  refetchOnCall: false,
};

export const MODEL_OPTIONS = [
  { value: "gemini-live-1", label: "gemini-live-1" },
  { value: "gemini-live-duplex-1", label: "gemini-live-duplex-1" },
] as const;

/** Each voice's register, so switching the agent's gender can suggest a matching voice. */
export const VOICE_GENDER = {
  Fola: "female",
  Aoede: "female",
  Kore: "female",
  Puck: "male",
  Charon: "male",
  Fenrir: "male",
} as const satisfies Record<string, AgentGender>;

export const VOICE_OPTIONS = Object.keys(VOICE_GENDER) as (keyof typeof VOICE_GENDER)[];
export const DEFAULT_VOICE: Record<AgentGender, string> = { female: "Fola", male: "Puck" };

export const voiceGender = (voice: string): AgentGender | null =>
  (VOICE_GENDER as Record<string, AgentGender>)[voice] ?? null;

export const LANGUAGE_OPTIONS = [
  { value: "hi-IN", label: "Hindi" },
  { value: "en-IN", label: "English (India)" },
  { value: "en-US", label: "English (US)" },
] as const;

export const THINKING_OPTIONS: readonly ThinkingLevel[] = ["minimal", "low", "medium", "high"];

/** gemini-live-1 waits for input, so the line is opened with a nudge carrying the greeting. */
export const needsOpeningNudge = (model: string) => model === "gemini-live-1";
