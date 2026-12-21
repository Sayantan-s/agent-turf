import { ArrowUp, Captions, Keyboard } from "lucide-react";
import { memo, useState } from "react";
import {
  Message,
  MessageAvatar,
  MessageContent,
  MessageHeader,
  MessageGroup,
  MessageMarker,
} from "@/components/agents/message";
import { MessageBubble, MessageBubbleContent } from "@/components/agents/message-bubble";
import { MessageScroller } from "@/components/agents/message-scroller";
import { Button } from "@/components/motion/button/base";
import type { Turn } from "@/features/call/call-reducer";
import { useCall, useCallActions, useCallTurns } from "@/features/call/call-context";
import { initialOf, useCallAgentName } from "@/features/agent/use-agent-name";
import { usePrefsStore } from "@/features/playground/prefs-store";
import { formatDuration } from "@/lib/format";
import { EmptyState } from "./empty-state";

const TurnRow = memo(function TurnRow({
  turn,
  callerName,
  agentName,
  offset,
}: {
  turn: Turn;
  callerName: string;
  agentName: string;
  offset: string;
}) {
  const caller = turn.speaker === "caller";
  return (
    <Message id={turn.id} from={caller ? "user" : "assistant"} animateIn>
      <MessageAvatar className={caller ? undefined : "bg-accent/15 text-accent"}>
        {caller ? (callerName.charAt(0).toUpperCase() || "Y") : initialOf(agentName)}
      </MessageAvatar>
      <MessageContent>
        <MessageHeader>
          <span>{caller ? callerName || "Caller" : agentName}</span>
          <span className="tabular-nums">{offset}</span>
          {turn.typed ? (
            <span className="inline-flex items-center gap-1">
              <Keyboard className="size-3" aria-hidden />
              typed
            </span>
          ) : null}
        </MessageHeader>
        <MessageBubble variant={caller ? "solid" : "soft"}>
          <MessageBubbleContent>
            {turn.text}
            {turn.final ? null : (
              <span aria-hidden className="ml-0.5 inline-block h-[1em] w-[2px] translate-y-[2px] animate-pulse bg-current opacity-60" />
            )}
          </MessageBubbleContent>
        </MessageBubble>
      </MessageContent>
    </Message>
  );
});

export function Transcript() {
  const turns = useCallTurns();
  const { status, connectedAt, dialedAt, session } = useCall();
  const configuredCaller = usePrefsStore((state) => state.callerName);
  const callerName = session?.caller_name ?? configuredCaller.trim();
  const agentName = useCallAgentName();
  const origin = connectedAt ?? dialedAt ?? 0;

  return (
    <div className="flex h-full min-h-0 flex-col">
      {turns.length === 0 ? (
        <EmptyState icon={<Captions />} title={status === "live" ? "Listening…" : "No conversation yet"}>
          {status === "live"
            ? "Captions show up as soon as either side speaks."
            : `Live captions for both sides appear here once ${agentName} picks up.`}
        </EmptyState>
      ) : (
        <MessageScroller
          label="Call transcript"
          busy={status === "live"}
          className="min-h-0 flex-1"
          viewportClassName="px-4 py-5"
          contentClassName="min-h-full"
        >
          <MessageGroup spacing="default">
            {turns.map((turn) => (
              <TurnRow
                key={turn.id}
                turn={turn}
                callerName={callerName}
                agentName={agentName}
                offset={formatDuration(Math.max(0, turn.at - origin))}
              />
            ))}
            {status === "ended" || status === "failed" ? (
              <MessageMarker>{status === "failed" ? "Line dropped" : "Call ended"}</MessageMarker>
            ) : null}
          </MessageGroup>
        </MessageScroller>
      )}
      {status === "live" ? <Composer /> : null}
    </div>
  );
}

/** Type to the agent mid-call: handy for testing edge cases without speaking. */
function Composer() {
  const { sendText } = useCallActions();
  const agentName = useCallAgentName();
  const [text, setText] = useState("");

  return (
    <form
      className="flex shrink-0 items-center gap-2 border-t border-border p-3"
      onSubmit={(event) => {
        event.preventDefault();
        if (!text.trim()) return;
        void sendText(text);
        setText("");
      }}
    >
      <input
        value={text}
        onChange={(event) => setText(event.target.value)}
        placeholder={`Type to ${agentName} instead of speaking`}
        aria-label={`Message ${agentName}`}
        className="h-10 min-w-0 flex-1 rounded-full border border-border bg-card px-4 text-[13px] text-foreground placeholder:text-muted-foreground/70 transition-[border-color] duration-[120ms] hover:border-foreground/15 focus-visible:border-accent/60 focus-visible:outline-none"
      />
      <Button type="submit" size="icon" className="size-10" disabled={!text.trim()} aria-label="Send">
        <ArrowUp className="size-4" aria-hidden />
      </Button>
    </form>
  );
}
