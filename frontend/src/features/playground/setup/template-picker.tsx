import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { RotateCcw } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/motion/button/base";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/motion/select";
import { Field, SetupSection } from "@/components/field";
import { useDraftStore } from "@/features/agent/draft-store";
import { useAgentDraft, useDraftActions, useDraftEdited } from "@/features/agent/use-agent-draft";
import { SPRING_SWAP } from "@/lib/ease";

/** A pending replacement of the draft: another template, or the same one to discard edits. */
type Pending = { id: string; title: string; reset: boolean };

/**
 * Which template the agent starts from. Switching or resetting with unsaved edits asks first,
 * inline under the picker, so the choice stays next to what triggered it.
 */
export function TemplatePicker({ disabled }: { disabled: boolean }) {
  const { templates } = useAgentDraft();
  const templateId = useDraftStore((state) => state.templateId);
  const name = useDraftStore((state) => state.draft?.name ?? "this agent");
  const { edited } = useDraftEdited();
  const { loadTemplate } = useDraftActions();
  const [pending, setPending] = useState<Pending | null>(null);

  const current = templates.find((template) => template.id === templateId);

  const request = (next: Pending) => {
    if (edited) setPending(next);
    else void loadTemplate(next.id);
  };

  const confirm = () => {
    if (pending) void loadTemplate(pending.id);
    setPending(null);
  };

  return (
    <SetupSection
      title="Template"
      aside={
        edited && current ? (
          <Button
            variant="ghost"
            size="sm"
            disabled={disabled}
            onClick={() => request({ id: current.id, title: current.title, reset: true })}
          >
            <RotateCcw className="size-3" aria-hidden />
            Reset
          </Button>
        ) : null
      }
    >
      <Field label="Starts from" hint={current?.description}>
        <Select
          value={templateId ?? undefined}
          disabled={disabled}
          onValueChange={(id) => {
            if (id === templateId) return;
            const next = templates.find((template) => template.id === id);
            if (next) request({ id, title: next.title, reset: false });
          }}
        >
          <SelectTrigger>
            <SelectValue placeholder="Pick a template" />
          </SelectTrigger>
          <SelectContent>
            {templates.map((template) => (
              <SelectItem key={template.id} value={template.id}>
                {template.title}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Field>
      <PendingConfirm pending={pending} name={name} onConfirm={confirm} onCancel={() => setPending(null)} />
    </SetupSection>
  );
}

function PendingConfirm({
  pending,
  name,
  onConfirm,
  onCancel,
}: {
  pending: Pending | null;
  name: string;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const reduce = useReducedMotion();
  return (
    <AnimatePresence initial={false}>
      {pending ? (
        <motion.div
          key="confirm"
          role="alertdialog"
          aria-label={pending.reset ? "Reset to template" : `Switch to ${pending.title}`}
          initial={reduce ? { opacity: 0 } : { opacity: 0, height: 0 }}
          animate={{ opacity: 1, height: "auto" }}
          exit={reduce ? { opacity: 0 } : { opacity: 0, height: 0 }}
          transition={SPRING_SWAP}
          className="overflow-hidden"
        >
          <div className="flex flex-col gap-3 rounded-panel border border-border bg-card p-3">
            <p className="text-[13px] leading-relaxed text-foreground/90">
              <span className="font-medium">{pending.reset ? "Reset to the template?" : `Switch to ${pending.title}?`}</span>{" "}
              <span className="text-muted-foreground">Your changes to {name} will be replaced.</span>
            </p>
            <div className="flex justify-end gap-2">
              <Button variant="ghost" size="sm" onClick={onCancel} autoFocus>
                Keep editing
              </Button>
              <Button variant="secondary" size="sm" onClick={onConfirm}>
                {pending.reset ? "Reset" : "Switch"}
              </Button>
            </div>
          </div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
