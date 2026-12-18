import { motion, useReducedMotion } from "motion/react";
import { Phone } from "lucide-react";
import { Tooltip } from "@/components/motion/tooltip";
import { cn } from "@/lib/utils";

export type CallButtonIntent = "call" | "hangup";

interface CallButtonProps {
  intent: CallButtonIntent;
  label: string;
  onPress: () => void;
  disabled?: boolean;
  /** Why the button is disabled, shown on hover/focus. */
  disabledReason?: string | null;
}

/**
 * The one primary action. Green "call" morphs into red "hang up": the colour crossfades
 * and the same handset turns 135° into the hang-up glyph, so it reads as one object
 * changing state rather than two buttons swapping.
 */
export function CallButton({ intent, label, onPress, disabled, disabledReason }: CallButtonProps) {
  const reduce = useReducedMotion();
  const hangup = intent === "hangup";

  const button = (
    <motion.button
      type="button"
      onClick={onPress}
      disabled={disabled}
      aria-label={label}
      whileTap={reduce || disabled ? undefined : { scale: 0.94 }}
      transition={{ type: "spring", duration: 0.25, bounce: 0 }}
      className={cn(
        "grid size-[72px] place-items-center rounded-full text-white outline-none",
        "transition-[background-color,box-shadow,opacity] duration-200 ease-out",
        "focus-visible:ring-4 focus-visible:ring-ring",
        "disabled:cursor-not-allowed disabled:opacity-40",
        hangup
          ? "bg-hangup shadow-[0_10px_30px_-12px_var(--hangup)]"
          : "bg-call shadow-[0_10px_30px_-12px_var(--call)]",
      )}
    >
      <motion.span
        aria-hidden
        className="grid place-items-center"
        initial={false}
        animate={{ rotate: hangup ? 135 : 0 }}
        transition={reduce ? { duration: 0 } : { type: "spring", duration: 0.45, bounce: 0.15 }}
      >
        <Phone className="size-7" fill="currentColor" strokeWidth={0} />
      </motion.span>
    </motion.button>
  );

  if (disabled && disabledReason) {
    return (
      <Tooltip content={disabledReason} side="top">
        {/* Disabled buttons swallow pointer events; the wrapper keeps the reason reachable. */}
        <span tabIndex={0} className="rounded-full">
          {button}
        </span>
      </Tooltip>
    );
  }
  return button;
}
