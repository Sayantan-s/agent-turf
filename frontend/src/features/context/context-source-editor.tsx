import { Eye, EyeOff, Loader2, Plus, Send, X } from "lucide-react";
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/motion/button/base";
import { Input } from "@/components/motion/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/motion/select";
import { Switch } from "@/components/motion/switch";
import { Tabs, TabsList, TabsTrigger } from "@/components/motion/tabs";
import { Field, Textarea, ToggleRow } from "@/components/field";
import { useDraftStore } from "@/features/agent/draft-store";
import { templateQuery } from "@/features/agent/queries";
import { useDraftField } from "@/features/agent/use-agent-draft";
import type { ApiRequestConfig, ContextSource, HeaderRow } from "@/types/agents";
import { formatBytes } from "@/features/prompt/template";
import { formatTimeAgo } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useContextData } from "./context-data-context";
import { checkBody, parsePasted, SENSITIVE_HEADER } from "./request";

/** Where the context JSON comes from: the agent's sample JSON, or an API request. */
export function ContextSourceEditor({ readOnly }: { readOnly: boolean }) {
  const source = useDraftField("context")?.source ?? "sample";
  const templateId = useDraftStore((state) => state.templateId);
  const updateContext = useDraftStore((state) => state.updateContext);
  return (
    <fieldset disabled={readOnly} className="flex flex-col gap-6">
      <Tabs<ContextSource>
        variant="segment"
        value={source}
        onValueChange={(value) => updateContext({ source: value })}
        className="w-full"
      >
        <TabsList className="w-full [&>*]:flex-1">
          <TabsTrigger value="sample">Sample JSON</TabsTrigger>
          <TabsTrigger value="api">API request</TabsTrigger>
        </TabsList>
      </Tabs>
      {/* Remounts per template, so a template switch reloads the text. */}
      {source === "sample" ? <SamplePane key={templateId} /> : <ApiPane />}
    </fieldset>
  );
}

const pretty = (value: unknown) => JSON.stringify(value, null, 2);

/**
 * The JSON this agent is tested with. Edits apply as soon as they parse; while the text is
 * invalid the agent keeps the last valid object, so a half-typed edit never breaks a call.
 */
function SamplePane() {
  const queryClient = useQueryClient();
  const templateId = useDraftStore((state) => state.templateId);
  const updateContext = useDraftStore((state) => state.updateContext);
  const [text, setText] = useState(() => pretty(useDraftStore.getState().draft?.context.sample ?? {}));
  const parsed = parsePasted(text);
  const empty = !text.trim();

  const change = (next: string) => {
    setText(next);
    const result = parsePasted(next);
    if (result.ok) updateContext({ sample: result.value });
  };

  const resetToTemplate = () => {
    if (!templateId) return;
    const template = queryClient.getQueryData(templateQuery(templateId).queryKey);
    if (template) change(pretty(template.definition.context.sample));
  };

  return (
    <Field
      label="Sample JSON"
      htmlFor="sample-context"
      error={empty ? null : parsed.ok ? null : `${parsed.error} The agent keeps the last valid JSON.`}
      hint={parsed.ok ? "The JSON this agent is tested with. Comes from the template; edit freely." : undefined}
    >
      {/* Shares the label's line. */}
      <div className="-mt-8 flex justify-end gap-1">
        <Button variant="ghost" size="sm" disabled={!parsed.ok} onClick={() => parsed.ok && setText(pretty(parsed.value))}>
          Format
        </Button>
        <Button variant="ghost" size="sm" disabled={!templateId} onClick={resetToTemplate}>
          Reset to template sample
        </Button>
      </div>
      <Textarea
        id="sample-context"
        rows={20}
        spellCheck={false}
        invalid={!empty && !parsed.ok}
        value={text}
        placeholder='{ "data": { … } }'
        onChange={(event) => change(event.target.value)}
        className="font-mono text-xs leading-5"
      />
    </Field>
  );
}

const newRow = (): HeaderRow => ({ id: crypto.randomUUID(), key: "", value: "", secret: false });

function ApiPane() {
  const context = useContextData();
  const config = useDraftField("context");
  const updateContext = useDraftStore((state) => state.updateContext);
  if (!config) return null;
  const request = config.api;
  const set = (next: Partial<ApiRequestConfig>) => updateContext({ api: { ...request, ...next } });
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
            placeholder="https://api.example.com/context"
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
            {request.headers.map((row, index) => (
              <HeaderRowEditor
                key={row.id ?? index}
                row={row}
                onChange={(next) => set({ headers: request.headers.map((item, i) => (i === index ? next : item)) })}
                onRemove={() => set({ headers: request.headers.filter((_, i) => i !== index) })}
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
          checked={config.refetch_on_call}
          onCheckedChange={(checked) => updateContext({ refetch_on_call: checked })}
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
        // Credential-looking headers are marked secret; phase 2 stores those write-only.
        onChange={(key) => onChange({ ...row, key, secret: SENSITIVE_HEADER.test(key) })}
        placeholder="Header"
        aria-label="Header name"
        spellCheck={false}
        autoComplete="off"
        className="w-[38%] shrink-0"
        classNames={field}
      />
      <Input
        value={row.value ?? ""}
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
