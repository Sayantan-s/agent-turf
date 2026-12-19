import { LazyPromptStudio } from "@/features/prompt/lazy-prompt-studio";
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
  return (
    <div className="flex min-h-dvh flex-col lg:h-dvh">
      <TopBar />
      <main className="grid flex-1 grid-cols-1 lg:min-h-0 lg:grid-cols-[320px_minmax(0,1fr)_minmax(360px,400px)]">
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
      <LazyPromptStudio />
    </div>
  );
}
