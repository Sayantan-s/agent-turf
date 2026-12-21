import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { AgentDefinition, ContextConfig } from "@/types/agents";

/** The agent being edited. Phase 2 swaps this localStorage persistence for the server. */
export interface DraftState {
  templateId: string | null;
  draft: AgentDefinition | null;
}

interface DraftStore extends DraftState {
  update: <K extends keyof AgentDefinition>(key: K, value: AgentDefinition[K]) => void;
  updateContext: (patch: Partial<ContextConfig>) => void;
  replace: (templateId: string, draft: AgentDefinition) => void;
}

const EMPTY: DraftState = { templateId: null, draft: null };

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** Enough shape to render the editor; anything else falls back to the default template. */
export function isStoredDraft(value: unknown): value is DraftState {
  if (!isObject(value) || typeof value.templateId !== "string" || !isObject(value.draft)) return false;
  const { name, system_prompt, greeting, context } = value.draft;
  return (
    typeof name === "string" &&
    typeof system_prompt === "string" &&
    typeof greeting === "string" &&
    isObject(context)
  );
}

export const useDraftStore = create<DraftStore>()(
  persist(
    (set) => ({
      ...EMPTY,
      update: (key, value) =>
        set((state) => (state.draft ? { draft: { ...state.draft, [key]: value } } : state)),
      updateContext: (patch) =>
        set((state) =>
          state.draft ? { draft: { ...state.draft, context: { ...state.draft.context, ...patch } } } : state,
        ),
      replace: (templateId, draft) => set({ templateId, draft }),
    }),
    {
      name: "agent.turf:draft:v1",
      version: 1,
      partialize: ({ templateId, draft }) => ({ templateId, draft }),
      migrate: () => EMPTY,
      merge: (persisted, current) => ({ ...current, ...(isStoredDraft(persisted) ? persisted : EMPTY) }),
    },
  ),
);
