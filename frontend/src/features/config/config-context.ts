import { createContext, use } from "react";
import type { AgentConfig } from "./options";

export interface ConfigContextValue {
  state: AgentConfig;
  actions: {
    update: <K extends keyof AgentConfig>(key: K, value: AgentConfig[K]) => void;
    /** Several fields in one render, e.g. a saved agent's name, gender and voice. */
    patch: (values: Partial<AgentConfig>) => void;
    reset: () => void;
  };
  meta: {
    callerNameError: string | null;
    agentNameError: string | null;
  };
}

export const ConfigContext = createContext<ConfigContextValue | null>(null);

export function useConfig(): ConfigContextValue {
  const value = use(ConfigContext);
  if (!value) throw new Error("useConfig must be used inside <ConfigProvider>.");
  return value;
}
