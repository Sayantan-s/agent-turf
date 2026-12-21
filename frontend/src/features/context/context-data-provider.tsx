import { useMutation } from "@tanstack/react-query";
import { type ReactNode, useCallback, useMemo } from "react";
import { useDraftStore } from "@/features/agent/draft-store";
import { countLeaves } from "@/features/prompt/template";
import { fetchContext } from "@/lib/api";
import type { ApiRequestConfig } from "@/types/agents";
import { ContextDataContext, type ContextDataValue } from "./context-data-context";
import { asJsonObject, checkBody, checkUrl, requestSignature, toFetchPayload } from "./request";
import { useSnapshotStore } from "./snapshot-store";

const byteLength = (text: string) => new TextEncoder().encode(text).length;
const EMPTY_SAMPLE: Record<string, unknown> = {};

async function runRequest(request: ApiRequestConfig) {
  const urlError = checkUrl(request.url);
  const body = checkBody(request);
  const invalid = urlError ?? (body.ok ? null : `Body: ${body.error}`);
  if (invalid) throw new Error(invalid);
  const response = await fetchContext(toFetchPayload(request, body.ok ? body.value : undefined));
  return { response, signature: requestSignature(request) };
}

export function ContextDataProvider({ children }: { children: ReactNode }) {
  const source = useDraftStore((state) => state.draft?.context.source ?? "sample");
  const sample = useDraftStore((state) => state.draft?.context.sample ?? EMPTY_SAMPLE);
  const api = useDraftStore((state) => state.draft?.context.api);
  const snapshot = useSnapshotStore((state) => state.snapshot);

  const request = useMutation({
    mutationFn: runRequest,
    onSuccess: ({ response, signature }) =>
      useSnapshotStore.getState().setSnapshot({
        data: response.data,
        statusCode: response.status_code,
        elapsedMs: response.elapsed_ms,
        sizeBytes: response.size_bytes,
        fetchedAt: Date.now(),
        signature,
      }),
  });
  const { mutateAsync } = request;

  const send = useCallback(async () => {
    const config = useDraftStore.getState().draft?.context.api;
    if (!config) throw new Error("The agent isn't loaded yet.");
    const { response } = await mutateAsync(config);
    const object = asJsonObject(response.data, "The response");
    if (!object.ok) throw new Error(object.error);
    return object.value;
  }, [mutateAsync]);

  const resolveForCall = useCallback(async () => {
    const context = useDraftStore.getState().draft?.context;
    if (!context) throw new Error("The agent isn't loaded yet.");
    if (context.source === "sample") return context.sample;
    if (context.refetch_on_call) return send();
    const current = useSnapshotStore.getState().snapshot;
    if (!current) throw new Error("Send the API request once before calling.");
    const object = asJsonObject(current.data, "The response");
    if (!object.ok) throw new Error(object.error);
    return object.value;
  }, [send]);

  const signature = useMemo(() => (api ? requestSignature(api) : ""), [api]);

  const derived = useMemo(() => {
    if (source === "sample") {
      return { data: sample, error: null, sizeBytes: byteLength(JSON.stringify(sample)) };
    }
    if (!snapshot) return { data: null, error: "Send the API request to load its data.", sizeBytes: 0 };
    const object = asJsonObject(snapshot.data, "The response");
    return object.ok
      ? { data: object.value, error: null, sizeBytes: snapshot.sizeBytes }
      : { data: null, error: object.error, sizeBytes: snapshot.sizeBytes };
  }, [source, sample, snapshot]);

  const fieldCount = useMemo(() => (derived.data ? countLeaves(derived.data) : 0), [derived.data]);
  const stale = source === "api" && snapshot !== null && snapshot.signature !== signature;
  const sending = request.isPending;
  const sendError = request.error ? request.error.message : null;

  const value = useMemo<ContextDataValue>(
    () => ({
      state: { snapshot, sending, sendError },
      actions: { send, resolveForCall },
      meta: { source, ...derived, stale, fieldCount },
    }),
    [snapshot, sending, sendError, send, resolveForCall, source, derived, stale, fieldCount],
  );

  return <ContextDataContext value={value}>{children}</ContextDataContext>;
}
