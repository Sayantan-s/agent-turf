import { useConfig } from "@/features/config/config-context";
import { useContextData } from "@/features/context/context-data-context";
import { usePrompt } from "@/features/prompt/prompt-context";

/** Why a call can't be placed yet, or null when it can. Shown on the disabled call button. */
export function useCallReadiness(): string | null {
  const { meta } = useConfig();
  const context = useContextData();
  const prompt = usePrompt();

  if (meta.agentNameError) return meta.agentNameError;
  if (meta.callerNameError) return meta.callerNameError;
  if (context.meta.error) return `Context: ${context.meta.error}`;
  const count = prompt.meta.unresolvedCount;
  if (count) return `${count > 1 ? `${count} prompt variables don't` : "A prompt variable doesn't"} resolve. Open Prompts to fix.`;
  return null;
}
