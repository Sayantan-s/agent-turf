import { memo } from "react";
import { cn } from "@/lib/utils";
import { usePrompt } from "./prompt-context";
import { formatBytes, formatValue, segmentTemplate } from "./template";

/** The template as the agent will receive it: resolved values tinted, missing ones in red. */
export const TemplatePreview = memo(function TemplatePreview({ template, className }: { template: string; className?: string }) {
  const { meta } = usePrompt();
  const segments = segmentTemplate(template, meta.values, meta.data ?? {});

  return (
    <div className={cn("whitespace-pre-wrap break-words", className)}>
      {segments.map((segment, index) => {
        if (segment.type === "text") return <span key={index}>{segment.text}</span>;
        if (!segment.found) {
          return (
            <span key={index} className="rounded bg-hangup/10 px-1 font-mono text-[0.85em] text-hangup" title="Doesn't resolve">
              {`{{${segment.path}}}`}
            </span>
          );
        }
        const text = formatValue(segment.value);
        // Whole objects (credit_context above all) collapse to a chip; they'd bury the prompt.
        if (typeof segment.value === "object" && segment.value !== null) {
          return (
            <span
              key={index}
              title={text.slice(0, 600)}
              className="mx-0.5 inline-flex items-center gap-1.5 rounded-md border border-accent/25 bg-accent/10 px-1.5 align-baseline font-mono text-[0.8em] text-accent"
            >
              {segment.path}
              <span className="text-accent/70">· JSON {formatBytes(new TextEncoder().encode(text).length)}</span>
            </span>
          );
        }
        return (
          <span key={index} title={segment.path} className="rounded bg-accent/12 text-foreground [box-decoration-break:clone] px-0.5">
            {text || <span className="text-muted-foreground italic">empty</span>}
          </span>
        );
      })}
    </div>
  );
});
