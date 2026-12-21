import { useQuery } from "@tanstack/react-query";
import { fetchHealth } from "@/lib/api";
import { queryKeys } from "@/lib/query-client";
import type { HealthResponse } from "@/types/gemini";

export type HealthState =
  | { status: "loading" }
  | { status: "ok"; data: HealthResponse }
  | { status: "unreachable" };

/** Backend check, repeated so the top bar notices the server coming back. */
export function useHealth(): HealthState {
  const { data, isPending } = useQuery({
    queryKey: queryKeys.health,
    queryFn: fetchHealth,
    refetchInterval: 15_000,
    retry: false,
  });
  if (data) return { status: "ok", data };
  return isPending ? { status: "loading" } : { status: "unreachable" };
}
