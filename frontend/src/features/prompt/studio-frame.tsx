import { AlertTriangle, CheckCircle2, Lock } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/** Extends a small control's touch area to 44px without growing the layout. */
export const TOUCH_TARGET = "relative before:absolute before:-inset-1.5 before:content-['']";

/** A pane's scroll area. `touch-pan-y` leaves sideways swipes to the drawer, which closes on them. */
export const STUDIO_SCROLLER = "min-h-0 flex-1 touch-pan-y touch-pinch-zoom overflow-y-auto overscroll-contain [scrollbar-gutter:stable]";

/**
 * The one layout every studio tab shares: a toolbar, a scrolling surface and a footer, with
 * the variables beside them. The bars are the same height on every tab and while loading,
 * so switching tabs or finishing a load never moves a control.
 */
export function StudioFrame({ children, aside }: { children: ReactNode; aside?: ReactNode }) {
  return (
    <div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-[minmax(0,1fr)_320px]">
      <main className="flex min-h-0 min-w-0 flex-col">{children}</main>
      <aside className="hidden min-h-0 border-l border-border lg:block" aria-label="Variables">
        {aside}
      </aside>
    </div>
  );
}

export function StudioToolbar({ description, children }: { description: ReactNode; children?: ReactNode }) {
  return (
    <div className="flex shrink-0 flex-col gap-3 border-b border-border px-5 py-3 sm:min-h-16 sm:flex-row sm:items-center sm:justify-between sm:gap-6 sm:px-6">
      <p className="min-w-0 text-xs leading-relaxed text-pretty text-muted-foreground sm:flex-1">{description}</p>
      {children ? <div className="grid shrink-0 grid-cols-2 gap-2 sm:flex">{children}</div> : null}
    </div>
  );
}

/** The footer holds two lines of status, so a longer message never makes it taller. */
export function StudioFooter({ status, children }: { status?: ReactNode; children?: ReactNode }) {
  return (
    <footer className="flex min-h-15 shrink-0 items-center justify-between gap-4 border-t border-border px-5 py-2.5 sm:px-6">
      <div className="min-w-0 flex-1">{status}</div>
      <div className="flex shrink-0 items-center gap-2">{children}</div>
    </footer>
  );
}

const TONE = {
  ok: { className: "text-muted-foreground", icon: <CheckCircle2 className="mt-px size-3.5 shrink-0 text-call" aria-hidden /> },
  warning: { className: "text-warning", icon: <AlertTriangle className="mt-px size-3.5 shrink-0" aria-hidden /> },
  error: { className: "text-hangup", icon: <AlertTriangle className="mt-px size-3.5 shrink-0" aria-hidden /> },
  locked: { className: "text-muted-foreground", icon: <Lock className="mt-px size-3.5 shrink-0" aria-hidden /> },
  muted: { className: "text-muted-foreground", icon: null },
} as const;

export function Status({ tone, children }: { tone: keyof typeof TONE; children: ReactNode }) {
  return (
    <p className={cn("flex min-w-0 items-start gap-1.5 text-xs leading-4", TONE[tone].className)} role={tone === "error" ? "alert" : undefined}>
      {TONE[tone].icon}
      <span className="line-clamp-2 min-w-0 wrap-anywhere">{children}</span>
    </p>
  );
}
