import { NodeViewWrapper, type ReactNodeViewProps } from "@tiptap/react";
import { usePrompt } from "../prompt-context";
import { formatValue, lookupVariable, previewValue } from "../template";
import { cn } from "@/lib/utils";

/** The pill a variable renders as: accent when it resolves, red when it doesn't. */
export function VariablePill({ node, selected }: ReactNodeViewProps) {
  const path = String(node.attrs.path ?? "");
  const { meta } = usePrompt();
  const lookup = lookupVariable(path, meta.values, meta.data ?? {});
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
        "mx-px inline rounded-md border px-1.5 py-px align-baseline font-mono text-[0.82em] whitespace-nowrap",
        "transition-[box-shadow] duration-[120ms]",
        lookup.found || pending
          ? "border-accent/25 bg-accent/10 text-accent"
          : "border-hangup/40 bg-hangup/10 text-hangup decoration-hangup/60 decoration-wavy underline-offset-4",
        selected && "ring-2 ring-accent/50",
      )}
    >
      {`{{${path}}}`}
    </NodeViewWrapper>
  );
}
