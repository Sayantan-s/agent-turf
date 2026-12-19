import { type ReactNode, useCallback, useEffect, useMemo, useState } from "react";
import { ConfigContext, type ConfigContextValue } from "./config-context";
import { AGENT_NAME_MAX, type AgentConfig, DEFAULT_CONFIG } from "./options";

const STORAGE_KEY = "pfm-playground:config:v2";
const LEGACY_KEY = "pfm-playground:config:v1";

interface LegacyConfig extends Partial<Omit<AgentConfig, "openingLine" | "contextSource">> {
  openingLine?: string;
  contextSource?: "sample" | "custom";
  customContext?: string;
}

/** v1 kept one custom-JSON textarea and an empty-string opening line. */
function migrateLegacy(legacy: LegacyConfig): Partial<AgentConfig> {
  const { openingLine, contextSource, customContext, ...rest } = legacy;
  return {
    ...rest,
    openingLine: openingLine?.trim() ? openingLine : null,
    contextSource: contextSource === "custom" ? "paste" : "sample",
    pastedContext: customContext ?? "",
  };
}

function readStoredConfig(): AgentConfig {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    const legacy = raw ? null : window.localStorage.getItem(LEGACY_KEY);
    const stored: Partial<AgentConfig> = raw
      ? (JSON.parse(raw) as Partial<AgentConfig>)
      : legacy
        ? migrateLegacy(JSON.parse(legacy) as LegacyConfig)
        : {};
    return { ...DEFAULT_CONFIG, ...stored, api: { ...DEFAULT_CONFIG.api, ...stored.api } };
  } catch {
    return DEFAULT_CONFIG;
  }
}

function agentNameError(name: string): string | null {
  const trimmed = name.trim();
  if (!trimmed) return "Give the agent a name.";
  if (trimmed.length > AGENT_NAME_MAX) return `Keep it under ${AGENT_NAME_MAX} characters.`;
  return null;
}

export function ConfigProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState(readStoredConfig);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      window.localStorage.removeItem(LEGACY_KEY);
    } catch {
      // Storage full or disabled: settings just won't persist.
    }
  }, [state]);

  const update = useCallback(<K extends keyof AgentConfig>(key: K, value: AgentConfig[K]) => {
    setState((prev) => (Object.is(prev[key], value) ? prev : { ...prev, [key]: value }));
  }, []);
  const patch = useCallback((values: Partial<AgentConfig>) => setState((prev) => ({ ...prev, ...values })), []);
  const reset = useCallback(() => setState(DEFAULT_CONFIG), []);

  const callerNameError = state.callerName.trim() ? null : "Enter the caller's name.";
  const nameError = agentNameError(state.agentName);

  const value = useMemo<ConfigContextValue>(
    () => ({
      state,
      actions: { update, patch, reset },
      meta: { callerNameError, agentNameError: nameError },
    }),
    [state, update, patch, reset, callerNameError, nameError],
  );

  return <ConfigContext value={value}>{children}</ConfigContext>;
}
