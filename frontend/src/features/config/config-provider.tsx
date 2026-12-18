import { type ReactNode, useCallback, useEffect, useMemo, useState } from "react";
import { ConfigContext, type ConfigContextValue, validateContext } from "./config-context";
import { type AgentConfig, DEFAULT_CONFIG } from "./options";

const STORAGE_KEY = "pfm-playground:config:v1";

function readStoredConfig(): AgentConfig {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_CONFIG;
    return { ...DEFAULT_CONFIG, ...(JSON.parse(raw) as Partial<AgentConfig>) };
  } catch {
    return DEFAULT_CONFIG;
  }
}

export function ConfigProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState(readStoredConfig);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Storage full or disabled: settings just won't persist.
    }
  }, [state]);

  const update = useCallback(<K extends keyof AgentConfig>(key: K, value: AgentConfig[K]) => {
    setState((prev) => ({ ...prev, [key]: value }));
  }, []);
  const reset = useCallback(() => setState(DEFAULT_CONFIG), []);

  const { contextSource, customContext } = state;
  const context = useMemo(
    () => validateContext(contextSource, customContext),
    [contextSource, customContext],
  );
  const callerNameError = state.callerName.trim() ? null : "Enter the caller's name.";

  const value = useMemo<ConfigContextValue>(
    () => ({ state, actions: { update, reset }, meta: { context, callerNameError } }),
    [state, update, reset, context, callerNameError],
  );

  return <ConfigContext value={value}>{children}</ConfigContext>;
}

