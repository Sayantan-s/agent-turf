import { Activity } from "lucide-react";
import { memo, useDeferredValue, useMemo, useState } from "react";
import { Switch } from "@/components/motion/switch";
import type { LogEntry } from "@/features/call/call-reducer";
import { useCall, useCallLog } from "@/features/call/call-context";
import { cn } from "@/lib/utils";
import { EmptyState } from "./empty-state";

/** High-volume media events that drown out the protocol story. */
const MEDIA_EVENTS = new Set(["output.audio.append", "step.delta", "output.transcript.delta"]);

const toneFor = (type: string) => {
  if (type.startsWith("call.failed") || type === "error") return "text-hangup";
  if (type.startsWith("call.") || type.startsWith("session.")) return "text-accent";
  if (type.startsWith("interaction.")) return "text-foreground";
  return "text-muted-foreground";
};

const LogRow = memo(function LogRow({ entry, origin }: { entry: LogEntry; origin: number }) {
  const seconds = Math.max(0, (entry.at - origin) / 1000);
  return (
    <li className="grid grid-cols-[52px_1fr_auto] items-baseline gap-3 px-4 py-1 [content-visibility:auto] [contain-intrinsic-size:auto_24px]">
      <span className="text-right text-muted-foreground/70 tabular-nums">+{seconds.toFixed(1)}s</span>
      <span className="min-w-0 truncate">
        <span className={toneFor(entry.type)}>{entry.type}</span>
        {entry.detail ? <span className="text-muted-foreground"> {entry.detail}</span> : null}
      </span>
      {entry.count > 1 ? <span className="text-muted-foreground/70 tabular-nums">×{entry.count}</span> : <span />}
    </li>
  );
});

export function EventLog() {
  const log = useCallLog();
  const { dialedAt } = useCall();
  const [hideMedia, setHideMedia] = useState(true);
  // The log can tick many times a second; let React render it at its own pace.
  const deferred = useDeferredValue(log);

  const visible = useMemo(() => {
    const filtered = hideMedia ? deferred.filter((entry) => !MEDIA_EVENTS.has(entry.type)) : deferred;
    return filtered.toReversed();
  }, [deferred, hideMedia]);

  const origin = dialedAt ?? deferred[0]?.at ?? 0;

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex h-11 shrink-0 items-center justify-between gap-3 border-b border-border px-4">
        <span className="text-xs text-muted-foreground tabular-nums">
          {visible.length} {visible.length === 1 ? "event" : "events"}
        </span>
        <label className="flex items-center gap-2 text-xs text-muted-foreground">
          Hide audio frames
          <Switch ariaLabel="Hide audio frames" checked={hideMedia} onCheckedChange={setHideMedia} />
        </label>
      </div>
      {visible.length === 0 ? (
        <EmptyState icon={<Activity />} title="No events yet">
          Every protocol event on the line is logged here, with timing from the moment you dial.
        </EmptyState>
      ) : (
        // column-reverse keeps the newest row pinned to the bottom without scroll math.
        <ol className={cn("flex min-h-0 flex-1 flex-col-reverse overflow-y-auto py-2 font-mono text-[11.5px] leading-5")}>
          {visible.map((entry) => (
            <LogRow key={entry.id} entry={entry} origin={origin} />
          ))}
        </ol>
      )}
    </div>
  );
}
