# agent.turf

A playground for configurable voice agents. Pick a template (Credit Advisor, Collections & EMI,
Interview Coach, IT & HR Helpdesk), shape the agent's persona, voice, prompts and context, and ring
it from the browser to test it.

Built on a FastAPI backend configured with `uv`, `pydantic` / `pydantic-settings`, `ruff`, and Google's `google-genai` **Interactions** and **Live Interactions** APIs (`v1beta`).

## Setup

1. Install dependencies with `uv`:

   ```bash
   uv sync
   ```

2. Configure environment variables:

   ```bash
   cp .env.example .env
   # Set GEMINI_API_KEY in .env
   ```

3. Run the backend development server:

   ```bash
   uv run uvicorn app.main:app --reload
   ```

4. Install and run the React frontend (`frontend/`):

   ```bash
   cd frontend
   npm install
   npm run dev
   ```

   Vite serves the UI at `http://localhost:5173` and proxies `/api`, `/health`, and WebSocket connections (`/api/v1/live/ws/*`) to `http://127.0.0.1:8000`. The Live tab supports direct browser **WebRTC** (`@google/genai` `InteractionWebRTCTransport` using backend-minted ephemeral `auth_token`s) as well as **WebSocket** relay via FastAPI.

## Endpoints

- `GET /health` — Health and Gemini configuration status.
- `POST /api/v1/interactions` — Create a standard or multi-turn Interaction (`previous_interaction_id`).
- `GET /api/v1/interactions/{interaction_id}` — Fetch an Interaction.
- `POST /api/v1/interactions/{interaction_id}/cancel` — Cancel an Interaction.
- `DELETE /api/v1/interactions/{interaction_id}` — Delete an Interaction.
- `POST /api/v1/live/sessions` — Create a Live Interaction session (`store=False`) and optionally mint an ephemeral `auth_token`.
- `POST /api/v1/live/sessions/{interaction_id}/auth-tokens` — Mint an ephemeral token for client-side WebSocket/WebRTC use.
- `DELETE /api/v1/live/sessions/{interaction_id}/auth-tokens/{auth_token}` — Revoke an ephemeral token.
- `WS /api/v1/live/ws/{interaction_id}` — Bidirectional WebSocket bridge to `client.aio.interactions.connect(id)` (supports raw PCM audio binary frames and JSON `LiveClientMessage` events).

## Lint, Format & Test

```bash
uv run ruff check .
uv run ruff format --check .
uv run pytest
```
