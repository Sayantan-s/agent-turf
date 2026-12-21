import { useCallback, useEffect, useMemo, useRef } from "react";
import { queryClient } from "@/lib/query-client";
import type { AgentDefinition, AgentGender, TemplateDetail, TemplateSummary } from "@/types/agents";
import { useDraftStore } from "./draft-store";
import { AGENT_NAME_MAX, DEFAULT_VOICE, voiceGender } from "./options";
import { templateQuery, useTemplate, useTemplates } from "./queries";

export const DEFAULT_TEMPLATE_ID = "credit-advisor";
const LEGACY_PREFIX = "pfm-playground:";

const EMPTY_TEMPLATES: TemplateSummary[] = [];
const EMPTY_BUILTINS: Record<string, string> = {};

export interface AgentDraftView {
  status: "loading" | "error" | "ready";
  error: string | null;
  draft: AgentDefinition | null;
  template: TemplateDetail | undefined;
  templates: TemplateSummary[];
  builtins: Record<string, string>;
  retry: () => void;
}

/** The draft, its template and the template list, for components that need the whole picture. */
export function useAgentDraft(): AgentDraftView {
  const draft = useDraftStore((state) => state.draft);
  const templateId = useDraftStore((state) => state.templateId);
  const templates = useTemplates();
  const template = useTemplate(templateId);

  const failed = templates.error ?? template.error;
  const status = failed ? "error" : draft && template.data && templates.data ? "ready" : "loading";
  const retry = useCallback(() => {
    void templates.refetch();
    if (templateId) void template.refetch();
  }, [templates, template, templateId]);

  return {
    status,
    error: failed ? failed.message : null,
    draft,
    template: template.data,
    templates: templates.data?.templates ?? EMPTY_TEMPLATES,
    builtins: templates.data?.builtins ?? EMPTY_BUILTINS,
    retry,
  };
}

async function loadTemplateInto(id: string) {
  const detail = await queryClient.fetchQuery(templateQuery(id));
  useDraftStore.getState().replace(id, detail.definition);
}

/**
 * Called once by the playground: clears pre-agent.turf storage, and makes sure the stored draft
 * belongs to a template that still exists, filling fields older drafts lack from that template.
 */
export function useBootDraft() {
  const templates = useTemplates();
  const booted = useRef(false);

  useEffect(() => {
    Object.keys(window.localStorage)
      .filter((key) => key.startsWith(LEGACY_PREFIX))
      .forEach((key) => window.localStorage.removeItem(key));
  }, []);

  useEffect(() => {
    if (booted.current || !templates.data) return;
    booted.current = true;
    const { templateId, draft, replace } = useDraftStore.getState();
    const known = templateId !== null && templates.data.templates.some((t) => t.id === templateId);
    if (!known || !draft) {
      void loadTemplateInto(DEFAULT_TEMPLATE_ID);
      return;
    }
    void queryClient.fetchQuery(templateQuery(templateId)).then(({ definition }) =>
      replace(templateId, {
        ...definition,
        ...draft,
        context: { ...definition.context, ...draft.context },
      }),
    );
  }, [templates.data]);
}

/** One field of the draft; re-renders only when that field changes. */
export function useDraftField<K extends keyof AgentDefinition>(key: K): AgentDefinition[K] | undefined {
  return useDraftStore((state) => state.draft?.[key]);
}

export interface DraftEdits {
  edited: boolean;
  greetingEdited: boolean;
  systemPromptEdited: boolean;
}

export function useDraftEdited(): DraftEdits {
  const draft = useDraftStore((state) => state.draft);
  const templateId = useDraftStore((state) => state.templateId);
  const { data: template } = useTemplate(templateId);
  return useMemo(() => {
    if (!draft || !template) return { edited: false, greetingEdited: false, systemPromptEdited: false };
    const baseline = { ...template.definition, greeting: template.greetings[draft.gender] };
    return {
      edited: JSON.stringify(draft) !== JSON.stringify(baseline),
      greetingEdited: draft.greeting !== template.greetings[draft.gender],
      systemPromptEdited: draft.system_prompt !== template.definition.system_prompt,
    };
  }, [draft, template]);
}

export function useAgentNameError(): string | null {
  return useDraftStore((state) => {
    const name = state.draft?.name.trim() ?? "";
    if (!name) return "Give the agent a name.";
    if (name.length > AGENT_NAME_MAX) return `Keep it under ${AGENT_NAME_MAX} characters.`;
    return null;
  });
}

/** Draft changes that depend on the template: gendered greetings, resets, switching templates. */
export function useDraftActions() {
  const setGender = useCallback((gender: AgentGender) => {
    const { draft, templateId, update } = useDraftStore.getState();
    if (!draft || !templateId) return;
    const template = queryClient.getQueryData(templateQuery(templateId).queryKey);
    const greetingEdited = template ? draft.greeting !== template.greetings[draft.gender] : true;
    update("gender", gender);
    if (template && !greetingEdited) update("greeting", template.greetings[gender]);
    if (voiceGender(draft.voice) !== gender) update("voice", DEFAULT_VOICE[gender]);
  }, []);

  const resetField = useCallback((key: "system_prompt" | "greeting") => {
    const { draft, templateId, update } = useDraftStore.getState();
    if (!draft || !templateId) return;
    const template = queryClient.getQueryData(templateQuery(templateId).queryKey);
    if (!template) return;
    update(key, key === "greeting" ? template.greetings[draft.gender] : template.definition.system_prompt);
  }, []);

  const loadTemplate = useCallback((id: string) => loadTemplateInto(id), []);

  return useMemo(() => ({ setGender, resetField, loadTemplate }), [setGender, resetField, loadTemplate]);
}
