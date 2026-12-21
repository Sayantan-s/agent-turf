import type { AgentGender, ThinkingLevel } from "@/types/agents";

export type { AgentGender, ThinkingLevel };
export const AGENT_NAME_MAX = 40;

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
