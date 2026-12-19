import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useConfig } from "@/features/config/config-context";
import { countLeaves } from "@/features/prompt/template";
import { fetchContext, fetchSampleCreditContext } from "@/lib/api";
import { ContextDataContext, type ContextDataValue, type SampleState } from "./context-data-context";
import {
  type ApiSnapshot,
  asJsonObject,
  checkBody,
  checkUrl,
  parsePasted,
  requestSignature,
  toFetchPayload,
} from "./request";

const SNAPSHOT_KEY = "pfm-playground:api-snapshot:v1";

function readSnapshot(): ApiSnapshot | null {
  try {
    const raw = window.localStorage.getItem(SNAPSHOT_KEY);
    return raw ? (JSON.parse(raw) as ApiSnapshot) : null;
  } catch {
    return null;
  }
}

const byteLength = (text: string) => new TextEncoder().encode(text).length;

export function ContextDataProvider({ children }: { children: ReactNode }) {
  const { state: config } = useConfig();
  const configRef = useRef(config);
  configRef.current = config;

  const [sample, setSample] = useState<SampleState>({ status: "loading" });
  const [sampleAttempt, setSampleAttempt] = useState(0);
  const [snapshot, setSnapshot] = useState(readSnapshot);
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);

  // The sample is needed even when it isn't the source: it's what "Load sample" pastes.
  useEffect(() => {
    let cancelled = false;
    fetchSampleCreditContext()
      .then(({ credit_context }) => {
        if (cancelled) return;
        setSample({ status: "ready", data: credit_context, sizeBytes: byteLength(JSON.stringify(credit_context)) });
      })
      .catch((error: unknown) => {
        if (!cancelled) setSample({ status: "error", error: error instanceof Error ? error.message : "Couldn't load the sample." });
      });
    return () => {
      cancelled = true;
    };
  }, [sampleAttempt]);

  useEffect(() => {
    try {
      if (snapshot) window.localStorage.setItem(SNAPSHOT_KEY, JSON.stringify(snapshot));
      else window.localStorage.removeItem(SNAPSHOT_KEY);
    } catch {
      // Too large for storage: the response lasts for this session only.
    }
  }, [snapshot]);

  const send = useCallback(async () => {
    const request = configRef.current.api;
    const urlError = checkUrl(request.url);
    const body = checkBody(request);
    const invalid = urlError ?? (body.ok ? null : `Body: ${body.error}`);
    if (invalid) {
      setSendError(invalid);
      throw new Error(invalid);
    }
    setSending(true);
    setSendError(null);
    try {
      const response = await fetchContext(toFetchPayload(request, body.ok ? body.value : undefined));
      setSnapshot({
        data: response.data,
        statusCode: response.status_code,
        elapsedMs: response.elapsed_ms,
        sizeBytes: response.size_bytes,
        fetchedAt: Date.now(),
        signature: requestSignature(request),
      });
      const object = asJsonObject(response.data, "The response");
      if (!object.ok) throw new Error(object.error);
      return object.value;
    } catch (error) {
      const message = error instanceof Error ? error.message : "The request failed.";
      setSendError(message);
      throw new Error(message);
    } finally {
      setSending(false);
    }
  }, []);

  const resolveForCall = useCallback(async () => {
    const cfg = configRef.current;
    if (cfg.contextSource === "sample") return undefined;
    if (cfg.contextSource === "paste") {
      const pasted = parsePasted(cfg.pastedContext);
      if (!pasted.ok) throw new Error(pasted.error);
      return pasted.value;
    }
    if (cfg.refetchOnCall) return send();
    const current = snapshot ? asJsonObject(snapshot.data, "The response") : null;
    if (!current) throw new Error("Send the API request once before calling.");
    if (!current.ok) throw new Error(current.error);
    return current.value;
  }, [send, snapshot]);

  const retrySample = useCallback(() => {
    setSample({ status: "loading" });
    setSampleAttempt((attempt) => attempt + 1);
  }, []);

  const { contextSource, pastedContext, api } = config;
  const signature = useMemo(() => requestSignature(api), [api]);

  const derived = useMemo(() => {
    if (contextSource === "sample") {
      if (sample.status === "ready") return { data: sample.data, error: null, sizeBytes: sample.sizeBytes };
      // The backend still has the sample; only variable previews are missing.
      return { data: null, error: null, sizeBytes: 0 };
    }
    if (contextSource === "paste") {
      const pasted = parsePasted(pastedContext);
      return pasted.ok
        ? { data: pasted.value, error: null, sizeBytes: byteLength(pastedContext) }
        : { data: null, error: pasted.error, sizeBytes: 0 };
    }
    if (!snapshot) return { data: null, error: "Send the API request to load its data.", sizeBytes: 0 };
    const object = asJsonObject(snapshot.data, "The response");
    return object.ok
      ? { data: object.value, error: null, sizeBytes: snapshot.sizeBytes }
      : { data: null, error: object.error, sizeBytes: snapshot.sizeBytes };
  }, [contextSource, sample, pastedContext, snapshot]);

  const fieldCount = useMemo(() => (derived.data ? countLeaves(derived.data) : 0), [derived.data]);
  const stale = contextSource === "api" && snapshot !== null && snapshot.signature !== signature;

  const value = useMemo<ContextDataValue>(
    () => ({
      state: { sample, snapshot, sending, sendError },
      actions: { send, resolveForCall, retrySample },
      meta: { source: contextSource, ...derived, stale, fieldCount },
    }),
    [sample, snapshot, sending, sendError, send, resolveForCall, retrySample, contextSource, derived, stale, fieldCount],
  );

  return <ContextDataContext value={value}>{children}</ContextDataContext>;
}
