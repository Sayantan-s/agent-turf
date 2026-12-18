import { cn } from "@/lib/utils";
import { type HealthState, useHealth } from "./use-health";

function healthCopy(health: HealthState): { label: string; tone: "ok" | "warn" | "muted" } {
  if (health.status === "loading") return { label: "Checking backend…", tone: "muted" };
  if (health.status === "unreachable") return { label: "Backend unreachable on :8000", tone: "warn" };
  return health.data.gemini_configured
    ? { label: `Gemini ${health.data.gemini_api_version}`, tone: "ok" }
    : { label: "GEMINI_API_KEY missing", tone: "warn" };
}

export function TopBar() {
  const health = useHealth();
  const { label, tone } = healthCopy(health);

  return (
    <header className="flex h-12 shrink-0 items-center justify-between gap-4 border-b border-border px-5">
      <div className="flex items-center gap-2.5">
        <span aria-hidden className="size-2.5 rounded-full bg-accent" />
        <span className="text-sm font-medium">Voice Playground</span>
        <span className="hidden text-sm text-muted-foreground sm:inline">· Inbound calls</span>
      </div>
      <div
        role="status"
        className={cn(
          "inline-flex items-center gap-2 text-xs",
          tone === "warn" ? "text-warning" : "text-muted-foreground",
        )}
      >
        <span
          aria-hidden
          className={cn(
            "size-1.5 rounded-full",
            tone === "ok" ? "bg-call" : tone === "warn" ? "bg-warning" : "bg-muted-foreground/50",
          )}
        />
        {label}
      </div>
    </header>
  );
}
