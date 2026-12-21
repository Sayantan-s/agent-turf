import { Button } from "@/components/motion/button/base";
import { Loader } from "@/components/motion/loader";
import { useAgentDraft, useBootDraft } from "@/features/agent/use-agent-draft";
import { PromptStudio } from "@/features/prompt/prompt-studio";
import { Inspector } from "./inspector/inspector";
import {
  PhoneControls,
  PhoneFooter,
  PhoneIdentity,
  PhoneLine,
  PhoneOrb,
  PhoneRoot,
} from "./phone/phone";
import { SetupPanel } from "./setup/setup-panel";
import { TopBar } from "./top-bar";

/**
 * Three working areas: setup (left) → the call itself (centre) → what happened (right).
 * Below `lg` they stack with the phone first, so the primary action is always the first thing.
 */
export function Playground() {
  useBootDraft();
  const { status, error, retry } = useAgentDraft();

  return (
    <div className="flex min-h-dvh flex-col lg:h-dvh">
      <TopBar />
      {status === "ready" ? <Workspace /> : <Boot error={status === "error" ? error : null} onRetry={retry} />}
    </div>
  );
}

/** Until the agent loads there's nothing to set up or call, so the panels wait for it. */
function Boot({ error, onRetry }: { error: string | null; onRetry: () => void }) {
  return (
    <main className="grid flex-1 place-items-center px-6">
      {error ? (
        <div role="alert" className="flex max-w-sm flex-col items-center gap-3 text-center">
          <p className="text-sm">Couldn&apos;t load the agent</p>
          <p className="text-xs leading-relaxed text-muted-foreground">{error}</p>
          <Button variant="outline" size="sm" onClick={onRetry}>
            Try again
          </Button>
        </div>
      ) : (
        <Loader />
      )}
    </main>
  );
}

function Workspace() {
  return (
    <>
      <main className="grid flex-1 grid-cols-1 lg:min-h-0 lg:grid-cols-[360px_minmax(0,1fr)_minmax(360px,400px)]">
        <aside aria-label="Agent setup" className="order-3 border-t border-border lg:order-1 lg:min-h-0 lg:border-t-0 lg:border-r">
          <SetupPanel />
        </aside>

        <section aria-label="Call" className="order-1 min-h-[620px] lg:order-2 lg:min-h-0">
          <PhoneRoot>
            <PhoneLine />
            <div className="flex flex-col items-center gap-8">
              <PhoneOrb />
              <PhoneIdentity />
            </div>
            <div className="flex flex-col items-center gap-6">
              <PhoneControls />
              <PhoneFooter />
            </div>
          </PhoneRoot>
        </section>

        <aside
          aria-label="Call inspector"
          className="order-2 h-[480px] border-t border-border lg:order-3 lg:h-auto lg:min-h-0 lg:border-t-0 lg:border-l"
        >
          <Inspector />
        </aside>
      </main>
      <PromptStudio />
    </>
  );
}
