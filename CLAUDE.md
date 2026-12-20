# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

Backend (Python ≥3.14, managed with `uv`):

```bash
uv sync                                   # install deps (incl. dev group)
uv run uvicorn app.main:app --reload      # dev server on :8000
uv run ruff check .                       # lint (frontend/ is excluded)
uv run ruff format --check .              # format check (drop --check to apply)
uv run pytest                             # all tests
uv run pytest tests/test_credit_call.py::test_sample_credit_context_endpoint   # single test
```

Frontend (`frontend/`, React 19 + Vite + TypeScript):

```bash
cd frontend && npm install
npm run dev      # Vite on :5173, proxies /health and /api (incl. WebSockets) to :8000
npm run build    # tsc -b && vite build
npm run lint     # eslint
```

Override the proxy target with `VITE_API_TARGET`. Copy `.env.example` to `.env` and set `GEMINI_API_KEY`. Without a key the app still starts. `/health` reports it as unconfigured, and Gemini-backed endpoints return 503.

## Architecture

A FastAPI backend wraps Google's `google-genai` **Interactions** and **Live Interactions** APIs (`v1beta`). The React frontend drives text and live voice sessions. The product feature is a Hindi-speaking credit-expert voice agent. Its name and gender are configurable; the default is "Ayushi", female.

**App wiring** (`app/main.py`): `create_app(settings)` is a factory. The `lifespan` builds one `GeminiInteractionsService` and stores it on `app.state.gemini_service`, plus one `httpx.AsyncClient` on `app.state.http_client` (via `HttpClientDep`). Routers get it via `GeminiServiceDep` (`app/dependencies.py`), which works for both HTTP and WebSocket routes. The genai client is created lazily on first `get_client()` call. `get_client()` raises `GeminiConfigurationError` when no key is set, and routers turn that into 503 (or WS close code 1008).

**Layers:**
- `app/services/gemini.py`: all SDK calls. SDK responses go through `serialize_sdk_object()` and then into Pydantic response models in `app/schemas/`.
- `app/routers/interactions.py`: generic Interactions CRUD, live session creation, ephemeral auth-token mint/revoke, and the WebSocket bridge.
- `app/routers/credit_call.py`: the credit-expert workflow. It renders the system prompt and opening line, then delegates to `create_live_session` with `store=False`. An unresolved template variable returns 422 with `detail.unresolved`. `GET /defaults` serves the default templates, which the frontend editors start from.
- `app/routers/context.py`: `POST /api/v1/context/fetch` makes a user-configured HTTP request server-side, so the browser never hits CORS.
  - Limits: http(s) only, 15 s timeout, 2 MB cap, and the response must be JSON.
  - Tests swap `app.state.http_client` for an `httpx.MockTransport` client.

**Live WebSocket bridge** (`WS /api/v1/live/ws/{interaction_id}`): two concurrent tasks relay traffic between the browser and `client.aio.interactions.connect(id)`.
- Browser to Gemini: binary frames are raw PCM audio. They get base64-encoded and sent as audio input. JSON frames are validated against `LiveClientMessage`, a Pydantic discriminated union on `type` in `app/schemas/interactions.py`. `_dispatch_client_message` then maps them to Gemini event types with a `match` statement. To add a new client message type, add a schema variant to the union and a `case` in the dispatcher.
- Gemini to browser: every server event is serialized and forwarded as JSON.

**Frontend: an inbound-call playground** (React 19, Tailwind v4, Motion). The user rings the agent the way they would place a phone call.

- **UI components are beUI source code** installed with the shadcn CLI (`components.json` registers the `@beui` registry). They live in `src/components/{agents,motion}`, with their helpers in `src/lib`.
  - Add new ones with `npx shadcn@latest add @beui/<slug>`. Don't hand-roll a widget beUI already provides.
  - Theme tokens are at the top of `src/index.css`. The single accent is terracotta, which is also the orb's pigment. `call` and `hangup` are semantic colors only.
  - Motion is tuned to feel like Apple's. The spring tokens live in `src/lib/ease.ts`:
    - They use `visualDuration` with `bounce: 0`. Only add bounce where a gesture carried momentum.
    - Pressables use `SPRING_PRESS`. Switches and segmented indicators use `SPRING_TOGGLE`.
    - Hover and border color transitions take 120ms.
    - Select triggers and tabs activate on mouse **pointer-down** through `src/lib/press.ts`, while touch and keyboard keep click. Reuse the helper for any new menu-like trigger.
    - Tab panels swap instantly.
- **Providers nest in `App.tsx`** in dependency order: `Config → ContextData → Prompt → Call`. Each one exposes `{ state, actions, meta }`.
- **`features/config/`** holds the agent settings, persisted to localStorage under the `…:config:v2` key. `config-provider.tsx` migrates the v1 key.
  - `openingLine` and `systemPrompt` are `null` while they match the defaults.
  - Because the default opening line depends on the agent's gender, a gender switch changes it unless it was edited.
- **`features/agent/`** handles agent identity:
  - `agent-profiles.ts` is a `useSyncExternalStore` store of the last 8 `{name, gender, voice}` profiles. It's written when a call is placed, so typos never become suggestions.
  - `agent-name-field.tsx` is the combobox that suggests them.
  - Hindi verbs agree with the speaker, so the gender drives both the prompt grammar and the default greeting.
- **`features/context/`** resolves the context JSON from the sample, pasted JSON or an API request.
  - The last API response is kept under its own localStorage key, so the 2 MB cap never bloats the config.
  - `resolveForCall()` re-fetches the API during dialing when `refetchOnCall` is on.
- **`features/prompt/`** holds the Prompt Studio: a wide drawer with a TipTap editor where `{{variables}}` are atomic pills.
  - `template.ts` mirrors `app/prompts/template.py`; keep the two in step.
  - The editor holds one paragraph per line, which makes the text round trip lossless. Variables use the node's `renderText`; paste goes through `handlePaste` as plain text.
  - Preview is not a separate mode. The button makes the pills show their resolved values in place (`variable-display.ts`), and the text stays editable.
  - `{{` opens the suggestion menu, and the `suggestion-store.ts` bridge connects that plugin to React.
  - ProseMirror swallows Escape, so `PromptEditor` forwards it through `onEscape` while the menu is closed.
  - `prompt-studio.tsx` is the shell (drawer, header, tabs) and ships in the main bundle, so the drawer opens at once. `studio-body.tsx` carries the editor (about 400 KB); it's lazy-loaded inside the shell and preloaded on hover.
  - Every pane uses the toolbar, scroll area and footer in `studio-frame.tsx`. Their sizes are fixed on purpose: disable a control instead of removing it, and report outcomes in the footers rather than with a toast, which covers the tabs.
  - Scroll areas inside a `Drawer` need `touch-pan-y` (`STUDIO_SCROLLER`), or the browser cancels swipe-to-close.
- **`features/call/`** is the call controller:
  - `call-reducer.ts` is the lifecycle state machine: `idle → dialing → ringing → live → ending → ended | failed`.
  - `call-provider.tsx` owns the transport, plus the ringback and hang-up tones.
  - `call-context.ts` splits the context into core, turns, log and actions, so the high-frequency event log never re-renders the phone.
- **`features/call/transports/`** implements a single `CallTransport` interface twice:
  - `webrtc.ts` connects the browser directly to Gemini with the ephemeral `auth_token`. It's lazy-loaded because it pulls in `@google/genai`.
  - `websocket.ts` relays through the FastAPI bridge above as raw PCM, using `lib/audio.ts`. It counts as connected only after Gemini's `interaction.connected` event.
  - Both feed `transcript-router.ts`. To add a transport, implement `CallTransport`.
  - `end-call.ts` decides when the agent's hang-up happens (`open → closing → ended`), after the goodbye has played. The caller raising something new cancels it.
    - Gemini delivers the `end_call` event only at thinking level `minimal` or unset. At `low` and above the call is swallowed: the turn ends, `status: idle` never arrives, and the model stalls. The controller treats that stall as a hang-up, unless the agent asked a question.
    - The stall check assumes `end_call` is the only tool. Revisit it before adding another.
- **`gemini-live-1` waits for input**, so after connecting the provider sends a Hindi nudge that carries the `first_message`. That's what `needsOpeningNudge` is for.
- **`features/playground/`** is the view layer: setup panel | phone (orb, controls) | inspector (transcript, events, report).
  - `use-call-readiness.ts` gives the one reason the call button is disabled.
  - The agent's name comes from `useCallAgentName()` (the session's name) or `useConfiguredAgentName()`. Don't hard-code it.

`lib/api.ts` holds the REST client, and `types/gemini.ts` mirrors the backend schemas.

**Ending calls** (`app/prompts/call_ending.py`): `with_auto_end_call()` appends the hang-up instructions and the `end_call` tool to any rendered system prompt when `auto_end_call` is true ("End call automatically" in the setup panel). Keep `end_call` out of the persona prompts.

**Credit expert prompt** (`app/prompts/`):
- `credit_expert.md` is the default system prompt template, and `FIRST_MESSAGE_TEMPLATES` holds one greeting per gender.
  - `template.py` renders `{{ path }}`, where a path is a built-in (`user_name`, `agent_name`, `agent_gender`, `credit_context`) or a dot path into the context JSON (`data.accounts.0.lender`). Objects render as JSON.
  - It's a regex, not a template engine, and unresolved paths raise `TemplateError`.
  - Users can override both templates per call.
- The prompt is written for voice output: Devanagari-only Hindi, numbers spelled out, no markdown. Keep that in mind when editing it.
- If a request has no `credit_context`, the code falls back to `app/data/sample_credit_context.py`, a large sample bureau report. `summarize_credit_context()` assumes its shape: `data.credit_report_v3` and `data.priority_issues_and_resolution_current_report`.

**Config** (`app/config.py`): `pydantic-settings` reads env vars and `.env`. `get_settings()` is `lru_cache`d.

## Testing patterns

- Tests build isolated apps with `create_app(Settings(_env_file=None, gemini_api_key=...))` so the local `.env` is never read.
- To mock Gemini, enter `TestClient(app)` (which runs the lifespan), then replace `app.state.gemini_service._client` with a `SimpleNamespace` of `AsyncMock`s that mimics `client.aio.interactions`.
- The WebSocket bridge test monkeypatches `google.genai._interactions_websocket.ws_connect` with an in-memory fake socket. That fake checks the exact Gemini wire events, so update it whenever the dispatcher changes.
- `asyncio_mode = "auto"`, so async tests need no decorator.
