import { FileText } from "lucide-react";
import type { ReactNode } from "react";
import { useCallAgentName } from "@/features/agent/use-agent-name";
import { useCall } from "@/features/call/call-context";
import { cn } from "@/lib/utils";
import type { CreditIssueSummary } from "@/types/gemini";
import { EmptyState } from "./empty-state";

function Stat({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5">
      <dt className="text-[11px] text-muted-foreground">{label}</dt>
      <dd className="text-sm text-foreground tabular-nums">{value}</dd>
    </div>
  );
}

const criticalityTone = (criticality: string) => {
  const value = criticality.toLowerCase();
  if (value.includes("high") || value.includes("critical")) return "bg-hangup/12 text-hangup";
  if (value.includes("medium")) return "bg-warning/12 text-warning";
  return "bg-muted text-muted-foreground";
};

function Issue({ issue }: { issue: CreditIssueSummary }) {
  return (
    <li className="flex flex-col gap-1.5 rounded-panel border border-border bg-card p-4">
      <div className="flex items-center gap-2">
        <span className={cn("rounded-full px-2 py-0.5 text-[11px] capitalize", criticalityTone(issue.criticality))}>
          {issue.criticality || "info"}
        </span>
        <span className="truncate text-[11px] text-muted-foreground">{issue.category}</span>
      </div>
      <p className="text-[13px] leading-relaxed text-foreground/90">{issue.issue}</p>
      {issue.recommendation ? (
        <p className="text-xs leading-relaxed text-muted-foreground">{issue.recommendation}</p>
      ) : null}
    </li>
  );
}

const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: "medium" });
const timeFormat = new Intl.DateTimeFormat(undefined, { timeStyle: "short" });

function formatDate(value: string | null | undefined) {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : dateFormat.format(date);
}

export function Report() {
  const { session, transport } = useCall();
  const agentName = useCallAgentName();

  if (!session) {
    return (
      <EmptyState icon={<FileText />} title="No report loaded">
        The caller&apos;s credit summary — what {agentName} is reading from — loads when a call starts.
      </EmptyState>
    );
  }

  const report = session.report_summary;
  const expires = session.auth_token_expires_at ? new Date(session.auth_token_expires_at) : null;

  return (
    <div className="flex h-full min-h-0 flex-col gap-6 overflow-y-auto px-5 py-5">
      <section className="flex items-end justify-between gap-4">
        <div className="flex flex-col">
          <span className="text-[11px] text-muted-foreground">Credit score</span>
          <span className="text-[44px] leading-none font-semibold tracking-[-0.03em] tabular-nums">
            {report.score ?? "—"}
          </span>
        </div>
        <span className="pb-1 text-xs text-muted-foreground">{report.bureau ?? "Unknown bureau"}</span>
      </section>

      <dl className="grid grid-cols-3 gap-4 border-y border-border py-4">
        <Stat label="Active" value={report.active_accounts_count} />
        <Stat label="Closed" value={report.closed_accounts_count} />
        <Stat label="Enquiries" value={report.enquiries_count} />
        <Stat label="Updated" value={formatDate(report.last_updated_at)} />
        <Stat label="Since refresh" value={report.days_since_refresh != null ? `${report.days_since_refresh} d` : "—"} />
      </dl>

      {report.top_issues.length > 0 ? (
        <section className="flex flex-col gap-3">
          <h3 className="text-[11px] font-medium tracking-[0.08em] text-muted-foreground uppercase">Top issues</h3>
          <ul className="flex flex-col gap-2">
            {report.top_issues.map((issue, index) => (
              <Issue key={`${issue.category}-${index}`} issue={issue} />
            ))}
          </ul>
        </section>
      ) : null}

      <section className="flex flex-col gap-3">
        <h3 className="text-[11px] font-medium tracking-[0.08em] text-muted-foreground uppercase">Opening line</h3>
        <p lang="hi" className="rounded-panel border border-border bg-card p-4 text-[13px] leading-relaxed text-foreground/90">
          {session.first_message}
        </p>
      </section>

      <section className="flex flex-col gap-3">
        <h3 className="text-[11px] font-medium tracking-[0.08em] text-muted-foreground uppercase">Session</h3>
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
