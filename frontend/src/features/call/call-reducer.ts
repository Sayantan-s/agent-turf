import type { CreditCallSessionResponse } from "@/types/gemini";
import type { Speaker, TransportKind } from "./transports/types";

/**
 * idle → dialing (session + mic) → ringing (line connecting) → live → ending → ended
 * Any pre-live step can fail; a failure keeps the transcript for inspection.
 */
export type CallStatus = "idle" | "dialing" | "ringing" | "live" | "ending" | "ended" | "failed";
export type EndReason = "caller" | "agent" | "cancelled";

export interface Turn {
  id: string;
  speaker: Speaker;
  text: string;
  final: boolean;
  /** Typed into the playground composer rather than spoken. */
  typed?: boolean;
  at: number;
}

export interface LogEntry {
  id: number;
  at: number;
  type: string;
  detail?: string;
  /** Consecutive identical events are folded into one row. */
  count: number;
}

export interface CallState {
  status: CallStatus;
  transport: TransportKind | null;
  session: CreditCallSessionResponse | null;
  dialedAt: number | null;
  connectedAt: number | null;
  endedAt: number | null;
  endReason: EndReason | null;
  error: string | null;
  micMuted: boolean;
  speakerMuted: boolean;
  interruptions: number;
  turns: Turn[];
  log: LogEntry[];
}

export const initialCallState: CallState = {
  status: "idle",
  transport: null,
  session: null,
  dialedAt: null,
  connectedAt: null,
  endedAt: null,
  endReason: null,
  error: null,
  micMuted: false,
  speakerMuted: false,
  interruptions: 0,
  turns: [],
  log: [],
};

export type CallAction =
  | { type: "dial"; transport: TransportKind; at: number }
  | { type: "ring"; session: CreditCallSessionResponse }
  | { type: "connected"; at: number }
  | { type: "ending" }
  | { type: "ended"; reason: EndReason; at: number }
  | { type: "failed"; error: string; at: number }
  | { type: "mic"; muted: boolean }
  | { type: "speaker"; muted: boolean }
  | { type: "transcript-delta"; id: string; speaker: Speaker; text: string; at: number }
  | { type: "transcript-end"; id: string }
  | { type: "typed"; id: string; text: string; at: number }
  | { type: "interrupted" }
  | { type: "log"; entry: string; detail?: string; at: number };

const LOG_LIMIT = 400;
let logSeq = 0;

function appendLog(log: LogEntry[], type: string, detail: string | undefined, at: number) {
  const last = log.at(-1);
  if (last && last.type === type && last.detail === detail) {
    return [...log.slice(0, -1), { ...last, count: last.count + 1, at }];
  }
  const next = [...log, { id: (logSeq += 1), at, type, detail, count: 1 }];
  return next.length > LOG_LIMIT ? next.slice(next.length - LOG_LIMIT) : next;
}

export function callReducer(state: CallState, action: CallAction): CallState {
  switch (action.type) {
    case "dial":
      return {
        ...initialCallState,
        status: "dialing",
        transport: action.transport,
        dialedAt: action.at,
        log: appendLog([], "call.dial", action.transport, action.at),
      };
    case "ring":
      return {
        ...state,
        status: "ringing",
        session: action.session,
        log: appendLog(state.log, "session.created", action.session.interaction_id, Date.now()),
      };
    case "connected":
      return {
        ...state,
        status: "live",
        connectedAt: action.at,
        log: appendLog(state.log, "call.connected", undefined, action.at),
      };
    case "ending":
      return { ...state, status: "ending" };
    case "ended":
      return {
        ...state,
        status: "ended",
        endedAt: action.at,
        endReason: state.connectedAt ? action.reason : "cancelled",
        turns: state.turns.map((turn) => (turn.final ? turn : { ...turn, final: true })),
        log: appendLog(state.log, "call.ended", action.reason, action.at),
      };
    case "failed":
      return {
        ...state,
        status: "failed",
        error: action.error,
        endedAt: action.at,
        log: appendLog(state.log, "call.failed", action.error, action.at),
      };
    case "mic":
      return { ...state, micMuted: action.muted };
    case "speaker":
      return { ...state, speakerMuted: action.muted };
    case "transcript-delta": {
      const index = state.turns.findLastIndex((turn) => turn.id === action.id);
      if (index === -1) {
        return {
          ...state,
          turns: [
            ...state.turns,
            { id: action.id, speaker: action.speaker, text: action.text, final: false, at: action.at },
          ],
        };
      }
      const turns = state.turns.slice();
      turns[index] = { ...turns[index], text: turns[index].text + action.text };
      return { ...state, turns };
    }
    case "transcript-end": {
      const index = state.turns.findLastIndex((turn) => turn.id === action.id);
      if (index === -1) return state;
      const turns = state.turns.slice();
      turns[index] = { ...turns[index], text: turns[index].text.trim(), final: true };
      return { ...state, turns };
    }
    case "typed":
      return {
        ...state,
        turns: [
          ...state.turns,
          { id: action.id, speaker: "caller", text: action.text, final: true, typed: true, at: action.at },
        ],
      };
    case "interrupted":
      return { ...state, interruptions: state.interruptions + 1 };
    case "log":
      return { ...state, log: appendLog(state.log, action.entry, action.detail, action.at) };
    default:
      return state;
  }
}

export const isInCall = (status: CallStatus) =>
  status === "dialing" || status === "ringing" || status === "live" || status === "ending";
