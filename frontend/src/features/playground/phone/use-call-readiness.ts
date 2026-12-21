import { useAgentNameError } from "@/features/agent/use-agent-draft";
import { useContextData } from "@/features/context/context-data-context";
import { useCallerNameError } from "@/features/playground/prefs-store";
import { usePrompt } from "@/features/prompt/prompt-context";

/** Why a call can't be placed yet, or null when it can. Shown on the disabled call button. */
export function useCallReadiness(): string | null {
  const agentNameError = useAgentNameError();
  const callerNameError = useCallerNameError();
  const context = useContextData();
  const prompt = usePrompt();

  if (agentNameError) return agentNameError;
  if (callerNameError) return callerNameError;
  if (context.meta.error) return `Context: ${context.meta.error}`;
  const count = prompt.meta.unresolvedCount;
  if (count) return `${count > 1 ? `${count} prompt variables don't` : "A prompt variable doesn't"} resolve. Open Prompts to fix.`;
  return null;
}
