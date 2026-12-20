import {
  type ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
} from "react";
import { toast } from "@/components/motion/animated-toast-stack";
import { saveAgentProfile } from "@/features/agent/agent-profiles";
import { useConfig } from "@/features/config/config-context";
import { needsOpeningNudge } from "@/features/config/options";
import { useContextData } from "@/features/context/context-data-context";
import { ApiError, createCreditCallSession } from "@/lib/api";
import { playHangupTone, startRingback } from "@/lib/tones";
import {
  ActionsContext,
  type CallActions,
  type CallCore,
  CoreContext,
  LogContext,
  TurnsContext,
} from "./call-context";
import { type CallState, callReducer, initialCallState, isInCall } from "./call-reducer";
import type { CallTransport, ConnectOptions, TransportEvents, TransportKind } from "./transports/types";

/** The WebRTC path pulls in @google/genai; load it only when a WebRTC call is placed. */
async function loadConnector(kind: TransportKind): Promise<(options: ConnectOptions) => Promise<CallTransport>> {
  if (kind === "webrtc") return (await import("./transports/webrtc")).connectWebRtc;
  return (await import("./transports/websocket")).connectWebSocket;
}

const errorMessage = (error: unknown, fallback: string) => {
  if (error instanceof ApiError && error.unresolved.length) {
    return `These variables don't resolve: ${error.unresolved.map((path) => `{{${path}}}`).join(", ")}`;
  }
  return error instanceof Error && error.message ? error.message : fallback;
};

const micDeniedMessage = (error: unknown) =>
  error instanceof DOMException && error.name === "NotAllowedError"
    ? "Microphone access was blocked. Allow it in the browser's site settings and call again."
    : null;

export function CallProvider({ children }: { children: ReactNode }) {
  const { state: config } = useConfig();
  const configRef = useRef(config);
  configRef.current = config;
  const { actions: contextActions } = useContextData();
  const contextActionsRef = useRef(contextActions);
  contextActionsRef.current = contextActions;

  const [state, dispatch] = useReducer(callReducer, initialCallState);
  const stateRef = useRef<CallState>(state);
  stateRef.current = state;

  const [analysers, setAnalysers] = useState<{
    agent: AnalyserNode | null;
    caller: AnalyserNode | null;
  }>({ agent: null, caller: null });

  const audioRef = useRef<HTMLAudioElement>(null);
  const transportRef = useRef<CallTransport | null>(null);
  const attemptRef = useRef(0);
  const stopRingbackRef = useRef<(() => void) | null>(null);

  const stopRingback = useCallback(() => {
    stopRingbackRef.current?.();
    stopRingbackRef.current = null;
  }, []);

  const teardown = useCallback(async () => {
    stopRingback();
    const transport = transportRef.current;
    transportRef.current = null;
    setAnalysers({ agent: null, caller: null });
    if (transport) {
      try {
        await transport.hangUp();
      } catch {
        // The line is already gone; nothing left to close.
      }
    }
  }, [stopRingback]);

  const makeEvents = useCallback(
    (attempt: number): TransportEvents => {
      const live = () => attempt === attemptRef.current;
      return {
        onEvent: (type, detail) => {
          if (live()) dispatch({ type: "log", entry: type, detail, at: Date.now() });
        },
        onTranscriptDelta: (id, speaker, text) => {
          if (live()) dispatch({ type: "transcript-delta", id, speaker, text, at: Date.now() });
        },
        onTranscriptEnd: (id) => {
          if (live()) dispatch({ type: "transcript-end", id });
        },
        onInterrupted: () => {
          if (live()) dispatch({ type: "interrupted" });
        },
        onRemoteEnd: () => {
          if (!live()) return;
          attemptRef.current += 1;
          void teardown();
          playHangupTone();
          dispatch({ type: "ended", reason: "agent", at: Date.now() });
        },
        onError: (message) => {
          if (!live()) return;
          attemptRef.current += 1;
          void teardown();
          dispatch({ type: "failed", error: message, at: Date.now() });
          toast.error("Call dropped", { description: message });
        },
      };
    },
    [teardown],
  );

  const startCall = useCallback(async () => {
    if (isInCall(stateRef.current.status)) return;
    const audioElement = audioRef.current;
    if (!audioElement) return;

    const cfg = configRef.current;
    const attempt = (attemptRef.current += 1);
    const stale = () => attempt !== attemptRef.current;
    dispatch({ type: "dial", transport: cfg.transport, at: Date.now() });

    try {
      // Re-fetches the API here when asked to, so the agent reads fresh data.
      const creditContext = await contextActionsRef.current.resolveForCall();
      if (stale()) return;

      const agentName = cfg.agentName.trim();
      saveAgentProfile({ name: agentName, gender: cfg.agentGender, voice: cfg.voice });

      const session = await createCreditCallSession({
        user_name: cfg.callerName.trim(),
        agent_name: agentName,
        agent_gender: cfg.agentGender,
        credit_context: creditContext,
        first_message_template: cfg.openingLine ?? undefined,
        system_prompt_template: cfg.systemPrompt ?? undefined,
        model: cfg.model,
        voice: cfg.voice,
        language: cfg.language,
        thinking_level: cfg.thinkingLevel,
        proactive_audio: cfg.proactiveAudio,
        auto_end_call: cfg.autoEndCall,
        issue_auth_token: true,
      });
      if (stale()) return;

      dispatch({ type: "ring", session });
      if (cfg.ringback) stopRingbackRef.current = startRingback();

      const connect = await loadConnector(cfg.transport);
      if (stale()) return;
      const transport = await connect({
        session,
        audioElement,
        autoEndCall: cfg.autoEndCall,
        events: makeEvents(attempt),
      });
      if (stale()) {
        await transport.hangUp();
        return;
      }

      stopRingback();
      transportRef.current = transport;
      setAnalysers({ agent: transport.getAgentAnalyser(), caller: transport.getCallerAnalyser() });
      dispatch({ type: "connected", at: Date.now() });

      if (needsOpeningNudge(cfg.model)) {
        await transport.sendText(
          `कॉल जुड़ गई है। कृपया तुरंत अपना पहला संदेश बोलिए: ${session.first_message}`,
          "app",
        );
        dispatch({ type: "log", entry: "opening.nudge", at: Date.now() });
      }
    } catch (error) {
      if (stale()) return;
      attemptRef.current += 1;
      await teardown();
      const message = micDeniedMessage(error) ?? errorMessage(error, "The call couldn't connect.");
      dispatch({ type: "failed", error: message, at: Date.now() });
      toast.error("Call failed", { description: message });
    }
  }, [makeEvents, stopRingback, teardown]);

  const hangUp = useCallback(async () => {
    const { status } = stateRef.current;
    if (!isInCall(status) || status === "ending") return;
    attemptRef.current += 1;
    dispatch({ type: "ending" });
    await teardown();
    if (status === "live") playHangupTone();
    dispatch({ type: "ended", reason: "caller", at: Date.now() });
  }, [teardown]);

  const toggleMic = useCallback(() => {
    const transport = transportRef.current;
    if (!transport) return;
    const muted = !stateRef.current.micMuted;
    transport.setMicMuted(muted);
    dispatch({ type: "mic", muted });
  }, []);

  const toggleSpeaker = useCallback(() => {
    const muted = !stateRef.current.speakerMuted;
    transportRef.current?.setSpeakerMuted(muted);
    dispatch({ type: "speaker", muted });
  }, []);

  const sendText = useCallback(async (text: string) => {
    const transport = transportRef.current;
    const trimmed = text.trim();
    if (!transport || !trimmed) return;
    dispatch({ type: "typed", id: `typed-${Date.now()}`, text: trimmed, at: Date.now() });
    await transport.sendText(trimmed);
  }, []);

  // Remote audio tracks can land after the line connects; pick the agent analyser up when they do.
  useEffect(() => {
    if (state.status !== "live" || analysers.agent) return;
    const timer = window.setInterval(() => {
      const agent = transportRef.current?.getAgentAnalyser() ?? null;
      if (agent) setAnalysers((prev) => ({ ...prev, agent }));
    }, 250);
    return () => window.clearInterval(timer);
  }, [state.status, analysers.agent]);

  // Leaving the page hangs up instead of leaving a line open.
  useEffect(() => {
    return () => {
      attemptRef.current += 1;
      void teardown();
    };
  }, [teardown]);

  const actions = useMemo<CallActions>(
    () => ({ startCall, hangUp, toggleMic, toggleSpeaker, sendText }),
    [startCall, hangUp, toggleMic, toggleSpeaker, sendText],
  );

  const turnCount = state.turns.length;
  const core = useMemo<CallCore>(
    () => ({
      status: state.status,
      transport: state.transport,
      session: state.session,
      dialedAt: state.dialedAt,
      connectedAt: state.connectedAt,
      endedAt: state.endedAt,
      endReason: state.endReason,
      error: state.error,
      micMuted: state.micMuted,
      speakerMuted: state.speakerMuted,
      interruptions: state.interruptions,
      turnCount,
      agentAnalyser: analysers.agent,
      callerAnalyser: analysers.caller,
    }),
    [
      state.status,
      state.transport,
      state.session,
      state.dialedAt,
      state.connectedAt,
      state.endedAt,
      state.endReason,
      state.error,
      state.micMuted,
      state.speakerMuted,
      state.interruptions,
      turnCount,
      analysers,
    ],
  );

  return (
    <ActionsContext value={actions}>
      <CoreContext value={core}>
        <TurnsContext value={state.turns}>
          <LogContext value={state.log}>
            {children}
            {/* Remote WebRTC audio plays through this element. */}
            <audio ref={audioRef} autoPlay hidden />
          </LogContext>
        </TurnsContext>
      </CoreContext>
    </ActionsContext>
  );
}
