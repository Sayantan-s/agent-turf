import { NodeViewWrapper, type ReactNodeViewProps } from "@tiptap/react";
import { use, type ReactNode } from "react";
import { usePrompt } from "../prompt-context";
import { formatBytes, formatValue, lookupVariable, previewValue } from "../template";
import { cn } from "@/lib/utils";
import { ShowValuesContext } from "./variable-display";

/** What the agent reads in place of the variable. Whole objects keep their name; their JSON would bury the prompt. */
function renderValue(path: string, value: unknown): ReactNode {
  if (typeof value === "object" && value !== null) {
    // Compact, like the size shown in the variables panel.
    return `${path} (${formatBytes(new TextEncoder().encode(JSON.stringify(value)).length)} of JSON)`;
  }
  return formatValue(value) || <span className="text-muted-foreground italic">empty</span>;
}

/** The pill a variable renders as: accent when it resolves, red when it doesn't. */
export function VariablePill({ node, selected }: ReactNodeViewProps) {
  const path = String(node.attrs.path ?? "");
  const { meta } = usePrompt();
  const showValues = use(ShowValuesContext);
  const lookup = lookupVariable(path, meta.values, meta.data ?? {});
  const asValue = showValues && lookup.found;
  // Until the sample's preview copy arrives, context paths are unknown, not wrong.
  const pending = !lookup.found && meta.data === null && !Object.hasOwn(meta.values, path);
  const title = lookup.found
    ? path === "credit_context"
      ? "The whole context JSON"
      : formatValue(lookup.value).slice(0, 280) || "(empty)"
    : pending
      ? "Resolves when the context loads"
      : "Doesn't resolve: no such field in the context";

  return (
    <NodeViewWrapper
      as="span"
      data-variable={path}
      data-state={lookup.found ? "resolved" : pending ? "pending" : "missing"}
      title={lookup.found && path !== "credit_context" ? `${path} = ${title}` : title}
      aria-label={lookup.found ? `Variable ${path}, ${previewValue(lookup.value)}` : `Variable ${path}, unresolved`}
      className={cn(
        "mx-px inline rounded-md align-baseline",
        // A value is part of the sentence: the text's own type, wrapping with it.
        asValue ? "box-decoration-clone px-1 py-0.5" : "border px-1.5 py-px font-mono text-[0.82em] whitespace-nowrap",
        "transition-[box-shadow] duration-[120ms]",
        asValue
          ? "bg-accent/15 text-foreground"
          : lookup.found || pending
          ? "border-accent/25 bg-accent/10 text-accent"
          : "border-hangup/40 bg-hangup/10 text-hangup decoration-hangup/60 decoration-wavy underline-offset-4",
        selected && "ring-2 ring-accent/50",
      )}
    >
      {asValue ? renderValue(path, lookup.value) : `{{${path}}}`}
    </NodeViewWrapper>
  );
}
