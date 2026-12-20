import type { Speaker, TransportEvents } from "./types";

/** The slice of Gemini Live server events that says whether the agent wants to hang up. */
export interface LiveControlEvent {
  event_type: string;
  call_id?: string;
  name?: string;
  arguments?: Record<string, unknown>;
  status?: string;
}

interface AgentEndOptions {
  /** False when the caller chose to hang up themselves; the controller then does nothing. */
  enabled: boolean;
  onEvent: TransportEvents["onEvent"];
  /** Answers a tool call, so the model isn't left waiting on it. */
  sendResult: (callId: string, name: string, result: Record<string, unknown>) => Promise<void> | void;
  /** Whether the agent's voice is still coming out of the speaker. */
  isAgentAudible: () => boolean;
  /** Called once the goodbye has been heard in full. */
  onEnd: () => void;
}

const TICK_MS = 100;
/** Quiet after the goodbye before the line drops. */
const GOODBYE_TAIL_MS = 600;
/** Silence that turns "spoke, never went idle" into a swallowed `end_call`. */
const STALLED_TURN_MS = 1500;
/** Silence after a spoken farewell that ends the call without any tool call. */
const FAREWELL_SILENCE_MS = 5000;
/** How long to wait for a goodbye before asking for one, then before giving up on it. */
const PROMPT_GOODBYE_MS = 1200;
const NO_GOODBYE_MS = 5000;
const MAX_CLOSING_MS = 12_000;
/** A caller turn counts as finished after this long without new words. */
const CALLER_PAUSE_MS = 1500;

const QUESTION = /[?？]/;
/** "नमस्ते" is left out on purpose: it is also the greeting. */
const FAREWELL =
  /शुभ हो|शुभ दिन|ध्यान रख|ख़?याल रख|अलविदा|फिर मिलेंगे|बात करने के लिए (?:बहुत )?(?:धन्यवाद|शुक्रिया)|\b(?:good ?bye|bye|take care|(?:good|great|nice|lovely|wonderful) (?:day|evening|night)|thanks? (?:you )?for calling)\b/i;

/** Words that only acknowledge or return a goodbye. Anything else from the caller is a new request. */
const CLOSING_WORDS = new Set(
  (
    "नहीं नही ना बस इतना इतनी ही था थी है हैं हाँ हां जी ठीक अच्छा ओके धन्यवाद शुक्रिया थैंक्यू थैंक्स थैंक यू बाय " +
    "नमस्ते अलविदा आपका आपको भी बहुत दिन शुभ हो चलिए चलो सब " +
    "no nope nothing that's thats all ok okay yes yeah thanks thank you so much very bye goodbye good day great you too"
  ).split(" "),
);

const onlyClosingWords = (text: string) =>
  text
    .toLowerCase()
    .split(/[^\p{L}\p{M}']+/u)
    .filter(Boolean)
    .every((word) => CLOSING_WORDS.has(word));

/**
 * Decides when an agent-initiated hang-up actually happens: open → closing → ended.
 *
 * Gemini only delivers the `end_call` event at thinking level "minimal" or unset. At the other
 * levels the model still makes the call, but the client never sees it: the turn finishes, the
 * session never reports `idle`, and the model stalls waiting for a result. So there are three
 * triggers: the tool call, a turn that stalls like that, and a spoken farewell met with silence.
 */
export function createAgentEndController({
  enabled,
  onEvent,
  sendResult,
  isAgentAudible,
  onEnd,
}: AgentEndOptions) {
  let phase: "open" | "closing" | "ended" = enabled ? "open" : "ended";
  let lastSound = Date.now();
  let closingSince = 0;

  // What the agent has said since the caller last spoke.
  let agentText = "";
  let agentSpeaking = false;
  let turnFinished = false;
  let wentIdle = false;

  let callerEverSpoke = false;
  let callerText = "";
  let callerSince: number | null = null;

  const seenCalls = new Set<string>();
  let pendingCall: { id: string; name: string } | null = null;

  const answerCall = (result: Record<string, unknown>) => {
    const call = pendingCall;
    pendingCall = null;
    if (!call) return;
    // A send can only fail when the line is already closing.
    void (async () => sendResult(call.id, call.name, result))().catch(() => {});
  };

  const stop = () => {
    phase = "ended";
    window.clearInterval(ticker);
  };

  const beginClosing = (trigger: string) => {
    if (phase !== "open") return;
    phase = "closing";
    closingSince = Date.now();
    onEvent("call.closing", trigger);
  };

  const reopen = (why: string, instruction: string) => {
    phase = "open";
    turnFinished = false;
    onEvent("call.closing_cancelled", why);
    answerCall({ status: "cancelled", instruction });
  };

  const finish = () => {
    stop();
    onEnd();
  };

  const startAgentReply = () => {
    agentText = "";
    turnFinished = false;
    wentIdle = false;
  };

  const settleCaller = () => {
    const text = callerText;
    callerText = "";
    callerSince = null;
    lastSound = Date.now();
    if (phase === "closing" && text.trim() && !onlyClosingWords(text)) {
      reopen("caller", "The caller said something new. Answer them and keep the call open.");
    }
  };

  const tick = () => {
    if (phase === "ended") return;
    const now = Date.now();
    if (callerSince !== null) {
      if (now - callerSince < CALLER_PAUSE_MS) return;
      settleCaller();
    }
    if (agentSpeaking || isAgentAudible()) lastSound = now;
    const quiet = now - lastSound;
    const asked = QUESTION.test(agentText);

    if (phase === "open") {
      if (!turnFinished || !callerEverSpoke || asked) return;
      if (!wentIdle && quiet >= STALLED_TURN_MS) beginClosing("stalled turn");
      else if (FAREWELL.test(agentText) && quiet >= FAREWELL_SILENCE_MS) {
        onEvent("call.farewell_timeout");
        beginClosing("farewell");
      } else return;
    }

    const elapsed = now - closingSince;
    if (elapsed >= MAX_CLOSING_MS) return finish();
    if (agentText.trim()) {
      if (quiet < GOODBYE_TAIL_MS) return;
      if (asked) {
        // Hanging up on your own question is rude; wait for the answer instead.
        return reopen("question", "You asked a question. Wait for the caller's answer.");
      }
      return finish();
    }
    if (pendingCall && elapsed >= PROMPT_GOODBYE_MS) {
      answerCall({
        status: "ready",
        instruction: "Say one short goodbye now, in the language of the call. Ask nothing.",
      });
    }
    if (elapsed >= NO_GOODBYE_MS && quiet >= GOODBYE_TAIL_MS) finish();
  };

  const ticker = window.setInterval(tick, TICK_MS);
  if (!enabled) window.clearInterval(ticker);

  return {
    handleEvent: (event: LiveControlEvent) => {
      if (phase === "ended") return;
      if (event.event_type === "interaction.status_update" && event.status === "idle") {
        wentIdle = true;
      } else if (event.event_type === "function_call" && event.name === "end_call") {
        const id = event.call_id ?? "";
        if (seenCalls.has(id)) return;
        seenCalls.add(id);
        const reason = event.arguments?.reason;
        onEvent("agent.end_call", typeof reason === "string" ? reason : undefined);
        if (id) pendingCall = { id, name: event.name };
        beginClosing("end_call");
      }
    },
    onTranscriptDelta: (speaker: Speaker, text: string) => {
      if (phase === "ended") return;
      if (speaker === "agent") {
        if (turnFinished) {
          // A second turn without the caller in between, such as the model's "one moment" filler.
          turnFinished = false;
          wentIdle = false;
        }
        agentSpeaking = true;
        agentText += text;
        return;
      }
      if (callerSince === null) startAgentReply();
      callerEverSpoke = true;
      callerSince = Date.now();
      callerText += text;
    },
    onTranscriptEnd: (speaker: Speaker) => {
      if (phase === "ended") return;
      if (speaker === "caller") {
        if (callerSince !== null) settleCaller();
        return;
      }
      agentSpeaking = false;
      turnFinished = true;
      lastSound = Date.now();
    },
    /** Typed by the caller: a complete turn at once. */
    onCallerText: (text: string) => {
      if (phase === "ended") return;
      startAgentReply();
      callerEverSpoke = true;
      callerText = text;
      settleCaller();
    },
    onInterrupted: () => {
      agentSpeaking = false;
    },
    /** The line is going away for another reason; never fire `onEnd`. */
    cancel: stop,
  };
}

/** Lets the controller listen in on the call without changing what the app receives. */
export function withAgentEnd(
  events: TransportEvents,
  agentEnd: ReturnType<typeof createAgentEndController>,
): TransportEvents {
  return {
    ...events,
    onTranscriptDelta: (id, speaker, text) => {
      agentEnd.onTranscriptDelta(speaker, text);
      events.onTranscriptDelta(id, speaker, text);
    },
    onTranscriptEnd: (id, speaker) => {
      agentEnd.onTranscriptEnd(speaker);
      events.onTranscriptEnd(id, speaker);
    },
    onInterrupted: () => {
      agentEnd.onInterrupted();
      events.onInterrupted();
    },
  };
}
