import { createContext, use } from "react";
import type { AgentConfig } from "./options";

export type ContextValidation =
  | { ok: true; value: Record<string, unknown> | undefined }
  | { ok: false; error: string };

export function validateContext(source: AgentConfig["contextSource"], raw: string): ContextValidation {
  if (source === "sample") return { ok: true, value: undefined };
  const text = raw.trim();
  if (!text) return { ok: false, error: "Paste a credit_context JSON object, or switch to the sample." };
  try {
    const parsed: unknown = JSON.parse(text);
    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
      return { ok: false, error: "credit_context must be a JSON object." };
    }
    return { ok: true, value: parsed as Record<string, unknown> };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "Invalid JSON." };
  }
}

export interface ConfigContextValue {
  state: AgentConfig;
  actions: {
    update: <K extends keyof AgentConfig>(key: K, value: AgentConfig[K]) => void;
    reset: () => void;
  };
  meta: {
    context: ContextValidation;
    callerNameError: string | null;
  };
}

export const ConfigContext = createContext<ConfigContextValue | null>(null);

export function useConfig(): ConfigContextValue {
  const value = use(ConfigContext);
  if (!value) throw new Error("useConfig must be used inside <ConfigProvider>.");
  return value;
}
