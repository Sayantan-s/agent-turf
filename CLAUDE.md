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
uv run pytest tests/test_calls.py::test_create_call_renders_credit_advisor_and_mints_token   # single test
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

A FastAPI backend wraps Google's `google-genai` **Interactions** and **Live Interactions** APIs (`v1beta`). The React frontend drives text and live voice sessions. The product, **agent.turf**, is a builder for voice agents: each agent is a definition started from a template (Credit Advisor, Collections & EMI, Interview Coach, IT & HR Helpdesk) and tested by ringing it in the playground.

**App wiring** (`app/main.py`): `create_app(settings)` is a factory. The `lifespan` builds one `GeminiInteractionsService` and stores it on `app.state.gemini_service`, plus one `httpx.AsyncClient` on `app.state.http_client` (via `HttpClientDep`). Routers get it via `GeminiServiceDep` (`app/dependencies.py`), which works for both HTTP and WebSocket routes. The genai client is created lazily on first `get_client()` call. `get_client()` raises `GeminiConfigurationError` when no key is set, and routers turn that into 503 (or WS close code 1008).

**Layers:**
- `app/services/gemini.py`: all SDK calls. SDK responses go through `serialize_sdk_object()` and then into Pydantic response models in `app/schemas/`.
- `app/routers/interactions.py`: generic Interactions CRUD, live session creation, ephemeral auth-token mint/revoke, and the WebSocket bridge.
- `app/routers/templates.py` (`GET /api/v1/templates`, `GET /api/v1/templates/{id}`) serves the built-in templates. `app/routers/calls.py` (`POST /api/v1/calls`) takes an inline `AgentDefinition` (so unsaved edits can be tested), renders it, and delegates to `create_live_session` with `store=False`. An unresolved template variable returns 422 with `detail.unresolved`.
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
- **Data and state:** all server data goes through TanStack Query (`features/agent/queries.ts`, the context fetch and call creation are mutations). Client state shared across the tree lives in Zustand stores with `persist`; read them with narrow selectors, never the whole store. Local UI state stays `useState`.
- **Providers nest in `App.tsx`**: `ContextData → Prompt → Call` (inside `QueryClientProvider` in `main.tsx`). Each one exposes `{ state, actions, meta }`.
- **`features/agent/`** is the agent being edited:
  - `draft-store.ts` is the Zustand store `{ templateId, draft }`, persisted under `agent.turf:draft:v1`; an invalid stored draft falls back to the default template. Phase 2 replaces this persistence with the server.
  - `use-agent-draft.ts` composes the store with the template queries: `useAgentDraft()`, `useBootDraft()` (clears pre-agent.turf `pfm-playground:*` keys), the selectors `useDraftField`, `useDraftEdited`, `useAgentNameError`, and `useDraftActions()` (`setGender`, `resetField`, `loadTemplate`).
  - "Edited" means the draft differs from its template. A gender switch swaps an unedited greeting to the template's other-gender greeting, because Hindi verbs agree with the speaker.
- **`features/context/`** resolves the context JSON from the draft's sample or an API request.
  - The last API response is kept in `snapshot-store.ts` under its own localStorage key, so the 2 MB cap never bloats the draft.
  - `resolveForCall()` re-fetches the API during dialing when `refetch_on_call` is on.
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
- **`gemini-live-1` waits for input**, so after connecting the provider sends a nudge, in the agent's language, that carries the `first_message`. That's what `needsOpeningNudge` is for.
- **`features/playground/`** is the view layer: setup panel | phone (orb, controls) | inspector (transcript, events, highlights). `prefs-store.ts` holds per-device settings (caller name, transport, ringback). `Playground` calls `useBootDraft()` and shows a loader until the draft is ready.
  - `use-call-readiness.ts` gives the one reason the call button is disabled.
  - The agent's name comes from `useCallAgentName()` (the session's name) or `useConfiguredAgentName()`. Don't hard-code it.

`lib/api.ts` holds the REST client. `types/agents.ts` mirrors `app/agents/definition.py` and `app/schemas/agents.py`; `types/gemini.ts` mirrors the remaining backend schemas. `lib/query-client.ts` holds the shared `QueryClient` and query keys.

**Ending calls** (`app/prompts/call_ending.py`): `with_auto_end_call()` appends the hang-up instructions and the `end_call` tool to any rendered system prompt when `auto_end_call` is true ("End call automatically" in the setup panel). Keep `end_call` out of the persona prompts.

**Agents** (`app/agents/`): agent.turf is template-driven; nothing persona-specific lives in code.
- `definition.py` holds `AgentDefinition`: name, gender, description, language, voice, model, thinking level, proactive audio, auto end call, `system_prompt`, `greeting`, `context` (`source` sample|api, `sample`, `api` request, `refetch_on_call`), `highlights` (label + path) and `actions` (reserved, phase 3). `BUILTIN_VARIABLES` lists the built-ins.
- `templates/<slug>/` is one seed folder per built-in template: `agent.json` (every definition field except the prompt, greeting and sample, plus `order` and `title`), `system_prompt.md`, `greeting.female.txt`, `greeting.male.txt` and `sample.json`. `templates.py` loads them at startup. To add a template, add a folder; `tests/test_agent_templates.py` checks that every template renders against its own sample for both genders.
- `render.py` builds the built-in values and renders a call: system prompt, greeting, tools, and highlights resolved against the context (a missing path gives `null`, never an error).
- `app/prompts/template.py` renders `{{ path }}`, where a path is a built-in (`caller_name`, `agent_name`, `agent_gender`, `context`) or a dot path from the root of the context JSON (`data.accounts.0.lender`). Objects render as JSON. It's a regex, not a template engine, and unresolved paths raise `TemplateError`.
- Prompts are written for voice output: no markdown, numbers spelled out, short turns; Hindi templates are Devanagari-only. Keep that in mind when editing them.

**Config** (`app/config.py`): `pydantic-settings` reads env vars and `.env`. `get_settings()` is `lru_cache`d and used only when `create_app()` gets no settings; routes read the app's own settings through `SettingsDep` (`app.state.settings`).

## Testing patterns

- Tests build isolated apps with `create_app(Settings(_env_file=None, gemini_api_key=...))` so the local `.env` is never read.
- To mock Gemini, enter `TestClient(app)` (which runs the lifespan), then replace `app.state.gemini_service._client` with a `SimpleNamespace` of `AsyncMock`s that mimics `client.aio.interactions`.
- The WebSocket bridge test monkeypatches `google.genai._interactions_websocket.ws_connect` with an in-memory fake socket. That fake checks the exact Gemini wire events, so update it whenever the dispatcher changes.
- `asyncio_mode = "auto"`, so async tests need no decorator.
