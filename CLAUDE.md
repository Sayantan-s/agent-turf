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

A FastAPI backend wraps Google's `google-genai` **Interactions** and **Live Interactions** APIs (`v1beta`). The React frontend drives text and live voice sessions. The product feature is "Ayushi", a Hindi-speaking credit-expert voice agent.

**App wiring** (`app/main.py`): `create_app(settings)` is a factory. The `lifespan` builds one `GeminiInteractionsService` and stores it on `app.state.gemini_service`. Routers get it via `GeminiServiceDep` (`app/dependencies.py`), which works for both HTTP and WebSocket routes. The genai client is created lazily on first `get_client()` call. `get_client()` raises `GeminiConfigurationError` when no key is set, and routers turn that into 503 (or WS close code 1008).

**Layers:**
- `app/services/gemini.py`: all SDK calls. SDK responses go through `serialize_sdk_object()` and then into Pydantic response models in `app/schemas/`.
- `app/routers/interactions.py`: generic Interactions CRUD, live session creation, ephemeral auth-token mint/revoke, and the WebSocket bridge.
- `app/routers/credit_call.py`: the Ayushi workflow. It renders the system prompt, then delegates to `create_live_session` with `store=False`.

**Live WebSocket bridge** (`WS /api/v1/live/ws/{interaction_id}`): two concurrent tasks relay traffic between the browser and `client.aio.interactions.connect(id)`.
- Browser to Gemini: binary frames are raw PCM audio. They get base64-encoded and sent as audio input. JSON frames are validated against `LiveClientMessage`, a Pydantic discriminated union on `type` in `app/schemas/interactions.py`. `_dispatch_client_message` then maps them to Gemini event types with a `match` statement. To add a new client message type, add a schema variant to the union and a `case` in the dispatcher.
- Gemini to browser: every server event is serialized and forwarded as JSON.

**Two live transports in the frontend** (`frontend/src/lib/`):
- `webrtc.ts`: a direct browser-to-Gemini WebRTC connection (`@google/genai` `InteractionWebRTCTransport`), authenticated with an ephemeral `auth_token` that the backend mints.
- WebSocket relay through the FastAPI bridge above, with audio handled in `audio.ts`.

`api.ts` holds the REST client, and `types/gemini.ts` mirrors the backend schemas. Most UI lives in `App.tsx`.

**Credit expert prompt** (`app/prompts/`):
- `credit_expert.md` is the system prompt template. It uses `{{user_name}}` and `{{credit_context}}` placeholders, which `credit_expert.py` fills with plain `str.replace`, not a template engine.
- The prompt is written for voice output: Devanagari-only Hindi, numbers spelled out, no markdown. Keep that in mind when editing it.
- If a request has no `credit_context`, the code falls back to `app/data/sample_credit_context.py`, a large sample bureau report. `summarize_credit_context()` assumes its shape: `data.credit_report_v3` and `data.priority_issues_and_resolution_current_report`.

**Config** (`app/config.py`): `pydantic-settings` reads env vars and `.env`. `get_settings()` is `lru_cache`d.

## Testing patterns

- Tests build isolated apps with `create_app(Settings(_env_file=None, gemini_api_key=...))` so the local `.env` is never read.
- To mock Gemini, enter `TestClient(app)` (which runs the lifespan), then replace `app.state.gemini_service._client` with a `SimpleNamespace` of `AsyncMock`s that mimics `client.aio.interactions`.
- The WebSocket bridge test monkeypatches `google.genai._interactions_websocket.ws_connect` with an in-memory fake socket. That fake checks the exact Gemini wire events, so update it whenever the dispatcher changes.
- `asyncio_mode = "auto"`, so async tests need no decorator.
