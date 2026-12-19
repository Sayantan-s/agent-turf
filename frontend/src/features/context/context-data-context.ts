import { createContext, use } from "react";
import type { ContextSource } from "@/features/config/options";
import type { ApiSnapshot } from "./request";

export type SampleState =
  | { status: "loading" }
  | { status: "ready"; data: Record<string, unknown>; sizeBytes: number }
  | { status: "error"; error: string };

export interface ContextDataValue {
  state: {
    sample: SampleState;
    snapshot: ApiSnapshot | null;
    sending: boolean;
    sendError: string | null;
  };
  actions: {
    /** Runs the configured API request and keeps its response as the context. */
    send: () => Promise<Record<string, unknown>>;
    /** The context to send with a call: undefined means the backend's sample. */
    resolveForCall: () => Promise<Record<string, unknown> | undefined>;
    retrySample: () => void;
  };
  meta: {
    source: ContextSource;
    /** The active source's JSON, or null while loading or invalid. */
    data: Record<string, unknown> | null;
    /** Why the active source can't be used for a call. */
    error: string | null;
    /** The API form changed since the response was fetched. */
    stale: boolean;
    fieldCount: number;
    sizeBytes: number;
  };
}

export const ContextDataContext = createContext<ContextDataValue | null>(null);

export function useContextData(): ContextDataValue {
  const value = use(ContextDataContext);
  if (!value) throw new Error("useContextData must be used inside <ContextDataProvider>.");
  return value;
}
