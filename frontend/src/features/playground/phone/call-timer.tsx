import { useEffect, useState } from "react";
import { formatDuration } from "@/lib/format";

/** Ticks once a second in isolation, so the rest of the phone never re-renders for the clock. */
export function CallTimer({ since }: { since: number }) {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  return (
    <time className="tabular-nums" dateTime={`PT${Math.floor((now - since) / 1000)}S`}>
      {formatDuration(now - since)}
    </time>
  );
}
