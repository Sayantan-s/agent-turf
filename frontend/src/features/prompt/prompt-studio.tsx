import { Brain, X } from "lucide-react";
import { lazy, Suspense } from "react";
import { Button } from "@/components/motion/button/base";
import { Drawer } from "@/components/motion/drawer";
import { Loader } from "@/components/motion/loader";
import { Tabs, TabsList, TabsTrigger } from "@/components/motion/tabs";
import { useContextData } from "@/features/context/context-data-context";
import { cn } from "@/lib/utils";
import { type StudioTab, usePrompt } from "./prompt-context";
import { StudioFooter, StudioFrame, StudioToolbar, TOUCH_TARGET } from "./studio-frame";
import { loadStudioBody } from "./studio-loader";

const StudioBody = lazy(() => loadStudioBody().then((module) => ({ default: module.StudioBody })));

/**
 * Where prompts get written: the context the agent reads, its opening line and its persona.
 * A wide side drawer, because a prompt needs room the 320px setup column doesn't have.
 * This shell ships with the app so the drawer answers the click at once; the editor loads inside it.
 */
export function PromptStudio() {
  const { state, actions } = usePrompt();

  return (
    <Drawer
      open={state.studioOpen}
      onOpenChange={(open) => (open ? actions.openStudio() : actions.closeStudio())}
      side="right"
      ariaLabel="Prompt studio"
      className="w-full max-w-none max-sm:border-l-0 sm:w-[min(1080px,calc(100vw-40px))]"
    >
      <header className="flex h-14 shrink-0 items-center border-b border-border pr-3 pl-2 sm:pl-6">
        <h2 className="mr-4 shrink-0 text-sm font-medium flex items-center gap-2">
          <Brain size={16} className="shrink-0 text-accent" />
          <span className="hidden sm:inline">Prompt studio</span>
        </h2>
        <StudioTabs />
        <Button
          variant="ghost"
          size="icon"
          onClick={actions.closeStudio}
          aria-label="Close prompt studio"
          className={cn("ml-auto shrink-0", TOUCH_TARGET)}
        >
          <X className="size-4" aria-hidden />
        </Button>
      </header>

      <Suspense fallback={<StudioBodyFallback />}>
        <StudioBody />
      </Suspense>
    </Drawer>
  );
}

function StudioBodyFallback() {
  return (
    <StudioFrame>
      <StudioToolbar description={null} />
      <div className="grid flex-1 place-items-center">
        <Loader />
      </div>
      <StudioFooter />
    </StudioFrame>
  );
}

function StudioTabs() {
  const { state, actions, meta } = usePrompt();
  const context = useContextData();
  const opening = meta.opening?.unresolved.length ?? 0;
  const system = meta.system?.unresolved.length ?? 0;

  return (
    <Tabs<StudioTab> value={state.tab} onValueChange={actions.setTab} variant="underline" className="min-w-0">
      <TabsList wrapperClassName="w-max" className="gap-0 border-b-0">
        <StudioTrigger value="context" issue={context.meta.error ? "needs attention" : null}>
          Context
        </StudioTrigger>
        <StudioTrigger value="opening" issue={opening ? `${opening} unresolved` : null}>
          Opening<span className="hidden sm:inline">&nbsp;line</span>
        </StudioTrigger>
        <StudioTrigger value="system" issue={system ? `${system} unresolved` : null}>
          System<span className="hidden sm:inline">&nbsp;prompt</span>
        </StudioTrigger>
      </TabsList>
    </Tabs>
  );
}

/** A tab the full height of the header. Its issue dot sits in the padding, so it never moves the next tab. */
function StudioTrigger({ value, issue, children }: { value: StudioTab; issue: string | null; children: React.ReactNode }) {
  const { state } = usePrompt();
  return (
    <TabsTrigger
      value={value}
      data-initial-focus={state.tab === value ? "" : undefined}
      className="mb-0 h-[55px] px-3.5 py-0 duration-[120ms] focus-visible:-outline-offset-6"
      indicatorClassName="inset-x-3.5 h-0.5 rounded-full bg-accent"
    >
      {children}
      {issue ? <span role="img" aria-label={issue} className="absolute top-4 right-1.5 size-1.5 rounded-full bg-hangup" /> : null}
    </TabsTrigger>
  );
}
