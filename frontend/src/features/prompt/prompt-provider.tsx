import { type ReactNode, useCallback, useMemo, useState } from "react";
import { useAgentDraft, useDraftEdited, useDraftField } from "@/features/agent/use-agent-draft";
import { useContextData } from "@/features/context/context-data-context";
import { usePrefsStore } from "@/features/playground/prefs-store";
import {
  PromptContext,
  type PromptContextValue,
  type StudioTab,
  type TemplateStatus,
  type VariableEntry,
} from "./prompt-context";
import { buildDataTree, flattenTree, formatBytes, previewValue, type TemplateValues, unresolvedVariables } from "./template";

const BUILTIN_ORDER = ["caller_name", "agent_name", "agent_gender", "context"] as const;

function templateStatus(
  template: string,
  edited: boolean,
  values: TemplateValues,
  data: Record<string, unknown> | null,
): TemplateStatus {
  return { template, edited, unresolved: unresolvedVariables(template, values, data ?? {}) };
}

export function PromptProvider({ children }: { children: ReactNode }) {
  const { builtins } = useAgentDraft();
  const callerName = usePrefsStore((state) => state.callerName);
  const agentName = useDraftField("name") ?? "";
  const agentGender = useDraftField("gender") ?? "female";
  const greeting = useDraftField("greeting");
  const systemPrompt = useDraftField("system_prompt");
  const { greetingEdited, systemPromptEdited } = useDraftEdited();
  const { meta: context } = useContextData();

  const [studioOpen, setStudioOpen] = useState(false);
  const [tab, setTab] = useState<StudioTab>("opening");

  const openStudio = useCallback((next?: StudioTab) => {
    if (next) setTab(next);
    setStudioOpen(true);
  }, []);
  const closeStudio = useCallback(() => setStudioOpen(false), []);

  const data = context.data;

  const values = useMemo<TemplateValues>(
    () => ({
      caller_name: callerName.trim(),
      agent_name: agentName.trim(),
      agent_gender: agentGender,
      context: data ?? {},
    }),
    [callerName, agentName, agentGender, data],
  );

  const tree = useMemo(() => buildDataTree(data), [data]);

  const catalog = useMemo<VariableEntry[]>(() => {
    const entries = BUILTIN_ORDER.map<VariableEntry>((path) => ({
      path,
      kind: path === "context" ? "object" : "string",
      preview:
        path === "context"
          ? context.sizeBytes
            ? `whole JSON · ${formatBytes(context.sizeBytes)}`
            : "whole JSON"
          : previewValue(values[path]),
      builtin: true,
      description: builtins[path],
    }));
    const fields = flattenTree(tree).map<VariableEntry>((node) => ({
      path: node.path,
      kind: node.kind,
      preview: node.preview,
      builtin: false,
    }));
    return [...entries, ...fields];
  }, [builtins, values, tree, context.sizeBytes]);

  const opening = useMemo(
    () => (greeting === undefined ? null : templateStatus(greeting, greetingEdited, values, data)),
    [greeting, greetingEdited, values, data],
  );
  const system = useMemo(
    () => (systemPrompt === undefined ? null : templateStatus(systemPrompt, systemPromptEdited, values, data)),
    [systemPrompt, systemPromptEdited, values, data],
  );

  // Context paths can only be checked once there is data to check them against.
  const countable = data !== null;
  const unresolvedCount = countable ? (opening?.unresolved.length ?? 0) + (system?.unresolved.length ?? 0) : 0;

  const value = useMemo<PromptContextValue>(
    () => ({
      state: { studioOpen, tab },
      actions: { openStudio, closeStudio, setTab },
      meta: { values, data, tree, catalog, opening, system, unresolvedCount },
    }),
    [studioOpen, tab, openStudio, closeStudio, values, data, tree, catalog, opening, system, unresolvedCount],
  );

  return <PromptContext value={value}>{children}</PromptContext>;
}
