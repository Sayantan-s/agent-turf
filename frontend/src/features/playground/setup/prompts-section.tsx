import { ChevronRight } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import type { ReactNode } from "react";
import { SetupSection } from "@/components/field";
import { useContextData } from "@/features/context/context-data-context";
import { preloadPromptStudio } from "@/features/prompt/studio-loader";
import { type StudioTab, usePrompt } from "@/features/prompt/prompt-context";
import { formatBytes, renderTemplate } from "@/features/prompt/template";
import { SPRING_PRESS } from "@/lib/ease";
import { formatTimeAgo } from "@/lib/format";
import { cn } from "@/lib/utils";

const SOURCE_LABEL = { sample: "Built-in sample", paste: "Pasted JSON", api: "API request" } as const;

/** One row per thing the agent is told; each opens the studio on its tab. */
export function PromptsSection() {
  const { actions, meta } = usePrompt();
  const context = useContextData();

  const contextDetail = (() => {
    if (context.meta.error) return { text: context.meta.error, error: true };
    if (!context.meta.data) return { text: "Loading…", error: false };
    const parts = [`${context.meta.fieldCount} fields`, formatBytes(context.meta.sizeBytes)];
    const snapshot = context.state.snapshot;
    if (context.meta.source === "api" && snapshot) parts.push(`${snapshot.statusCode} · ${formatTimeAgo(snapshot.fetchedAt)}`);
    return { text: parts.join(" · "), error: false };
  })();

  const unresolved = (count: number) => (count ? (count > 1 ? `${count} variables don't resolve` : "1 variable doesn't resolve") : null);
  const countable = context.meta.data !== null || context.meta.source !== "sample";
  const openingIssue = countable ? unresolved(meta.opening?.unresolved.length ?? 0) : null;
  const systemIssue = countable ? unresolved(meta.system?.unresolved.length ?? 0) : null;

  return (
    <SetupSection title="Prompts">
      <div className="flex flex-col gap-2">
        <SummaryRow tab="context" title="Context" badge={SOURCE_LABEL[context.meta.source]} error={contextDetail.error} onOpen={actions.openStudio}>
          {contextDetail.text}
        </SummaryRow>
        <SummaryRow
          tab="opening"
          title="Opening line"
          badge={meta.opening?.edited ? "Edited" : "Default"}
          error={Boolean(openingIssue)}
          lines={2}
          onOpen={actions.openStudio}
        >
          {openingIssue ?? (meta.opening ? <span lang="hi">{renderTemplate(meta.opening.template, meta.values, meta.data ?? {})}</span> : "Loading…")}
        </SummaryRow>
        <SummaryRow
          tab="system"
          title="System prompt"
          badge={meta.system?.edited ? "Edited" : "Default"}
          error={Boolean(systemIssue)}
          onOpen={actions.openStudio}
        >
          {systemIssue ?? (meta.system ? `${meta.system.template.length.toLocaleString()} characters` : "Loading…")}
        </SummaryRow>
      </div>
    </SetupSection>
  );
}

function SummaryRow({
  tab,
  title,
  badge,
  error,
  lines = 1,
  onOpen,
  children,
}: {
  tab: StudioTab;
  title: string;
  badge: string;
  error: boolean;
  /** Lines kept for the detail, so a late or shorter one doesn't move the rows below. */
  lines?: 1 | 2;
  onOpen: (tab: StudioTab) => void;
  children: ReactNode;
}) {
  const reduce = useReducedMotion();
  return (
    <motion.button
      type="button"
      onClick={() => onOpen(tab)}
      onPointerEnter={preloadPromptStudio}
      onFocus={preloadPromptStudio}
      whileTap={reduce ? undefined : { scale: 0.98 }}
      transition={SPRING_PRESS}
      aria-haspopup="dialog"
      className={cn(
        "group flex w-full items-center gap-3 rounded-field border bg-card px-3.5 py-3 text-left outline-none",
        "transition-[border-color] duration-[120ms] focus-visible:ring-2 focus-visible:ring-ring",
        error ? "border-hangup/40 hover:border-hangup/60" : "border-border hover:border-foreground/15",
      )}
    >
      <span className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="flex items-center gap-2">
          <span className="text-[13px] text-foreground">{title}</span>
          <span className="text-[11px] text-muted-foreground">{badge}</span>
        </span>
        <span className={cn("line-clamp-2 text-xs leading-relaxed", lines === 2 && "min-h-[2lh]", error ? "text-hangup" : "text-muted-foreground")}>{children}</span>
      </span>
      <ChevronRight
        className="size-4 shrink-0 text-muted-foreground transition-transform duration-[120ms] group-hover:translate-x-0.5"
        aria-hidden
      />
    </motion.button>
  );
}
