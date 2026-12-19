import { useCall } from "@/features/call/call-context";
import { useConfig } from "@/features/config/config-context";

/** The name in setup: what the next call will use. */
export function useConfiguredAgentName(): string {
  const { state } = useConfig();
  return state.agentName.trim() || "Agent";
}

/** The name the current or last call was placed with, falling back to setup. */
export function useCallAgentName(): string {
  const { session } = useCall();
  const configured = useConfiguredAgentName();
  return session?.agent_name ?? configured;
}

/** First letter for an avatar, safe for any script. */
export const initialOf = (name: string) => (Array.from(name.trim())[0] ?? "?").toLocaleUpperCase();
