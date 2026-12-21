import { createContext, use } from "react";
import type { ContextSource } from "@/types/agents";
import type { ApiSnapshot } from "./request";

export interface ContextDataValue {
  state: {
    snapshot: ApiSnapshot | null;
    sending: boolean;
    sendError: string | null;
  };
  actions: {
    /** Runs the configured API request and keeps its response as the context. */
    send: () => Promise<Record<string, unknown>>;
    /** The context to send with a call: the draft's sample, or the API response. */
    resolveForCall: () => Promise<Record<string, unknown>>;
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
