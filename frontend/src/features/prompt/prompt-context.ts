import { createContext, use } from "react";
import type { DataNode, JsonKind, TemplateValues } from "./template";

export type StudioTab = "context" | "opening" | "system";

export interface VariableEntry {
  path: string;
  kind: JsonKind;
  preview: string;
  builtin: boolean;
  description?: string;
}

export interface TemplateStatus {
  /** The text the agent gets. */
  template: string;
  /** Differs from the template it came from. */
  edited: boolean;
  unresolved: string[];
}

export interface PromptContextValue {
  state: { studioOpen: boolean; tab: StudioTab };
  actions: {
    openStudio: (tab?: StudioTab) => void;
    closeStudio: () => void;
    setTab: (tab: StudioTab) => void;
  };
  meta: {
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
