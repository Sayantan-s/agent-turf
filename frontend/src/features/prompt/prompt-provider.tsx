import { type ReactNode, useCallback, useEffect, useMemo, useState } from "react";
import { useConfig } from "@/features/config/config-context";
import { useContextData } from "@/features/context/context-data-context";
import { fetchPromptDefaults } from "@/lib/api";
import {
  type DefaultsState,
  PromptContext,
  type PromptContextValue,
  type StudioTab,
  type TemplateStatus,
  type VariableEntry,
} from "./prompt-context";
import { buildDataTree, flattenTree, formatBytes, previewValue, type TemplateValues, unresolvedVariables } from "./template";

/** Defaults never change while the app runs; every mount shares one request. */
let defaultsRequest: ReturnType<typeof fetchPromptDefaults> | null = null;
const loadDefaults = () => (defaultsRequest ??= fetchPromptDefaults().catch((error: unknown) => {
  defaultsRequest = null;
  throw error;
}));

const BUILTIN_ORDER = ["user_name", "agent_name", "agent_gender", "credit_context"] as const;

function templateStatus(
  edit: string | null,
  fallback: string,
  values: TemplateValues,
  data: Record<string, unknown> | null,
): TemplateStatus {
  const template = edit ?? fallback;
  return { template, edited: edit !== null, unresolved: unresolvedVariables(template, values, data ?? {}) };
}

export function PromptProvider({ children }: { children: ReactNode }) {
  const { state: config } = useConfig();
  const { meta: context } = useContextData();

  const [defaults, setDefaults] = useState<DefaultsState>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  const [studioOpen, setStudioOpen] = useState(false);
  const [tab, setTab] = useState<StudioTab>("opening");

  useEffect(() => {
    let cancelled = false;
    loadDefaults()
      .then((value) => !cancelled && setDefaults({ status: "ready", defaults: value }))
      .catch((error: unknown) => {
        if (!cancelled) setDefaults({ status: "error", error: error instanceof Error ? error.message : "Couldn't load the defaults." });
      });
    return () => {
      cancelled = true;
    };
  }, [attempt]);

  const openStudio = useCallback((next?: StudioTab) => {
    if (next) setTab(next);
    setStudioOpen(true);
  }, []);
  const closeStudio = useCallback(() => setStudioOpen(false), []);
  const retryDefaults = useCallback(() => {
    setDefaults({ status: "loading" });
    setAttempt((value) => value + 1);
  }, []);

  const { callerName, agentName, agentGender, openingLine, systemPrompt } = config;
  const data = context.data;

  const values = useMemo<TemplateValues>(
    () => ({
      user_name: callerName.trim(),
      agent_name: agentName.trim(),
      agent_gender: agentGender,
      // The backend falls back to its sample too, so this resolves even before it loads.
      credit_context: data ?? {},
    }),
    [callerName, agentName, agentGender, data],
  );

  const tree = useMemo(() => buildDataTree(data), [data]);

  const catalog = useMemo<VariableEntry[]>(() => {
    const descriptions = defaults.status === "ready" ? defaults.defaults.builtins : {};
    const builtins = BUILTIN_ORDER.map<VariableEntry>((path) => ({
      path,
      kind: path === "credit_context" ? "object" : "string",
      preview:
        path === "credit_context"
          ? context.sizeBytes
            ? `whole JSON · ${formatBytes(context.sizeBytes)}`
            : "whole JSON"
          : previewValue(values[path]),
      builtin: true,
      description: descriptions[path],
    }));
    const fields = flattenTree(tree).map<VariableEntry>((node) => ({
      path: node.path,
      kind: node.kind,
      preview: node.preview,
      builtin: false,
    }));
    return [...builtins, ...fields];
  }, [defaults, values, tree, context.sizeBytes]);

  const ready = defaults.status === "ready" ? defaults.defaults : null;
  const opening = useMemo(
    () => (ready ? templateStatus(openingLine, ready.opening_lines[agentGender], values, data) : null),
    [ready, openingLine, agentGender, values, data],
  );
  const system = useMemo(
    () => (ready ? templateStatus(systemPrompt, ready.system_prompt, values, data) : null),
    [ready, systemPrompt, values, data],
  );

  // The sample source resolves on the backend even if the preview copy failed to load,
  // so only count context paths as missing once there is data to check them against.
  const countable = data !== null || context.source !== "sample";
  const unresolvedCount = countable ? (opening?.unresolved.length ?? 0) + (system?.unresolved.length ?? 0) : 0;

  const value = useMemo<PromptContextValue>(
    () => ({
      state: { studioOpen, tab },
      actions: { openStudio, closeStudio, setTab, retryDefaults },
      meta: { defaults, values, data, tree, catalog, opening, system, unresolvedCount },
    }),
    [studioOpen, tab, openStudio, closeStudio, retryDefaults, defaults, values, data, tree, catalog, opening, system, unresolvedCount],
  );

  return <PromptContext value={value}>{children}</PromptContext>;
}
