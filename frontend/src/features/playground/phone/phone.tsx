import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Mic, MicOff } from "lucide-react";
import { type ReactNode, useEffect } from "react";
import { VoiceOrb } from "@/components/agents/voice-orb";
import { MuteToggle } from "@/components/motion/mute-toggle";
import { type CallStatus, isInCall } from "@/features/call/call-reducer";
import { useCall, useCallActions } from "@/features/call/call-context";
import { useCallReadiness } from "./use-call-readiness";
import { useCallAgentName, useConfiguredAgentName } from "@/features/agent/use-agent-name";
import { useDraftField } from "@/features/agent/use-agent-draft";
import { LANGUAGE_OPTIONS } from "@/features/agent/options";
import { usePrefsStore } from "@/features/playground/prefs-store";
import { EASE_OUT, SPRING_PRESS } from "@/lib/ease";
import { cn } from "@/lib/utils";
import { CallButton } from "./call-button";
import { formatDuration } from "@/lib/format";
import { CallTimer } from "./call-timer";
import { MicLevel } from "./mic-level";
import { useLineActivity } from "./use-line-activity";

/* ------------------------------------------------------------------------------------------------
 * Phone: the call surface, composed from parts that each read the call state they need.
 * ----------------------------------------------------------------------------------------------*/

export function PhoneRoot({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cn("relative flex h-full flex-col items-center justify-between px-6 py-8", className)}>
      {children}
    </div>
  );
}

const TRANSPORT_LABEL = { webrtc: "WebRTC", websocket: "WebSocket relay" } as const;

/** Line status chip: what the line is doing and how it travels. */
export function PhoneLine() {
  const { status, transport: activeTransport, micMuted, callerAnalyser } = useCall();
  const preferred = usePrefsStore((state) => state.transport);
  const transport = activeTransport ?? preferred;
  const live = status === "live";

  return (
    <div className="flex h-7 items-center gap-2.5 rounded-full border border-border bg-card/60 pr-3 pl-2.5 font-mono text-[11px] tracking-wide text-muted-foreground uppercase">
      <span
        aria-hidden
        className={cn(
          "size-1.5 rounded-full",
          live ? "bg-call shadow-[0_0_0_3px_rgb(47_179_107/0.18)]" : isInCall(status) ? "bg-accent" : "bg-muted-foreground/50",
        )}
      />
      <span>{live ? "Live" : "Inbound"}</span>
      <span aria-hidden className="text-border">/</span>
      <span>{TRANSPORT_LABEL[transport]}</span>
      {live ? (
        <>
          <span aria-hidden className="text-border">/</span>
          <span className={cn("inline-flex items-center gap-1.5", micMuted ? "text-hangup" : "text-foreground/80")}>
            You
            {micMuted ? <span>muted</span> : <MicLevel analyser={callerAnalyser} />}
          </span>
        </>
      ) : null}
    </div>
  );
}

const ORB_COLORS = ["#e8754d", "#ffe0ac", "#3a5a48"] as const;

export function PhoneOrb() {
  const { status, agentAnalyser } = useCall();
  const agentName = useCallAgentName();
  const activity = useLineActivity(status);
  const reduce = useReducedMotion();
  const resting = status === "ended" || status === "failed";

  return (
    <motion.div
      className="relative w-[min(300px,62vw)]"
      initial={false}
      animate={{ opacity: resting ? 0.5 : 1, scale: resting && !reduce ? 0.96 : 1 }}
      transition={{ duration: 0.3, ease: EASE_OUT }}
    >
      <VoiceOrb
        aria-label={status === "live" ? `${agentName}'s voice` : undefined}
        activity={activity}
        analyser={status === "live" ? agentAnalyser : null}
        colors={ORB_COLORS}
        active={!resting}
        speed={status === "live" ? 1.15 : 0.8}
        className="w-full"
      />
    </motion.div>
  );
}

function statusLine(status: CallStatus, endReason: string | null, agentName: string): string {
  switch (status) {
    case "idle":
      return "Tap call to ring the agent";
    case "dialing":
      return "Calling…";
    case "ringing":
      return "Ringing…";
    case "ending":
      return "Ending…";
    case "failed":
      return "Call failed";
    case "ended":
      return endReason === "cancelled" ? "Call cancelled" : endReason === "agent" ? `${agentName} ended the call` : "Call ended";
    default:
      return "";
  }
}

/** Who you're calling and what the line is doing; status text crossfades in place. */
export function PhoneIdentity() {
  const { status, connectedAt, endReason, error } = useCall();
  const draftLanguage = useDraftField("language") ?? "";
  const description = useDraftField("description");
  const callName = useCallAgentName();
  const configuredName = useConfiguredAgentName();
  // During a call, who it reached; otherwise who the next call will reach.
  const agentName = isInCall(status) ? callName : configuredName;
  const language = LANGUAGE_OPTIONS.find((option) => option.value === draftLanguage)?.label ?? draftLanguage;
  const reduce = useReducedMotion();
  const key = status === "live" ? "live" : `${status}-${endReason ?? ""}`;

  return (
    <div className="flex flex-col items-center gap-1 text-center">
      <h1 className="max-w-full truncate px-4 text-[28px] leading-tight font-semibold tracking-[-0.02em]">{agentName}</h1>
      <p className="max-w-full truncate px-4 text-sm text-muted-foreground">{description || language}</p>
      <div className="mt-2 grid h-6 place-items-center text-[15px]" aria-live="polite">
        <AnimatePresence initial={false}>
          <motion.span
            key={key}
            className={cn(
              "[grid-area:1/1]",
              status === "live" ? "text-foreground" : "text-muted-foreground",
              status === "failed" && "text-hangup",
            )}
            initial={{ opacity: 0, filter: reduce ? "none" : "blur(2px)" }}
            animate={{ opacity: 1, filter: "blur(0px)" }}
            exit={{ opacity: 0, filter: reduce ? "none" : "blur(2px)", transition: { duration: 0.12 } }}
            transition={{ duration: 0.2, ease: EASE_OUT }}
          >
            {status === "live" && connectedAt ? <CallTimer since={connectedAt} /> : statusLine(status, endReason, callName)}
          </motion.span>
        </AnimatePresence>
      </div>
      {status === "failed" && error ? (
        <p className="max-w-sm text-xs leading-relaxed text-muted-foreground">{error}</p>
      ) : null}
    </div>
  );
}

function ControlLabel({ children }: { children: ReactNode }) {
  return <span className="text-xs text-muted-foreground">{children}</span>;
}

/** Side controls slide out from behind the call button and tuck back toward it. */
function SideControl({ side, children }: { side: "left" | "right"; children: ReactNode }) {
  const reduce = useReducedMotion();
  const offset = reduce ? 0 : side === "left" ? 18 : -18;
  return (
    <motion.div
      className="flex flex-col items-center gap-2"
      initial={{ opacity: 0, x: offset, scale: reduce ? 1 : 0.96 }}
      animate={{ opacity: 1, x: 0, scale: 1, transition: { duration: 0.22, ease: EASE_OUT, delay: 0.04 } }}
      exit={{ opacity: 0, x: offset, transition: { duration: 0.15, ease: EASE_OUT } }}
    >
      {children}
    </motion.div>
  );
}

function MicButton() {
  const { micMuted, status } = useCall();
  const { toggleMic } = useCallActions();
  return (
    <motion.button
      type="button"
      onClick={toggleMic}
      disabled={status !== "live"}
      whileTap={status === "live" ? { scale: 0.95 } : undefined}
      transition={SPRING_PRESS}
      aria-pressed={micMuted}
      aria-label="Mute microphone"
      aria-keyshortcuts="M"
      className={cn(
        "grid size-14 place-items-center rounded-full outline-none",
        "transition-[background-color,color] duration-[120ms] ease-out",
        "focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-40",
        micMuted ? "bg-foreground text-background" : "bg-muted text-foreground hover:bg-muted/70",
      )}
    >
      {micMuted ? <MicOff className="size-5" aria-hidden /> : <Mic className="size-5" aria-hidden />}
    </motion.button>
  );
}

export function PhoneControls() {
  const call = useCall();
  const { startCall, hangUp, toggleMic, toggleSpeaker } = useCallActions();
  const inCall = isInCall(call.status);
  const blocked = useCallReadiness();
  const intent = inCall ? "hangup" : "call";
  const label =
    call.status === "live" || call.status === "ending"
      ? "End"
      : inCall
        ? "Cancel"
        : call.status === "failed"
          ? "Retry"
          : call.status === "ended"
            ? "Call again"
            : "Call";

  // M toggles the microphone during a call (never while typing in a field).
  useEffect(() => {
    if (call.status !== "live") return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() !== "m" || event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      if (target?.closest("input, textarea, select, [contenteditable='true']")) return;
      event.preventDefault();
      toggleMic();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [call.status, toggleMic]);

  return (
    <div className="grid grid-cols-[88px_88px_88px] items-start justify-items-center">
      <div className="pt-2">
        <AnimatePresence initial={false}>
          {inCall ? (
            <SideControl key="mic" side="left">
              <MicButton />
              <ControlLabel>{call.micMuted ? "Unmute" : "Mute"}</ControlLabel>
            </SideControl>
          ) : null}
        </AnimatePresence>
      </div>

      <div className="flex flex-col items-center gap-2">
        <CallButton
          intent={intent}
          label={label}
          onPress={inCall ? hangUp : startCall}
          disabled={call.status === "ending" || (!inCall && Boolean(blocked))}
          disabledReason={inCall ? null : blocked}
        />
        <ControlLabel>{label}</ControlLabel>
      </div>

      <div className="pt-2">
        <AnimatePresence initial={false}>
          {inCall ? (
            <SideControl key="speaker" side="right">
              <MuteToggle
                muted={call.speakerMuted}
                onMutedChange={toggleSpeaker}
                labels={{ mute: "Mute speaker" }}
                className={cn(
                  "size-14 border-0",
                  call.speakerMuted ? "bg-foreground text-background hover:bg-foreground" : "bg-muted hover:bg-muted/70",
                )}
              />
              <ControlLabel>Speaker</ControlLabel>
            </SideControl>
          ) : null}
        </AnimatePresence>
      </div>
    </div>
  );
}

/** Post-call recap, replacing the hint once a call has happened. */
export function PhoneFooter() {
  const { status, connectedAt, endedAt, turnCount, interruptions } = useCall();
  const reduce = useReducedMotion();
  const recap = status === "ended" && connectedAt && endedAt;

  return (
    <div className="grid min-h-5 place-items-center text-center text-xs text-balance text-muted-foreground">
      <AnimatePresence initial={false} mode="popLayout">
        <motion.p
          key={recap ? "recap" : status === "live" ? "live" : "idle"}
          className="[grid-area:1/1]"
          initial={{ opacity: 0, y: reduce ? 0 : 6 }}
          animate={{ opacity: 1, y: 0, transition: { duration: 0.22, ease: EASE_OUT } }}
          exit={{ opacity: 0, transition: { duration: 0.12 } }}
        >
          {recap ? (
            <span className="tabular-nums">
              {formatDuration(endedAt - connectedAt)} · {turnCount} {turnCount === 1 ? "turn" : "turns"} ·{" "}
              {interruptions} {interruptions === 1 ? "interruption" : "interruptions"}
            </span>
          ) : status === "live" ? (
            <>
              Press <kbd className="rounded border border-border px-1 font-mono text-[10px] text-foreground/80">M</kbd> to
              mute · interrupt any time, like a real call
            </>
          ) : (
            "Uses your microphone · headphones keep the agent from hearing itself"
          )}
        </motion.p>
      </AnimatePresence>
    </div>
  );
}
