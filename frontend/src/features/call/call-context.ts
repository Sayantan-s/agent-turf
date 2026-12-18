import { createContext, use } from "react";
import type { CreditCallSessionResponse } from "@/types/gemini";
import type { CallStatus, EndReason, LogEntry, Turn } from "./call-reducer";
import type { TransportKind } from "./transports/types";

/* ------------------------------------------------------------------------------------------------
 * Context is split by update frequency: the event log can tick many times a second, the phone
 * surface only cares about status, so each consumer subscribes to the slice it renders.
 * ----------------------------------------------------------------------------------------------*/

export interface CallCore {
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
  turnCount: number;
  agentAnalyser: AnalyserNode | null;
  callerAnalyser: AnalyserNode | null;
}

export interface CallActions {
  startCall: () => Promise<void>;
  hangUp: () => Promise<void>;
  toggleMic: () => void;
  toggleSpeaker: () => void;
  sendText: (text: string) => Promise<void>;
}

export const CoreContext = createContext<CallCore | null>(null);
export const TurnsContext = createContext<Turn[] | null>(null);
export const LogContext = createContext<LogEntry[] | null>(null);
export const ActionsContext = createContext<CallActions | null>(null);

function required<T>(value: T | null, hook: string): T {
  if (value === null) throw new Error(`${hook} must be used inside <CallProvider>.`);
  return value;
}

export const useCall = () => required(use(CoreContext), "useCall");
export const useCallTurns = () => required(use(TurnsContext), "useCallTurns");
export const useCallLog = () => required(use(LogContext), "useCallLog");
export const useCallActions = () => required(use(ActionsContext), "useCallActions");

