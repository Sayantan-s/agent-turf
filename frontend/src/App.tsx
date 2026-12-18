import { FormEvent, useEffect, useRef, useState } from "react";
import "./App.css";
import {
  buildLiveWebSocketUrl,
  createCreditCallSession,
  createInteraction,
  createLiveSession,
  fetchHealth,
  fetchSampleCreditContext,
} from "./lib/api";
import { PcmAudioPlayer, PcmAudioRecorder } from "./lib/audio";
import { connectLiveWebRtc, type WebRtcLiveHandle } from "./lib/webrtc";
import type {
  ConversationMessage,
  CreditCallSessionResponse,
  HealthResponse,
  LiveServerEvent,
  LiveSessionResponse,
  ResponseModality,
} from "./types/gemini";

type ActiveTab = "credit-call" | "live" | "interactions";
type LiveTransportMode = "webrtc" | "websocket";
type ConnectionState = "disconnected" | "connecting" | "connected";

function nowLabel(): string {
  return new Date().toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

function makeId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>("credit-call");
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  // Ayushi Credit Expert call state
  const [callerName, setCallerName] = useState("राहुल");
  const [creditModel, setCreditModel] = useState("gemini-live-1");
  const [creditVoice, setCreditVoice] = useState("Fola");
  const [creditLanguage, setCreditLanguage] = useState("hi-IN");
  const [creditContextJson, setCreditContextJson] = useState("");
  const [showContextEditor, setShowContextEditor] = useState(false);
  const [creditCallState, setCreditCallState] = useState<ConnectionState>("disconnected");
  const [creditSession, setCreditSession] = useState<CreditCallSessionResponse | null>(null);
  const [creditMuted, setCreditMuted] = useState(false);
  const [creditTextInput, setCreditTextInput] = useState("");
  const [creditMessages, setCreditMessages] = useState<ConversationMessage[]>([]);
  const [creditEventLog, setCreditEventLog] = useState<string[]>([]);

  // Generic Live Interactions state
  const [transportMode, setTransportMode] = useState<LiveTransportMode>("webrtc");
  const [liveModel, setLiveModel] = useState("gemini-live-1");
  const [voice, setVoice] = useState("Fola");
  const [language, setLanguage] = useState("en-US");
  const [thinkingLevel, setThinkingLevel] = useState<"minimal" | "low" | "medium" | "high">("low");
  const [includeAudioOutput, setIncludeAudioOutput] = useState(true);
  const [proactiveAudio, setProactiveAudio] = useState(false);
  const [liveSystemInstruction, setLiveSystemInstruction] = useState(
    "You are a helpful, concise voice assistant.",
  );
  const [connectionState, setConnectionState] = useState<ConnectionState>("disconnected");
  const [liveSession, setLiveSession] = useState<LiveSessionResponse | null>(null);
  const [micActive, setMicActive] = useState(false);
  const [muted, setMuted] = useState(false);
  const [liveInput, setLiveInput] = useState("");
  const [liveMessages, setLiveMessages] = useState<ConversationMessage[]>([]);
  const [eventLog, setEventLog] = useState<string[]>([]);

  // Standard multi-turn Interactions state
  const [interactionModel, setInteractionModel] = useState("gemini-2.5-flash");
  const [interactionSystemInstruction, setInteractionSystemInstruction] = useState("");
  const [interactionInput, setInteractionInput] = useState("");
  const [previousInteractionId, setPreviousInteractionId] = useState<string | null>(null);
  const [sendingInteraction, setSendingInteraction] = useState(false);
  const [interactionMessages, setInteractionMessages] = useState<ConversationMessage[]>([]);

  const audioElementRef = useRef<HTMLAudioElement | null>(null);
  const creditWebrtcRef = useRef<WebRtcLiveHandle | null>(null);
  const webrtcHandleRef = useRef<WebRtcLiveHandle | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const recorderRef = useRef<PcmAudioRecorder | null>(null);
  const playerRef = useRef<PcmAudioPlayer | null>(null);
  const pendingAssistantIdRef = useRef<string | null>(null);

  useEffect(() => {
    void fetchHealth()
      .then(setHealth)
      .catch((err: unknown) => {
        const message = err instanceof Error ? err.message : "Unable to reach backend";
        setErrorBanner(`Backend health check failed: ${message}`);
      });

    void fetchSampleCreditContext()
      .then((res) => {
        setCreditContextJson(JSON.stringify(res.credit_context, null, 2));
      })
      .catch(() => {
        // Sample context remains optional if backend is offline during initial render.
      });

    return () => {
      void creditWebrtcRef.current?.stop();
      void webrtcHandleRef.current?.stop();
      void recorderRef.current?.stop();
      void playerRef.current?.close();
      wsRef.current?.close();
    };
  }, []);

  const appendCreditLog = (entry: string) => {
    setCreditEventLog((prev) => [`[${nowLabel()}] ${entry}`, ...prev].slice(0, 60));
  };

  const appendCreditMessage = (role: "user" | "assistant" | "system", text: string) => {
    setCreditMessages((prev) => [
      ...prev,
      { id: makeId(), role, text, timestamp: nowLabel() },
    ]);
  };

  const startCreditCall = async () => {
    setErrorBanner(null);

    let parsedContext: Record<string, unknown> | undefined;
    if (creditContextJson.trim()) {
      try {
        parsedContext = JSON.parse(creditContextJson) as Record<string, unknown>;
      } catch {
        setErrorBanner("credit_context must be valid JSON.");
        return;
      }
    }

    const audioEl = audioElementRef.current;
    if (!audioEl) {
      setErrorBanner("Audio output element is not mounted.");
      return;
    }

    setCreditCallState("connecting");
    try {
      const session = await createCreditCallSession({
        user_name: callerName.trim() || "Customer",
        credit_context: parsedContext,
        model: creditModel,
        voice: creditVoice,
        language: creditLanguage.trim() || "hi-IN",
        thinking_level: "low",
        issue_auth_token: true,
      });

      if (!session.auth_token) {
        throw new Error("Backend did not return an ephemeral auth_token for WebRTC.");
      }

      setCreditSession(session);

      const handle = await connectLiveWebRtc(
        session.interaction_id,
        session.auth_token,
        audioEl,
        {
          onEventType: appendCreditLog,
          onTranscript: (source, text) => {
            appendCreditMessage(source === "user" ? "user" : "assistant", text);
          },
          onStatusUpdate: (status) => appendCreditLog(`status: ${status}`),
          onCompleted: () => {
            appendCreditMessage("system", "Call ended.");
            setCreditCallState("disconnected");
            creditWebrtcRef.current = null;
          },
          onError: (message) => setErrorBanner(message),
        },
      );

      creditWebrtcRef.current = handle;
      setCreditMuted(false);
      setCreditCallState("connected");
      appendCreditMessage("system", `Call connected with Ayushi (${session.interaction_id})`);
      appendCreditLog(`webrtc connected (${session.interaction_id})`);

      if (creditModel === "gemini-live-1") {
        await handle.sendText(
          `कॉल जुड़ गई है। कृपया तुरंत अपना पहला संदेश बोलिए: ${session.first_message}`,
        );
      }
    } catch (err: unknown) {
      setCreditCallState("disconnected");
      const message = err instanceof Error ? err.message : "Failed to start credit call";
      setErrorBanner(message);
    }
  };

  const toggleCreditMute = () => {
    const handle = creditWebrtcRef.current;
    if (!handle) {
      return;
    }
    const nextMuted = !creditMuted;
    handle.setMuted(nextMuted);
    setCreditMuted(nextMuted);
    appendCreditLog(nextMuted ? "microphone muted" : "microphone unmuted");
  };

  const endCreditCall = async () => {
    if (creditWebrtcRef.current) {
      await creditWebrtcRef.current.stop();
      creditWebrtcRef.current = null;
    }
    setCreditMuted(false);
    setCreditCallState("disconnected");
  };

  const sendCreditTextTurn = async (event: FormEvent) => {
    event.preventDefault();
    const text = creditTextInput.trim();
    if (!text || !creditWebrtcRef.current || creditCallState !== "connected") {
      return;
    }
    setCreditTextInput("");
    appendCreditMessage("user", text);
    try {
      await creditWebrtcRef.current.sendText(text);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Failed to send text";
      setErrorBanner(message);
    }
  };

  const appendEventLog = (entry: string) => {
    setEventLog((prev) => [`[${nowLabel()}] ${entry}`, ...prev].slice(0, 60));
  };

  const appendLiveMessage = (role: "user" | "assistant" | "system", text: string) => {
    setLiveMessages((prev) => [
      ...prev,
      { id: makeId(), role, text, timestamp: nowLabel() },
    ]);
  };

  const appendAssistantDelta = (textDelta: string) => {
    if (!textDelta) {
      return;
    }
    setLiveMessages((prev) => {
      const activeId = pendingAssistantIdRef.current;
      if (activeId) {
        return prev.map((msg) =>
          msg.id === activeId ? { ...msg, text: `${msg.text}${textDelta}` } : msg,
        );
      }
      const nextId = makeId();
      pendingAssistantIdRef.current = nextId;
      return [
        ...prev,
        { id: nextId, role: "assistant", text: textDelta, timestamp: nowLabel() },
      ];
    });
  };

  const handleWsServerEvent = (event: LiveServerEvent, interactionId: string) => {
    appendEventLog(event.event_type);

    switch (event.event_type) {
      case "interaction.connected":
        appendLiveMessage("system", `Connected via WebSocket (${interactionId})`);
        break;
      case "step.delta":
        if (event.delta?.type === "text" && event.delta.text) {
          appendAssistantDelta(event.delta.text);
        } else if (event.delta?.type === "audio" && event.delta.data) {
          playerRef.current?.enqueueBase64Pcm(event.delta.data);
        }
        break;
      case "output.audio.append":
        if (event.data) {
          playerRef.current?.enqueueBase64Pcm(event.data);
        }
        break;
      case "output.transcript.delta":
        if (event.text) {
          appendAssistantDelta(event.text);
        }
        break;
      case "step.stop":
      case "output.transcript.stop":
        pendingAssistantIdRef.current = null;
        break;
      case "output.interrupted":
        playerRef.current?.interrupt();
        pendingAssistantIdRef.current = null;
        appendEventLog("playback interrupted (barge-in)");
        break;
      case "interaction.completed":
        pendingAssistantIdRef.current = null;
        appendLiveMessage("system", "Live interaction completed.");
        break;
      case "error":
        setErrorBanner(event.message ?? "Gemini Live error event received.");
        break;
      default:
        break;
    }
  };

  const stopWsMic = async () => {
    if (recorderRef.current) {
      await recorderRef.current.stop();
      recorderRef.current = null;
    }
    setMicActive(false);
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: "audio_stream_stop" }));
    }
  };

  const toggleMic = async () => {
    setErrorBanner(null);

    if (transportMode === "webrtc") {
      const handle = webrtcHandleRef.current;
      if (!handle) {
        return;
      }
      const nextMuted = !muted;
      handle.setMuted(nextMuted);
      setMuted(nextMuted);
      appendEventLog(nextMuted ? "webrtc microphone muted" : "webrtc microphone unmuted");
      return;
    }

    if (micActive) {
      await stopWsMic();
      return;
    }

    const ws = wsRef.current;
    if (!ws || ws.readyState !== WebSocket.OPEN) {
      setErrorBanner("Connect to a live session before enabling the microphone.");
      return;
    }

    try {
      const recorder = new PcmAudioRecorder();
      await recorder.start((chunk) => {
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(chunk);
        }
      });
      recorderRef.current = recorder;
      setMicActive(true);
      appendEventLog("microphone streaming (16 kHz PCM)");
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Microphone access failed";
      setErrorBanner(message);
    }
  };

  const disconnectLive = async () => {
    if (webrtcHandleRef.current) {
      await webrtcHandleRef.current.stop();
      webrtcHandleRef.current = null;
    }
    await stopWsMic();
    wsRef.current?.close();
    wsRef.current = null;
    setMuted(false);
    setConnectionState("disconnected");
  };

  const connectLive = async () => {
    setErrorBanner(null);
    setConnectionState("connecting");

    try {
      const modalities: ResponseModality[] | undefined =
        transportMode === "websocket"
          ? includeAudioOutput
            ? ["audio"]
            : ["text"]
          : undefined;

      const session = await createLiveSession({
        model: liveModel,
        system_instruction: liveSystemInstruction.trim() || undefined,
        store: false,
        response_modalities: modalities,
        voice: includeAudioOutput ? voice : undefined,
        language: includeAudioOutput && language.trim() ? language.trim() : undefined,
        thinking_level: thinkingLevel,
        audio_config: transportMode === "websocket" ? { vad_mode: "auto" } : undefined,
        proactivity_config: proactiveAudio ? { proactive_audio: true } : undefined,
        issue_auth_token: true,
      });

      setLiveSession(session);

      if (transportMode === "webrtc") {
        if (!session.auth_token) {
          throw new Error("Backend did not return an ephemeral auth_token for WebRTC.");
        }
        const audioEl = audioElementRef.current;
        if (!audioEl) {
          throw new Error("Audio output element is not mounted.");
        }

        const handle = await connectLiveWebRtc(
          session.interaction_id,
          session.auth_token,
          audioEl,
          {
            onEventType: appendEventLog,
            onTranscript: (source, text) => {
              appendLiveMessage(source === "user" ? "user" : "assistant", text);
            },
            onStatusUpdate: (status) => appendEventLog(`status: ${status}`),
            onCompleted: () => {
              appendLiveMessage("system", "Live WebRTC interaction completed.");
              setConnectionState("disconnected");
              webrtcHandleRef.current = null;
            },
            onError: (message) => setErrorBanner(message),
          },
        );

        webrtcHandleRef.current = handle;
        setMuted(false);
        setConnectionState("connected");
        appendLiveMessage("system", `Connected via WebRTC (${session.interaction_id})`);
        appendEventLog(`webrtc connected (${session.interaction_id})`);
        return;
      }

      playerRef.current ??= new PcmAudioPlayer(24000);
      const wsUrl = buildLiveWebSocketUrl(session.websocket_path, session.auth_token);
      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.onopen = () => {
        setConnectionState("connected");
        appendEventLog(`websocket open (${session.interaction_id})`);
      };

      ws.onmessage = (messageEvent: MessageEvent<string>) => {
        try {
          const parsed = JSON.parse(messageEvent.data) as LiveServerEvent;
          handleWsServerEvent(parsed, session.interaction_id);
        } catch {
          appendEventLog("received non-JSON server message");
        }
      };

      ws.onerror = () => {
        setErrorBanner("WebSocket connection error.");
      };

      ws.onclose = () => {
        void stopWsMic();
        setConnectionState("disconnected");
        wsRef.current = null;
        appendEventLog("websocket closed");
      };
    } catch (err: unknown) {
      setConnectionState("disconnected");
      const message = err instanceof Error ? err.message : "Failed to initialize live session";
      setErrorBanner(message);
    }
  };

  const sendLiveText = async (event: FormEvent) => {
    event.preventDefault();
    const text = liveInput.trim();
    if (!text || connectionState !== "connected") {
      return;
    }

    if (transportMode === "webrtc") {
      if (!webrtcHandleRef.current) {
        return;
      }
      setLiveInput("");
      appendLiveMessage("user", text);
      try {
        await webrtcHandleRef.current.sendText(text);
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : "Failed to send text over WebRTC";
        setErrorBanner(message);
      }
      return;
    }

    if (wsRef.current?.readyState !== WebSocket.OPEN) {
      return;
    }

    pendingAssistantIdRef.current = null;
    wsRef.current.send(JSON.stringify({ type: "text", text }));
    appendLiveMessage("user", text);
    setLiveInput("");
  };

  const completeLiveSession = async () => {
    if (transportMode === "webrtc") {
      await disconnectLive();
      return;
    }
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: "complete" }));
    }
  };

  const sendStandardInteraction = async (event: FormEvent) => {
    event.preventDefault();
    const text = interactionInput.trim();
    if (!text || sendingInteraction) {
      return;
    }

    setErrorBanner(null);
    setSendingInteraction(true);
    setInteractionMessages((prev) => [
      ...prev,
      { id: makeId(), role: "user", text, timestamp: nowLabel() },
    ]);
    setInteractionInput("");

    try {
      const response = await createInteraction({
        model: interactionModel,
        input: text,
        system_instruction: interactionSystemInstruction.trim() || undefined,
        previous_interaction_id: previousInteractionId ?? undefined,
        store: true,
      });

      if (response.id) {
        setPreviousInteractionId(response.id);
      }

      const replyText =
        response.outputs
          ?.map((part) => (typeof part.text === "string" ? part.text : ""))
          .filter(Boolean)
          .join("\n") || JSON.stringify(response, null, 2);

      setInteractionMessages((prev) => [
        ...prev,
        {
          id: makeId(),
          role: "assistant",
          text: replyText,
          interactionId: response.id ?? undefined,
          timestamp: nowLabel(),
        },
      ]);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Interaction request failed";
      setErrorBanner(message);
    } finally {
      setSendingInteraction(false);
    }
  };

  return (
    <div className="app-shell">
      <audio ref={audioElementRef} autoPlay playsInline hidden />

      <header className="app-header">
        <div>
          <h1 className="app-title">Ayushi · Credit Expert Voice Agent</h1>
          <p className="app-subtitle">
            Gemini Live Interactions (<code>@google/genai</code> WebRTC &amp; FastAPI{" "}
            <code>v1beta</code>)
          </p>
        </div>

        <div className="status-row">
          <span
            className={`pill ${health?.gemini_configured ? "pill-ok" : "pill-warn"}`}
          >
            {health
              ? health.gemini_configured
                ? `Gemini Ready (${health.gemini_api_version})`
                : "GEMINI_API_KEY Missing"
              : "Checking Backend..."}
          </span>
          <span className="pill">
            Call: {activeTab === "credit-call" ? creditCallState : connectionState}
          </span>
        </div>
      </header>

      {errorBanner && <div className="error-banner">{errorBanner}</div>}

      <div className="tabs">
        <button
          type="button"
          className={`tab-btn ${activeTab === "credit-call" ? "active" : ""}`}
          onClick={() => setActiveTab("credit-call")}
        >
          Credit Expert Call (Ayushi)
        </button>
        <button
          type="button"
          className={`tab-btn ${activeTab === "live" ? "active" : ""}`}
          onClick={() => setActiveTab("live")}
        >
          Live Sandbox
        </button>
        <button
          type="button"
          className={`tab-btn ${activeTab === "interactions" ? "active" : ""}`}
          onClick={() => setActiveTab("interactions")}
        >
          Multi-Turn Interactions
        </button>
      </div>

      {activeTab === "credit-call" && (
        <div className="grid-layout">
          <aside className="card">
            <h2 className="card-title">Caller &amp; Voice Setup</h2>

            <label className="field">
              Caller Name ({"{{user_name}}"})
              <input
                type="text"
                value={callerName}
                onChange={(e) => setCallerName(e.target.value)}
                disabled={creditCallState !== "disconnected"}
              />
            </label>

            <label className="field">
              Live Model
              <select
                value={creditModel}
                onChange={(e) => setCreditModel(e.target.value)}
                disabled={creditCallState !== "disconnected"}
              >
                <option value="gemini-live-1">gemini-live-1 (auto first greeting)</option>
                <option value="gemini-live-duplex-1">gemini-live-duplex-1</option>
              </select>
            </label>

            <label className="field">
              Voice
              <select
                value={creditVoice}
                onChange={(e) => setCreditVoice(e.target.value)}
                disabled={creditCallState !== "disconnected"}
              >
                <option value="Fola">Fola</option>
                <option value="Puck">Puck</option>
                <option value="Aoede">Aoede</option>
                <option value="Charon">Charon</option>
                <option value="Kore">Kore</option>
                <option value="Fenrir">Fenrir</option>
              </select>
            </label>

            <label className="field">
              Speech Language
              <select
                value={creditLanguage}
                onChange={(e) => setCreditLanguage(e.target.value)}
                disabled={creditCallState !== "disconnected"}
              >
                <option value="hi-IN">hi-IN (Hindi)</option>
                <option value="en-IN">en-IN (Indian English)</option>
                <option value="en-US">en-US (US English)</option>
              </select>
            </label>

            <div className="btn-row">
              {creditCallState === "disconnected" ? (
                <button type="button" className="btn btn-primary" onClick={startCreditCall}>
                  Start Voice Call
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    className={`btn ${creditMuted ? "btn-danger" : "btn-live"}`}
                    onClick={toggleCreditMute}
                    disabled={creditCallState !== "connected"}
                  >
                    {creditMuted ? "Unmute Mic" : "Mute Mic"}
                  </button>
                  <button
                    type="button"
                    className="btn btn-danger"
                    onClick={endCreditCall}
                  >
                    End Call
                  </button>
                </>
              )}
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setShowContextEditor((prev) => !prev)}
              >
                {showContextEditor ? "Hide JSON" : "Edit Credit JSON"}
              </button>
            </div>

            {showContextEditor && (
              <label className="field">
                &lt;credit_context&gt; JSON
                <textarea
                  className="json-editor"
                  value={creditContextJson}
                  onChange={(e) => setCreditContextJson(e.target.value)}
                  disabled={creditCallState !== "disconnected"}
                />
              </label>
            )}

            {creditSession && (
              <div className="card" style={{ padding: 12 }}>
                <div className="card-title" style={{ fontSize: "0.9rem" }}>
                  Report Snapshot
                </div>
                <div className="metrics-grid">
                  <div className="metric-box">
                    <div className="metric-label">Score</div>
                    <div className="metric-value">
                      {creditSession.report_summary.score ?? "—"} ·{" "}
                      {creditSession.report_summary.bureau ?? "—"}
                    </div>
                  </div>
                  <div className="metric-box">
                    <div className="metric-label">Accounts</div>
                    <div className="metric-value">
                      {creditSession.report_summary.active_accounts_count} Active /{" "}
                      {creditSession.report_summary.closed_accounts_count} Closed
                    </div>
                  </div>
                  <div className="metric-box">
                    <div className="metric-label">Enquiries</div>
                    <div className="metric-value">
                      {creditSession.report_summary.enquiries_count}
                    </div>
                  </div>
                  <div className="metric-box">
                    <div className="metric-label">Report Refresh</div>
                    <div className="metric-value">
                      {creditSession.report_summary.days_since_refresh ?? "—"}d ago
                    </div>
                  </div>
                </div>
                {creditSession.report_summary.top_issues.map((issue) => (
                  <div key={issue.category} className="issue-item">
                    <strong>
                      [{issue.criticality}] {issue.issue}
                    </strong>
                    <div className="muted">{issue.recommendation}</div>
                  </div>
                ))}
              </div>
            )}
          </aside>

          <section className="card">
            <h2 className="card-title">Live Voice Call Transcript (Devanagari + Audio)</h2>

            <div className="transcript-box">
              {creditMessages.length === 0 ? (
                <div className="muted">
                  Click <strong>Start Voice Call</strong> to connect over WebRTC. Ayushi will greet{" "}
                  {callerName} first and verify their name before discussing the credit report.
                </div>
              ) : (
                creditMessages.map((msg) => (
                  <div key={msg.id} className={`msg msg-${msg.role}`}>
                    {msg.role !== "system" && (
                      <div className="msg-meta">
                        {msg.role === "assistant" ? "Ayushi" : callerName} · {msg.timestamp}
                      </div>
                    )}
                    {msg.text}
                  </div>
                ))
              )}
            </div>

            <form className="compose-form" onSubmit={sendCreditTextTurn}>
              <input
                type="text"
                value={creditTextInput}
                onChange={(e) => setCreditTextInput(e.target.value)}
                placeholder={
                  creditModel === "gemini-live-duplex-1"
                    ? "Speak via mic (text turns supported on gemini-live-1)"
                    : "Optional text message to Ayushi (e.g. हाँ मैं राहुल बोल रहा हूँ)..."
                }
                disabled={creditCallState !== "connected" || creditModel === "gemini-live-duplex-1"}
              />
              <button
                type="submit"
                className="btn btn-primary"
                disabled={
                  creditCallState !== "connected" ||
                  !creditTextInput.trim() ||
                  creditModel === "gemini-live-duplex-1"
                }
              >
                Send
              </button>
            </form>

            <div>
              <div className="muted" style={{ marginBottom: 6 }}>
                WebRTC DataChannel Events
              </div>
              <div className="event-log">
                {creditEventLog.length === 0 ? (
                  <span>No events yet.</span>
                ) : (
                  creditEventLog.map((line, idx) => <span key={`${line}-${idx}`}>{line}</span>)
                )}
              </div>
            </div>
          </section>
        </div>
      )}

      {activeTab === "live" && (
        <div className="grid-layout">
          <aside className="card">
            <h2 className="card-title">Live Session Config</h2>

            <label className="field">
              Transport
              <select
                value={transportMode}
                onChange={(e) => setTransportMode(e.target.value as LiveTransportMode)}
                disabled={connectionState !== "disconnected"}
              >
                <option value="webrtc">WebRTC (@google/genai, low latency)</option>
                <option value="websocket">WebSocket (FastAPI relay)</option>
              </select>
            </label>

            <label className="field">
              Live Model
              <select
                value={liveModel}
                onChange={(e) => setLiveModel(e.target.value)}
                disabled={connectionState !== "disconnected"}
              >
                <option value="gemini-live-1">gemini-live-1</option>
                <option value="gemini-live-duplex-1">gemini-live-duplex-1</option>
              </select>
            </label>

            <label className="field">
              Voice
              <select
                value={voice}
                onChange={(e) => setVoice(e.target.value)}
                disabled={connectionState !== "disconnected" || !includeAudioOutput}
              >
                <option value="Fola">Fola</option>
                <option value="Puck">Puck</option>
                <option value="Aoede">Aoede</option>
                <option value="Charon">Charon</option>
                <option value="Kore">Kore</option>
                <option value="Fenrir">Fenrir</option>
              </select>
            </label>

            <label className="field">
              Language
              <input
                type="text"
                value={language}
                onChange={(e) => setLanguage(e.target.value)}
                placeholder="en-US"
                disabled={connectionState !== "disconnected" || !includeAudioOutput}
              />
            </label>

            <label className="field">
              Thinking Level
              <select
                value={thinkingLevel}
                onChange={(e) =>
                  setThinkingLevel(
                    e.target.value as "minimal" | "low" | "medium" | "high",
                  )
                }
                disabled={connectionState !== "disconnected"}
              >
                <option value="minimal">minimal</option>
                <option value="low">low</option>
                <option value="medium">medium</option>
                <option value="high">high</option>
              </select>
            </label>

            <label className="checkbox-field">
              <input
                type="checkbox"
                checked={includeAudioOutput}
                onChange={(e) => setIncludeAudioOutput(e.target.checked)}
                disabled={connectionState !== "disconnected" || transportMode === "webrtc"}
              />
              Enable audio response
            </label>

            <label className="checkbox-field">
              <input
                type="checkbox"
                checked={proactiveAudio}
                onChange={(e) => setProactiveAudio(e.target.checked)}
                disabled={connectionState !== "disconnected"}
              />
              Proactive audio
            </label>

            <label className="field">
              System Instruction
              <textarea
                value={liveSystemInstruction}
                onChange={(e) => setLiveSystemInstruction(e.target.value)}
                disabled={connectionState !== "disconnected"}
              />
            </label>

            <div className="btn-row">
              {connectionState === "disconnected" ? (
                <button type="button" className="btn btn-primary" onClick={connectLive}>
                  Start Live Session
                </button>
              ) : (
                <>
                  {transportMode === "webrtc" ? (
                    <button
                      type="button"
                      className={`btn ${muted ? "btn-danger" : "btn-live"}`}
                      onClick={toggleMic}
                      disabled={connectionState !== "connected"}
                    >
                      {muted ? "Unmute Mic" : "Mute Mic"}
                    </button>
                  ) : (
                    <button
                      type="button"
                      className={`btn ${micActive ? "btn-danger" : "btn-live"}`}
                      onClick={toggleMic}
                      disabled={connectionState !== "connected"}
                    >
                      {micActive ? "Stop Mic" : "Start Mic"}
                    </button>
                  )}
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={completeLiveSession}
                    disabled={connectionState !== "connected"}
                  >
                    Complete
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={disconnectLive}
                  >
                    Disconnect
                  </button>
                </>
              )}
            </div>

            {liveSession && (
              <div className="muted">
                <div>Interaction: {liveSession.interaction_id}</div>
                <div>
                  Auth Token: {liveSession.auth_token ? "Ephemeral token minted" : "Server key"}
                </div>
              </div>
            )}
          </aside>

          <section className="card">
            <h2 className="card-title">Live Stream</h2>

            <div className="transcript-box">
              {liveMessages.length === 0 ? (
                <div className="muted">
                  Start a live session to stream audio over WebRTC (or WebSocket) and view live
                  transcripts here.
                </div>
              ) : (
                liveMessages.map((msg) => (
                  <div key={msg.id} className={`msg msg-${msg.role}`}>
                    {msg.role !== "system" && (
                      <div className="msg-meta">
                        {msg.role} · {msg.timestamp}
                      </div>
                    )}
                    {msg.text}
                  </div>
                ))
              )}
            </div>

            <form className="compose-form" onSubmit={sendLiveText}>
              <input
                type="text"
                value={liveInput}
                onChange={(e) => setLiveInput(e.target.value)}
                placeholder={
                  transportMode === "webrtc" && liveModel === "gemini-live-duplex-1"
                    ? "Discrete text turns are supported on gemini-live-1..."
                    : "Send text into the live interaction..."
                }
                disabled={
                  connectionState !== "connected" ||
                  (transportMode === "webrtc" && liveModel === "gemini-live-duplex-1")
                }
              />
              <button
                type="submit"
                className="btn btn-primary"
                disabled={
                  connectionState !== "connected" ||
                  !liveInput.trim() ||
                  (transportMode === "webrtc" && liveModel === "gemini-live-duplex-1")
                }
              >
                Send
              </button>
            </form>

            <div>
              <div className="muted" style={{ marginBottom: 6 }}>
                Live Server Events
              </div>
              <div className="event-log">
                {eventLog.length === 0 ? (
                  <span>No events yet.</span>
                ) : (
                  eventLog.map((line, idx) => <span key={`${line}-${idx}`}>{line}</span>)
                )}
              </div>
            </div>
          </section>
        </div>
      )}

      {activeTab === "interactions" && (
        <div className="grid-layout">
          <aside className="card">
            <h2 className="card-title">Interaction Config</h2>

            <label className="field">
              Model
              <select
                value={interactionModel}
                onChange={(e) => setInteractionModel(e.target.value)}
              >
                <option value="gemini-2.5-flash">gemini-2.5-flash</option>
                <option value="gemini-3.8-flash">gemini-3.8-flash</option>
                <option value="gemini-4-hydrogen">gemini-4-hydrogen</option>
              </select>
            </label>

            <label className="field">
              System Instruction
              <textarea
                value={interactionSystemInstruction}
                onChange={(e) => setInteractionSystemInstruction(e.target.value)}
                placeholder="Optional system instruction..."
              />
            </label>

            <div className="muted">
              Previous Interaction ID: {previousInteractionId ?? "None (new thread)"}
            </div>

            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => {
                setPreviousInteractionId(null);
                setInteractionMessages([]);
              }}
            >
              Reset Thread
            </button>
          </aside>

          <section className="card">
            <h2 className="card-title">Stateful Multi-Turn Chat</h2>

            <div className="transcript-box">
              {interactionMessages.length === 0 ? (
                <div className="muted">
                  Send a prompt to start a stateful thread via <code>previous_interaction_id</code>.
                </div>
              ) : (
                interactionMessages.map((msg) => (
                  <div key={msg.id} className={`msg msg-${msg.role}`}>
                    <div className="msg-meta">
                      {msg.role} · {msg.timestamp}
                      {msg.interactionId ? ` · ${msg.interactionId}` : ""}
                    </div>
                    {msg.text}
                  </div>
                ))
              )}
            </div>

            <form className="compose-form" onSubmit={sendStandardInteraction}>
              <input
                type="text"
                value={interactionInput}
                onChange={(e) => setInteractionInput(e.target.value)}
                placeholder="Ask Gemini..."
                disabled={sendingInteraction}
              />
              <button
                type="submit"
                className="btn btn-primary"
                disabled={sendingInteraction || !interactionInput.trim()}
              >
                {sendingInteraction ? "Sending..." : "Send"}
              </button>
            </form>
          </section>
        </div>
      )}
    </div>
  );
}
