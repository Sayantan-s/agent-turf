import { ChevronRight, Sparkles } from "lucide-react";
import { useCallAgentName } from "@/features/agent/use-agent-name";
import { useCall } from "@/features/call/call-context";
import type { ResolvedHighlight } from "@/types/agents";
import { EmptyState } from "./empty-state";

const timeFormat = new Intl.DateTimeFormat(undefined, { timeStyle: "short" });

const SECTION_TITLE = "text-[11px] font-medium tracking-[0.08em] text-muted-foreground uppercase";

const countLabel = (count: number, noun: string) => `${count} ${noun}${count === 1 ? "" : "s"}`;

/** A scalar reads as text; a list as its size and an object as its field count, with the JSON a click away. */
function HighlightValue({ value }: { value: unknown }) {
  if (value === null || value === undefined) return <span className="text-muted-foreground">—</span>;
  if (typeof value !== "object") return <span>{String(value)}</span>;
  const summary = Array.isArray(value)
    ? countLabel(value.length, "item")
    : countLabel(Object.keys(value).length, "field");
  return (
    <details className="group">
      <summary className="inline-flex cursor-pointer list-none items-center gap-1 transition-colors duration-[120ms] hover:text-foreground [&::-webkit-details-marker]:hidden">
        {summary}
        <ChevronRight className="size-3 text-muted-foreground transition-transform duration-[120ms] group-open:rotate-90" aria-hidden />
      </summary>
      <pre className="mt-2 max-h-64 overflow-auto rounded-field border border-border bg-card p-3 font-mono text-[11px] leading-5 text-foreground/80">
        {JSON.stringify(value, null, 2)}
      </pre>
    </details>
  );
}

function HighlightRow({ highlight }: { highlight: ResolvedHighlight }) {
  return (
    <div className="flex flex-col gap-0.5" title={highlight.path}>
      <dt className="text-[11px] text-muted-foreground">{highlight.label}</dt>
      <dd className="text-sm text-foreground tabular-nums">
        <HighlightValue value={highlight.value} />
      </dd>
    </div>
  );
}

export function Highlights() {
  const { session, transport } = useCall();
  const agentName = useCallAgentName();

  if (!session) {
    return (
      <EmptyState icon={<Sparkles />} title="No call yet">
        The values {agentName} is working from show here once a call starts.
      </EmptyState>
    );
  }

  const expires = session.auth_token_expires_at ? new Date(session.auth_token_expires_at) : null;

  return (
    <div className="flex h-full min-h-0 flex-col gap-6 overflow-y-auto px-5 py-5">
      {session.highlights.length > 0 ? (
        <dl className="grid grid-cols-2 gap-x-4 gap-y-4 border-b border-border pb-5">
          {session.highlights.map((highlight, index) => (
            <HighlightRow key={`${highlight.path}-${index}`} highlight={highlight} />
          ))}
        </dl>
      ) : (
        <p className="border-b border-border pb-5 text-xs leading-relaxed text-muted-foreground">
          This agent has no highlights. Add some in setup.
        </p>
      )}

      <section className="flex flex-col gap-3">
        <h3 className={SECTION_TITLE}>Opening line</h3>
        <p className="rounded-panel border border-border bg-card p-4 text-[13px] leading-relaxed text-foreground/90">
          {session.first_message}
        </p>
      </section>

      <section className="flex flex-col gap-3">
        <h3 className={SECTION_TITLE}>Session</h3>
        <dl className="grid grid-cols-[96px_1fr] gap-x-4 gap-y-2 text-xs">
          <dt className="text-muted-foreground">Agent</dt>
          <dd className="truncate text-foreground/85">
            {session.agent_name} · {session.agent_gender === "male" ? "Male" : "Female"}
          </dd>
          <dt className="text-muted-foreground">Interaction</dt>
          <dd className="truncate font-mono text-foreground/85 select-all">{session.interaction_id}</dd>
          <dt className="text-muted-foreground">Model</dt>
          <dd className="font-mono text-foreground/85">{session.model}</dd>
          <dt className="text-muted-foreground">Transport</dt>
          <dd className="text-foreground/85">{transport === "websocket" ? "WebSocket relay" : "WebRTC"}</dd>
          <dt className="text-muted-foreground">Token expires</dt>
          <dd className="text-foreground/85 tabular-nums">{expires ? timeFormat.format(expires) : "—"}</dd>
        </dl>
      </section>
    </div>
  );
}
