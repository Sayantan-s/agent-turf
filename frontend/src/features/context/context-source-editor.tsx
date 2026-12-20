import { Eye, EyeOff, Loader2, Plus, Send, X } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/motion/button/base";
import { Input } from "@/components/motion/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/motion/select";
import { Switch } from "@/components/motion/switch";
import { Tabs, TabsList, TabsTrigger } from "@/components/motion/tabs";
import { Field, Textarea, ToggleRow } from "@/components/field";
import { useConfig } from "@/features/config/config-context";
import type { ApiRequestConfig, ContextSource, HeaderRow } from "@/features/config/options";
import { formatBytes } from "@/features/prompt/template";
import { formatTimeAgo } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useContextData } from "./context-data-context";
import { checkBody, parsePasted, SENSITIVE_HEADER } from "./request";

/** Where the context JSON comes from: the bundled sample, pasted JSON, or an API request. */
export function ContextSourceEditor({ readOnly }: { readOnly: boolean }) {
  const { state, actions } = useConfig();
  return (
    <fieldset disabled={readOnly} className="flex flex-col gap-6">
      <Tabs<ContextSource>
        variant="segment"
        value={state.contextSource}
        onValueChange={(value) => actions.update("contextSource", value)}
        className="w-full"
      >
        <TabsList className="w-full [&>*]:flex-1">
          <TabsTrigger value="sample">Sample</TabsTrigger>
          <TabsTrigger value="paste">Paste JSON</TabsTrigger>
          <TabsTrigger value="api">API request</TabsTrigger>
        </TabsList>
      </Tabs>
      {state.contextSource === "sample" ? <SamplePane /> : state.contextSource === "paste" ? <PastePane /> : <ApiPane />}
    </fieldset>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col gap-0.5">
      <dt className="text-[11px] text-muted-foreground">{label}</dt>
      <dd className="text-sm tabular-nums">{value}</dd>
    </div>
  );
}

function SamplePane() {
  const { actions } = useConfig();
  const { state, meta, actions: data } = useContextData();
  const sample = state.sample;

  return (
    <div className="flex flex-col gap-4 rounded-panel border border-border bg-card p-5">
      <div className="flex flex-col gap-1">
        <h3 className="text-sm font-medium">Bundled demo bureau report</h3>
        <p className="text-xs leading-relaxed text-muted-foreground">
          A CRIF report shipped with the backend. Good for trying prompts before you wire up real data.
        </p>
      </div>
      {sample.status === "error" ? (
        <div className="flex items-center justify-between gap-3 text-xs text-hangup">
          <span>{sample.error}</span>
          <Button variant="ghost" size="sm" onClick={data.retrySample}>
            Retry
          </Button>
        </div>
      ) : (
        <dl className="grid grid-cols-3 gap-4 border-t border-border pt-4">
          <Stat label="Fields" value={sample.status === "ready" ? String(meta.fieldCount) : "—"} />
          <Stat label="Size" value={sample.status === "ready" ? formatBytes(sample.sizeBytes) : "—"} />
          <Stat label="Source" value="Backend" />
        </dl>
      )}
      <div>
        <Button
          variant="outline"
          size="sm"
          disabled={sample.status !== "ready"}
          onClick={() => {
            if (sample.status !== "ready") return;
            actions.patch({ contextSource: "paste", pastedContext: JSON.stringify(sample.data, null, 2) });
          }}
        >
          Edit a copy as JSON
        </Button>
      </div>
    </div>
  );
}

function PastePane() {
  const { state, actions } = useConfig();
  const { state: data } = useContextData();
  const parsed = parsePasted(state.pastedContext);
  const empty = !state.pastedContext.trim();
  const sample = data.sample;

  return (
    <Field
      label="Context JSON"
      htmlFor="pasted-context"
      error={empty ? null : parsed.ok ? null : parsed.error}
      hint={empty ? "Paste the JSON object the agent should read from." : parsed.ok ? "Valid JSON object." : undefined}
    >
      {/* Shares the label's line. */}
      <div className="-mt-8 flex justify-end gap-1">
        <Button
          variant="ghost"
          size="sm"
          disabled={!parsed.ok}
          onClick={() => parsed.ok && actions.update("pastedContext", JSON.stringify(parsed.value, null, 2))}
        >
          Format
        </Button>
        <Button
          variant="ghost"
          size="sm"
          disabled={sample.status !== "ready"}
          onClick={() => sample.status === "ready" && actions.update("pastedContext", JSON.stringify(sample.data, null, 2))}
        >
          Load sample
        </Button>
      </div>
      <Textarea
        id="pasted-context"
        rows={20}
        spellCheck={false}
        invalid={!empty && !parsed.ok}
        value={state.pastedContext}
        placeholder='{ "data": { "credit_report_v3": { … } } }'
        onChange={(event) => actions.update("pastedContext", event.target.value)}
        className="font-mono text-xs leading-5"
      />
    </Field>
  );
}

const newRow = (): HeaderRow => ({ id: crypto.randomUUID(), key: "", value: "" });

function ApiPane() {
  const { state, actions } = useConfig();
  const context = useContextData();
  const request = state.api;
  const set = (next: Partial<ApiRequestConfig>) => actions.update("api", { ...request, ...next });
  const body = checkBody(request);

  const send = () => {
    // Both outcomes show inline, under the request and in the studio's footer.
    context.actions.send().catch(() => {});
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-1.5">
        <span className="text-[13px] text-foreground/85">Request</span>
        {/* On phones the URL takes its own line; beside the method and Send it showed a few characters. */}
        <div className="flex gap-2 max-sm:flex-wrap">
          <Select value={request.method} onValueChange={(method) => set({ method: method as ApiRequestConfig["method"] })}>
            <SelectTrigger className="w-[104px] shrink-0 font-mono text-[13px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="GET">GET</SelectItem>
              <SelectItem value="POST">POST</SelectItem>
            </SelectContent>
          </Select>
          <Input
            value={request.url}
            onChange={(url) => set({ url })}
            onKeyDown={(event) => {
              if (event.key === "Enter") send();
            }}
            placeholder="https://api.example.com/credit-report"
            aria-label="Request URL"
            type="url"
            spellCheck={false}
            autoComplete="off"
            className="min-w-0 flex-1 max-sm:order-last max-sm:basis-full"
            classNames={{ field: "h-10", input: "font-mono text-[13px]" }}
          />
          <Button onClick={send} disabled={context.state.sending || !body.ok} className="h-10 shrink-0 max-sm:flex-1">
            {context.state.sending ? <Loader2 className="size-3.5 animate-spin" aria-hidden /> : <Send className="size-3.5" aria-hidden />}
            Send
          </Button>
        </div>
        <ResponseStatus />
      </div>

      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between">
          <span className="text-[13px] text-foreground/85">Headers</span>
          <Button variant="ghost" size="sm" onClick={() => set({ headers: [...request.headers, newRow()] })}>
            <Plus className="size-3" aria-hidden />
            Add header
          </Button>
        </div>
        {request.headers.length === 0 ? (
          <p className="text-xs text-muted-foreground">No headers. Add an Authorization header if the API needs one.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {request.headers.map((row) => (
              <HeaderRowEditor
                key={row.id}
                row={row}
                onChange={(next) => set({ headers: request.headers.map((item) => (item.id === row.id ? next : item)) })}
                onRemove={() => set({ headers: request.headers.filter((item) => item.id !== row.id) })}
              />
            ))}
          </ul>
        )}
        <p className="text-[11px] text-muted-foreground/80">
          Saved in this browser only. Requests run from the playground backend, so CORS doesn&apos;t apply.
        </p>
      </div>

      {request.method === "POST" ? (
        <Field label="Body" htmlFor="request-body" error={body.ok ? null : body.error} hint="JSON, sent as application/json.">
          <Textarea
            id="request-body"
            rows={6}
            spellCheck={false}
            invalid={!body.ok}
            value={request.body}
            placeholder='{ "user_id": "…" }'
            onChange={(event) => set({ body: event.target.value })}
            className="font-mono text-xs leading-5"
          />
        </Field>
      ) : null}

      <ToggleRow
        title="Re-fetch when a call starts"
        description="Runs the request again while the call dials, so the agent reads fresh data. The call fails if the request does."
      >
        <Switch
          ariaLabel="Re-fetch when a call starts"
          checked={state.refetchOnCall}
          onCheckedChange={(checked) => actions.update("refetchOnCall", checked)}
        />
      </ToggleRow>
    </div>
  );
}

function ResponseStatus() {
  const { state, meta } = useContextData();
  if (state.sendError) {
    return (
      <p role="alert" className="text-xs leading-relaxed text-hangup">
        {state.sendError}
      </p>
    );
  }
  const snapshot = state.snapshot;
  if (!snapshot) return <p className="text-xs text-muted-foreground">Send the request to load its fields as variables.</p>;
  return (
    <p className="flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground tabular-nums">
      <span className={cn("font-medium", meta.error ? "text-hangup" : "text-call")}>{snapshot.statusCode}</span>
      <span>·</span>
      <span>{snapshot.elapsedMs} ms</span>
      <span>·</span>
      <span>{formatBytes(snapshot.sizeBytes)}</span>
      <span>·</span>
      <span>{meta.error ?? `${meta.fieldCount} fields`}</span>
      <span>·</span>
      <span>{formatTimeAgo(snapshot.fetchedAt)}</span>
      {meta.stale ? <span className="text-warning">· request changed since, send again</span> : null}
    </p>
  );
}

function HeaderRowEditor({ row, onChange, onRemove }: { row: HeaderRow; onChange: (row: HeaderRow) => void; onRemove: () => void }) {
  const sensitive = SENSITIVE_HEADER.test(row.key);
  const [revealed, setRevealed] = useState(false);
  const field = { field: "h-9", input: "font-mono text-[12.5px]" };
  return (
    <li className="flex items-center gap-2">
      <Input
        value={row.key}
        onChange={(key) => onChange({ ...row, key })}
        placeholder="Header"
        aria-label="Header name"
        spellCheck={false}
        autoComplete="off"
        className="w-[38%] shrink-0"
        classNames={field}
      />
      <Input
        value={row.value}
        onChange={(value) => onChange({ ...row, value })}
        placeholder="Value"
        aria-label={`${row.key || "Header"} value`}
        type={sensitive && !revealed ? "password" : "text"}
        spellCheck={false}
        autoComplete="off"
        className="min-w-0 flex-1"
        classNames={field}
        rightIcon={
          sensitive ? (
            <button
              type="button"
              onClick={() => setRevealed((value) => !value)}
              aria-label={revealed ? "Hide value" : "Show value"}
              className="pointer-events-auto text-muted-foreground transition-colors duration-[120ms] hover:text-foreground"
            >
              {revealed ? <EyeOff aria-hidden /> : <Eye aria-hidden />}
            </button>
          ) : undefined
        }
      />
      <button
        type="button"
        onClick={onRemove}
        aria-label={`Remove ${row.key || "header"}`}
        className="grid size-8 shrink-0 place-items-center rounded-full text-muted-foreground transition-colors duration-[120ms] hover:bg-foreground/[0.06] hover:text-foreground"
      >
        <X className="size-3.5" aria-hidden />
      </button>
    </li>
  );
}
