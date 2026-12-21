import { Braces, Eye, RotateCcw } from "lucide-react";
import { useRef, useState } from "react";
import { Button } from "@/components/motion/button/base";
import { Loader } from "@/components/motion/loader";
import { useCall } from "@/features/call/call-context";
import { isInCall } from "@/features/call/call-reducer";
import { useDraftStore } from "@/features/agent/draft-store";
import { useAgentDraft, useDraftActions, useDraftField } from "@/features/agent/use-agent-draft";
import { useContextData } from "@/features/context/context-data-context";
import { ContextSourceEditor } from "@/features/context/context-source-editor";
import { cn } from "@/lib/utils";
import { PromptEditor, type PromptEditorHandle } from "./editor/prompt-editor";
import { ShowValuesContext } from "./editor/variable-display";
import { type StudioTab, type TemplateStatus, usePrompt } from "./prompt-context";
import { Status, STUDIO_SCROLLER, StudioFooter, StudioFrame, StudioToolbar, TOUCH_TARGET } from "./studio-frame";
import { extractVariables, genderMismatch } from "./template";
import { VariablesPanel } from "./variables-panel";

type TemplateTab = Exclude<StudioTab, "context">;

/** True when the prompt uses `{{context}}` or any path into the context JSON. */
function readsContext(template: string, builtins: Record<string, string>): boolean {
  return extractVariables(template).some((path) => path === "context" || !(path in builtins));
}

/** The studio's panes. Loaded on demand, because it carries the editor (TipTap + ProseMirror). */
export function StudioBody() {
  const { state } = usePrompt();
  const { status } = useCall();
  const readOnly = isInCall(status);
  const editorRef = useRef<PromptEditorHandle>(null);
  const [showValues, setShowValues] = useState(false);
  const inserts = state.tab !== "context" && !readOnly;

  return (
    <StudioFrame aside={<VariablesPanel onInsert={inserts ? (path) => editorRef.current?.insertVariable(path) : null} />}>
      {state.tab === "context" ? (
        <ContextPane readOnly={readOnly} />
      ) : (
        <ShowValuesContext value={showValues}>
          <TemplatePane
            key={state.tab}
            tab={state.tab}
            readOnly={readOnly}
            showValues={showValues}
            onShowValuesChange={setShowValues}
            editorRef={editorRef}
          />
        </ShowValuesContext>
      )}
    </StudioFrame>
  );
}

const READ_ONLY = <Status tone="locked">Read-only during the call</Status>;

function ContextPane({ readOnly }: { readOnly: boolean }) {
  const { actions } = usePrompt();
  const { meta } = useContextData();
  const health = meta.error ? (
    <Status tone="error">{meta.error}</Status>
  ) : meta.data ? (
    <Status tone="ok">{meta.fieldCount} fields available</Status>
  ) : (
    <Status tone="muted">Loading…</Status>
  );
  return (
    <>
      <StudioToolbar description="The data the agent reads from. Every field becomes a variable you can use in the opening line and the system prompt." />
      <div className={cn(STUDIO_SCROLLER, "px-5 py-5 sm:px-6")}>
        <div className="max-w-2xl">
          <ContextSourceEditor readOnly={readOnly} />
        </div>
      </div>
      <StudioFooter status={readOnly ? READ_ONLY : health}>
        <Button variant="secondary" size="sm" className={TOUCH_TARGET} onClick={() => actions.setTab("opening")}>
          Next: opening line
        </Button>
      </StudioFooter>
    </>
  );
}

const COPY: Record<TemplateTab, { label: string; description: string; placeholder: string }> = {
  opening: {
    label: "Opening line",
    description: "The first thing the agent says. Keep it to one or two short sentences.",
    placeholder: "What the agent says first… type {{ to add a variable",
  },
  system: {
    label: "System prompt",
    description: "Persona, rules and call flow. Write for speech: the agent reads its replies aloud.",
    placeholder: "Describe who the agent is and how it should talk… type {{ to add a variable",
  },
};

function TemplatePane({
  tab,
  readOnly,
  showValues,
  onShowValuesChange,
  editorRef,
}: {
  tab: TemplateTab;
  readOnly: boolean;
  showValues: boolean;
  onShowValuesChange: (showValues: boolean) => void;
  editorRef: React.RefObject<PromptEditorHandle | null>;
}) {
  const { meta, actions } = usePrompt();
  const autoEndCall = useDraftField("auto_end_call") ?? false;
  const update = useDraftStore((state) => state.update);
  const { resetField } = useDraftActions();
  const { status: draftStatus, error: draftError, retry } = useAgentDraft();
  const template = tab === "opening" ? meta.opening : meta.system;
  const key = tab === "opening" ? "greeting" : "system_prompt";
  const copy = COPY[tab];
  // The backend appends these to whatever is written here, so say so instead of hiding it.
  const description =
    tab === "system" && autoEndCall
      ? "Persona, rules and call flow, written for speech. Hang-up instructions are added for you."
      : copy.description;
  const status = template;
  const onChange = (text: string) => update(key, text);

  return (
    <>
      <StudioToolbar description={description}>
        <Button
          variant="outline"
          size="sm"
          className={TOUCH_TARGET}
          disabled={!status || readOnly}
          onClick={() => editorRef.current?.startVariable()}
        >
          <Braces className="size-3.5" aria-hidden />
          Insert variable
        </Button>
        {/* Not a separate mode: the pills show their values in place and the text stays editable.
            Lit in the same tint as those values while it's on. */}
        <Button
          variant="outline"
          size="sm"
          className={cn(TOUCH_TARGET, showValues && "border-accent/40 bg-accent/15 text-accent hover:bg-accent/20")}
          disabled={!status}
          aria-pressed={showValues}
          title="Show variables as their values"
          onClick={() => onShowValuesChange(!showValues)}
        >
          <Eye className="size-3.5" aria-hidden />
          Preview
        </Button>
      </StudioToolbar>

      <div className={cn(STUDIO_SCROLLER, status && "bg-card")}>
        {draftStatus === "error" ? (
          <div className="flex max-w-md flex-col items-start gap-3 px-5 py-5 sm:px-6">
            <p className="text-sm">Couldn&apos;t load the agent</p>
            <p className="text-xs leading-relaxed text-muted-foreground">{draftError}</p>
            <Button variant="outline" size="sm" onClick={retry}>
              Try again
            </Button>
          </div>
        ) : !status ? (
          <div className="grid h-full place-items-center">
            <Loader />
          </div>
        ) : (
          <PromptEditor
            ref={editorRef}
            value={status.template}
            onChange={onChange}
            editable={!readOnly}
            label={copy.label}
            placeholder={copy.placeholder}
            onEscape={actions.closeStudio}
            // One size for both prompts; the line height leaves room for Devanagari's marks.
            className="min-h-full text-[15px] leading-[1.8] text-foreground/90"
          />
        )}
      </div>

      <StudioFooter status={readOnly ? READ_ONLY : status ? <TemplateHealth tab={tab} status={status} /> : null}>
        <Button
          variant="ghost"
          size="sm"
          className={TOUCH_TARGET}
          disabled={!status?.edited || readOnly}
          onClick={() => resetField(key)}
        >
          <RotateCcw className="size-3" aria-hidden />
          <span>
            Reset<span className="hidden sm:inline"> to template</span>
          </span>
        </Button>
        <Button size="sm" className={TOUCH_TARGET} onClick={actions.closeStudio}>
          Done
        </Button>
      </StudioFooter>
    </>
  );
}

function TemplateHealth({ tab, status }: { tab: TemplateTab; status: TemplateStatus }) {
  const gender = useDraftField("gender") ?? "female";
  const { meta } = useContextData();
  const { builtins } = useAgentDraft();
  if (status.unresolved.length > 0 && meta.data !== null) {
    const [first, ...rest] = status.unresolved;
    return (
      <Status tone="error">
        <code className="font-mono">{`{{${first}}}`}</code>
        {rest.length ? ` and ${rest.length} more aren't` : " isn't"} in the context
      </Status>
    );
  }
  if (tab === "system" && !readsContext(status.template, builtins)) {
    return <Status tone="warning">No context variables: the agent won&apos;t see the data</Status>;
  }
  // The default persona quotes both verb forms on purpose; only the opening line is spoken as-is.
  if (tab === "opening" && genderMismatch(status.template, gender)) {
    return (
      <Status tone="warning">
        Uses {gender === "male" ? "feminine" : "masculine"} verb forms, but the agent speaks as {gender}
      </Status>
    );
  }
  return <Status tone="ok">Every variable resolves</Status>;
}
