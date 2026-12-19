import { createContext, use } from "react";
import type { PromptDefaultsResponse } from "@/types/gemini";
import type { DataNode, JsonKind, TemplateValues } from "./template";

export type StudioTab = "context" | "opening" | "system";

export interface VariableEntry {
  path: string;
  kind: JsonKind;
  preview: string;
  builtin: boolean;
  description?: string;
}

export type DefaultsState =
  | { status: "loading" }
  | { status: "ready"; defaults: PromptDefaultsResponse }
  | { status: "error"; error: string };

export interface TemplateStatus {
  /** The text the agent gets: the user's edit, or the default. */
  template: string;
  edited: boolean;
  unresolved: string[];
}

export interface PromptContextValue {
  state: { studioOpen: boolean; tab: StudioTab };
  actions: {
    openStudio: (tab?: StudioTab) => void;
    closeStudio: () => void;
    setTab: (tab: StudioTab) => void;
    retryDefaults: () => void;
  };
  meta: {
    defaults: DefaultsState;
    values: TemplateValues;
    /** Context JSON the variables resolve against (null while unavailable). */
    data: Record<string, unknown> | null;
    tree: DataNode[];
    catalog: VariableEntry[];
    opening: TemplateStatus | null;
    system: TemplateStatus | null;
    unresolvedCount: number;
  };
}

export const PromptContext = createContext<PromptContextValue | null>(null);

export function usePrompt(): PromptContextValue {
  const value = use(PromptContext);
  if (!value) throw new Error("usePrompt must be used inside <PromptProvider>.");
  return value;
}
