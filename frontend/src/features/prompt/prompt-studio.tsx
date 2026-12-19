import { AlertTriangle, Braces, CheckCircle2, Eye, Lock, RotateCcw, X } from "lucide-react";
import { useRef, useState } from "react";
import { Button } from "@/components/motion/button/base";
import { Drawer } from "@/components/motion/drawer";
import { Loader } from "@/components/motion/loader";
import { Tabs, TabsList, TabsTrigger } from "@/components/motion/tabs";
import { isInCall } from "@/features/call/call-reducer";
import { useCall } from "@/features/call/call-context";
import { useConfig } from "@/features/config/config-context";
import { ContextSourceEditor } from "@/features/context/context-source-editor";
import { useContextData } from "@/features/context/context-data-context";
import { cn } from "@/lib/utils";
import { PromptEditor, type PromptEditorHandle } from "./editor/prompt-editor";
import { type StudioTab, type TemplateStatus, usePrompt } from "./prompt-context";
import { TemplatePreview } from "./template-preview";
import { genderMismatch } from "./template";
import { VariablesPanel } from "./variables-panel";

type Mode = "edit" | "preview";

/**
 * Where prompts get written: the context the agent reads, its opening line and its persona.
 * A wide side drawer, because a prompt needs room the 320px setup column doesn't have.
 */
export function PromptStudio() {
  const { state, actions } = usePrompt();
  const { status } = useCall();
  const readOnly = isInCall(status);
  const editorRef = useRef<PromptEditorHandle>(null);
  const editing = state.tab !== "context";

  return (
    <Drawer
      open={state.studioOpen}
      onOpenChange={(open) => (open ? actions.openStudio() : actions.closeStudio())}
      side="right"
      ariaLabel="Prompt studio"
      className="w-full max-w-none sm:w-[min(1080px,calc(100vw-40px))]"
    >
      <header className="flex h-14 shrink-0 items-center gap-4 border-b border-border pr-3 pl-5">
        <h2 className="hidden shrink-0 text-sm font-medium sm:block">Prompt studio</h2>
        <StudioTabs />
        {readOnly ? (
          <span className="hidden shrink-0 items-center gap-1.5 text-xs text-muted-foreground sm:inline-flex">
            <Lock className="size-3" aria-hidden />
            Read-only during the call
          </span>
        ) : null}
        <Button variant="ghost" size="icon" onClick={actions.closeStudio} aria-label="Close prompt studio" className="ml-auto shrink-0">
          <X className="size-4" aria-hidden />
        </Button>
      </header>

      <div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-[minmax(0,1fr)_320px]">
        <main className="flex min-h-0 flex-col">
          {state.tab === "context" ? (
            <ContextPane readOnly={readOnly} />
          ) : (
            <TemplatePane key={state.tab} tab={state.tab} readOnly={readOnly} editorRef={editorRef} />
          )}
        </main>
        <aside className="hidden min-h-0 border-l border-border lg:block" aria-label="Variables">
          <VariablesPanel onInsert={editing && !readOnly ? (path) => editorRef.current?.insertVariable(path) : null} />
        </aside>
      </div>
    </Drawer>
  );
}

function StudioTabs() {
  const { state, actions, meta } = usePrompt();
  const context = useContextData();
  const badge = (count: number) =>
    count > 0 ? (
      <span className="ml-1.5 rounded-full bg-hangup/15 px-1.5 text-[11px] text-hangup tabular-nums" aria-label={`${count} unresolved`}>
        {count}
      </span>
    ) : null;

  return (
    <Tabs<StudioTab> value={state.tab} onValueChange={actions.setTab} variant="underline" className="flex h-full min-w-0 items-end">
      <TabsList wrapperClassName="w-max" className="border-b-0">
        <TabsTrigger value="context">
          Context
          {context.meta.error ? <span className="ml-1.5 size-1.5 rounded-full bg-hangup" aria-label="needs attention" /> : null}
        </TabsTrigger>
        <TabsTrigger value="opening">
          <span className="sm:hidden">Opening</span>
          <span className="hidden sm:inline">Opening line</span>
          {badge(meta.opening?.unresolved.length ?? 0)}
        </TabsTrigger>
        <TabsTrigger value="system">
          <span className="sm:hidden">System</span>
          <span className="hidden sm:inline">System prompt</span>
          {badge(meta.system?.unresolved.length ?? 0)}
        </TabsTrigger>
      </TabsList>
    </Tabs>
  );
}

function ContextPane({ readOnly }: { readOnly: boolean }) {
  const { actions } = usePrompt();
  const context = useContextData();
  return (
    <>
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto flex max-w-2xl flex-col gap-2 px-5 py-6">
          <p className="pb-4 text-[13px] leading-relaxed text-muted-foreground">
            The JSON the agent reads from. Its fields become <code className="font-mono text-foreground/80">{"{{variables}}"}</code> for the
            opening line and the system prompt, and the whole object is <code className="font-mono text-foreground/80">{"{{credit_context}}"}</code>.
          </p>
          <ContextSourceEditor readOnly={readOnly} />
        </div>
      </div>
      <Footer
        status={
          context.meta.error ? (
            <Status tone="error">{context.meta.error}</Status>
          ) : context.meta.data ? (
            <Status tone="ok">{context.meta.fieldCount} fields available</Status>
          ) : (
            <Status tone="muted">Loading…</Status>
          )
        }
      >
        <Button variant="secondary" size="sm" onClick={() => actions.setTab("opening")}>
          Next: opening line
        </Button>
      </Footer>
    </>
  );
}

const COPY: Record<Exclude<StudioTab, "context">, { title: string; label: string; description: string; placeholder: string }> = {
  opening: {
    title: "Opening line",
    label: "Opening line",
    description: "The first thing the agent says when it picks up. Keep it to one or two short sentences.",
    placeholder: "What the agent says first… type {{ to add a variable",
  },
  system: {
    title: "System prompt",
    label: "System prompt",
    description: "The agent's persona, rules and call flow. It's written for speech: no markdown in what it says.",
    placeholder: "Describe who the agent is and how it should talk… type {{ to add a variable",
  },
};

function TemplatePane({
  tab,
  readOnly,
  editorRef,
}: {
  tab: Exclude<StudioTab, "context">;
  readOnly: boolean;
  editorRef: React.RefObject<PromptEditorHandle | null>;
}) {
  const { meta, actions } = usePrompt();
  const { state: config, actions: configActions } = useConfig();
  const [mode, setMode] = useState<Mode>("edit");
  const status = tab === "opening" ? meta.opening : meta.system;
  const key = tab === "opening" ? "openingLine" : "systemPrompt";
  const copy = COPY[tab];

  if (meta.defaults.status === "error") {
    return (
      <div className="grid flex-1 place-items-center p-8 text-center">
        <div className="flex max-w-sm flex-col items-center gap-3">
          <p className="text-sm">Couldn&apos;t load the default prompts</p>
          <p className="text-xs text-muted-foreground">{meta.defaults.error}</p>
          <Button variant="outline" size="sm" onClick={actions.retryDefaults}>
            Try again
          </Button>
        </div>
      </div>
    );
  }
  if (!status || meta.defaults.status !== "ready") {
    return (
      <div className="grid flex-1 place-items-center">
        <Loader />
      </div>
    );
  }

  const fallback = tab === "opening" ? meta.defaults.defaults.opening_lines[config.agentGender] : meta.defaults.defaults.system_prompt;
  // Matching the default again counts as not edited, so a gender switch keeps updating it.
  const onChange = (text: string) => configActions.update(key, text === fallback ? null : text);

  return (
    <>
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 px-5 pt-5 pb-3">
        <div className="flex min-w-0 flex-col gap-0.5">
          <div className="flex items-center gap-2">
            <h3 className="text-sm font-medium">{copy.title}</h3>
            <span className={cn("rounded-full px-2 py-px text-[11px]", status.edited ? "bg-accent/12 text-accent" : "bg-muted text-muted-foreground")}>
              {status.edited ? "Edited" : "Default"}
            </span>
          </div>
          <p className="text-xs text-muted-foreground">{copy.description}</p>
        </div>
        <div className="flex items-center gap-2">
          {mode === "edit" && !readOnly ? (
            <Button variant="ghost" size="sm" onClick={() => editorRef.current?.startVariable()}>
              <Braces className="size-3.5" aria-hidden />
              Variable
            </Button>
          ) : null}
          <Button
            variant={mode === "preview" ? "secondary" : "ghost"}
            size="sm"
            aria-pressed={mode === "preview"}
            onClick={() => setMode(mode === "preview" ? "edit" : "preview")}
          >
            <Eye className="size-3.5" aria-hidden />
            Preview
          </Button>
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-6">
        {mode === "edit" ? (
          <PromptEditor
            ref={editorRef}
            value={status.template}
            onChange={onChange}
            editable={!readOnly}
            label={copy.label}
            placeholder={copy.placeholder}
            onEscape={actions.closeStudio}
            className={cn(
              "min-h-full rounded-field border border-border bg-card px-4 py-3.5 transition-[border-color] duration-[120ms]",
              "hover:border-foreground/15 focus-within:border-accent/60",
              tab === "opening" ? "text-[15px] leading-8" : "text-[13.5px] leading-[1.7]",
            )}
          />
        ) : (
          <TemplatePreview
            template={status.template}
            className={cn(
              "min-h-full rounded-field border border-dashed border-border px-4 py-3.5 text-foreground/90",
              tab === "opening" ? "text-[15px] leading-8" : "text-[13.5px] leading-[1.7]",
            )}
          />
        )}
      </div>

      <Footer status={<TemplateHealth tab={tab} status={status} />}>
        {status.edited && !readOnly ? (
          <Button variant="ghost" size="sm" onClick={() => configActions.update(key, null)}>
            <RotateCcw className="size-3" aria-hidden />
            Reset to default
          </Button>
        ) : null}
        <Button size="sm" onClick={actions.closeStudio}>
          Done
        </Button>
      </Footer>
    </>
  );
}

function TemplateHealth({ tab, status }: { tab: Exclude<StudioTab, "context">; status: TemplateStatus }) {
  const { state: config } = useConfig();
  const { meta } = useContextData();
  if (status.unresolved.length > 0 && (meta.data !== null || meta.source !== "sample")) {
    const [first, ...rest] = status.unresolved;
    return (
      <Status tone="error">
        <code className="font-mono">{`{{${first}}}`}</code>
        {rest.length ? ` and ${rest.length} more don't` : " doesn't"} resolve against the context
      </Status>
    );
  }
  if (tab === "system" && !/\{\{\s*credit_context\s*\}\}/.test(status.template)) {
    return <Status tone="warning">No {"{{credit_context}}"}: the agent won&apos;t see the report</Status>;
  }
  // The default persona quotes both verb forms on purpose; only the opening line is spoken as-is.
  if (tab === "opening" && genderMismatch(status.template, config.agentGender)) {
    return (
      <Status tone="warning">
        Uses {config.agentGender === "male" ? "feminine" : "masculine"} verb forms, but the agent speaks as {config.agentGender}
      </Status>
    );
  }
  return <Status tone="ok">Every variable resolves</Status>;
}

function Footer({ status, children }: { status: React.ReactNode; children: React.ReactNode }) {
  return (
    <footer className="flex min-h-14 shrink-0 flex-wrap items-center justify-between gap-3 border-t border-border px-5 py-2.5">
      <div className="min-w-0 flex-1">{status}</div>
      <div className="flex shrink-0 items-center gap-2">{children}</div>
    </footer>
  );
}

const TONE = {
  ok: { className: "text-muted-foreground", icon: <CheckCircle2 className="size-3.5 shrink-0 text-call" aria-hidden /> },
  warning: { className: "text-warning", icon: <AlertTriangle className="size-3.5 shrink-0" aria-hidden /> },
  error: { className: "text-hangup", icon: <AlertTriangle className="size-3.5 shrink-0" aria-hidden /> },
  muted: { className: "text-muted-foreground", icon: null },
} as const;

function Status({ tone, children }: { tone: keyof typeof TONE; children: React.ReactNode }) {
  return (
    <p className={cn("flex min-w-0 items-center gap-1.5 text-xs", TONE[tone].className)} role={tone === "error" ? "alert" : undefined}>
      {TONE[tone].icon}
      <span className="min-w-0 truncate">{children}</span>
    </p>
  );
}
