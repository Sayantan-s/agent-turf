# agent.turf — configurable voice agents — design

Date: 2026-12-21 · Status: approved 2026-12-22

## Intent

The product stops being "Ayushi, the Hindi credit expert" and becomes a **builder for voice agents**.
A customer (a non-developer) signs in, starts from a template — Credit Advisor, Collections & EMI,
Interview Coach, IT & HR Helpdesk — or from blank, shapes the agent in the UI, and rings it in the
existing playground to test it. Every save is kept as a version they can go back to.

The playground is the only place an agent runs. There is no telephony, embed or public API.

## Name

The product is **agent.turf** (always lowercase, with the dot). It replaces "pfm-v-agent" and any
"Ayushi"/credit branding in user-facing places: the top bar, sign-in screen, the HTML `<title>`,
`Settings.app_name`, the FastAPI title, `pyproject.toml` `name`/`description`, `frontend/package.json`
`name`, README and CLAUDE.md. The repo folder and the `app` Python package are not renamed.
"Ayushi" stays only as the Credit Advisor template's default agent name.

## Goals

- An **agent definition** that captures everything persona-specific; nothing about "credit" stays
  hard-coded in the call path.
- Agents stored server-side, owned by a signed-in user, available on any device.
- Version history per agent: every save is an immutable version; any version can be viewed and
  restored.
- Four built-in templates shipped as seed files; a customer copies one and edits the copy.
- Test an agent — including unsaved edits — in the existing playground (orb, transcript, events).

## Non-goals

- Telephony, web widgets, published endpoints, outbound calling.
- Organizations, invites, roles, sharing between users. (The schema leaves room: see Data model.)
- Analytics, call recording storage, billing.
- Backward compatibility for `/api/v1/credit-call/*` and the `…:config:v2` localStorage key. Both
  are removed; there are no external consumers.

## Anti-goals (would make this a failure even if it works)

- A customer's API header secrets (tokens in the context-API config) reaching another user, the
  browser after save, or logs.
- A saved version changing after the fact. Versions are append-only.
- The builder feeling like a form dump. The editor keeps Prompt Studio's quality bar (pills,
  preview-in-place, fixed pane sizes) and the beUI/Apple-motion conventions in CLAUDE.md.
- Losing work: navigating away from unsaved edits must warn.

## Constraints

- Backend: FastAPI + Python 3.14 + `uv`; frontend: React 19 + Vite + Tailwind v4 + beUI (CLAUDE.md
  conventions apply to all new UI).
- Gemini quota: free tier allows ~20 `gemini-live-1` calls/day for the whole key. Every test call
  by every user draws from it.
- `end_call` is only delivered at thinking level `minimal`/unset; at `low`+ it is swallowed and the
  frontend treats the stall as a hang-up (`end-call.ts`). The stall check assumes `end_call` is the
  only tool.
- `template.ts` must keep mirroring `app/prompts/template.py`.

## Approaches considered

| | Approach | Trade-off |
|---|---|---|
| A | Browser-only agents in localStorage, JSON import/export | Days of work; no cross-device, no real history, sharing by file |
| **B** | **Postgres + simple sign-in, per-user agents with version history** | **Real persistence and history; adds a DB and auth (weeks)** |
| C | B plus workspaces, invites, roles | Collaboration nobody has asked for yet; mostly overhead for a test playground |

**Picked: B** (user's choice). Customers building their own agents need their work to survive a
cleared browser and follow them across devices, and versioning was asked for; A can't do either.

## The agent definition

One JSON document, validated by a Pydantic model on the server and mirrored in `types/`. It is
what a version stores.

```jsonc
{
  "name": "Ayushi",                 // agent's spoken name
  "gender": "female",               // drives Hindi verb agreement + default voice
  "description": "Credit advisor for bureau reports",   // shown on the agents list
  "language": "hi-IN",
  "voice": "Fola",
  "model": "gemini-live-1",
  "thinking_level": "minimal",
  "proactive_audio": false,
  "auto_end_call": true,
  "system_prompt": "…{{data.credit_report_v3.score}}…",
  "greeting": "नमस्ते! मैं {{agent_name}} बोल रही हूँ…",
  "context": {
    "source": "sample" | "api",
    "sample": { … },                // JSON the agent is tested with (source = sample, or fallback)
    "api": { "method": "GET", "url": "…", "headers": [{ "key": "…", "value": "…", "secret": true }], "body": "" },
    "refetch_on_call": false
  },
  "highlights": [                   // replaces the credit-only report_summary
    { "label": "Score", "path": "data.credit_report_v3.score" },
    { "label": "Top issues", "path": "data.priority_issues_and_resolution_current_report.top_issues" }
  ],
  "actions": []                     // webhook tools, phase 3; empty until then
}
```

Notes:

- **Template variables.** Built-ins become `agent_name`, `agent_gender`, `caller_name`, `context`
  (the whole JSON). `user_name` and `credit_context` are renamed; dot paths into the context are
  unchanged. Seeds are written against the new names.
- **Gendered greetings.** Templates ship a greeting per gender. When a customer switches gender in
  the editor and hasn't edited the greeting, it swaps to the template's other greeting (today's
  behaviour, generalised). The stored agent holds a single `greeting`. *Builder's call: how the
  editor remembers the template's alternative greeting.*
- **Caller name** is a playground setting per test call, not part of the agent.
- **Highlights** render in the inspector's Report tab: scalars as values, arrays as a count plus
  expandable JSON. Unresolved paths show as "—", never an error.
- **Secrets.** Header rows marked `secret` are write-only: the API never returns their values after
  save (it returns `"value": null, "has_value": true`). Context is fetched server-side by agent id so
  the stored secret is used without passing through the browser. Secret values are encrypted at rest
  with a key from settings (`AGENT_SECRET_KEY`, Fernet).

## Data model (Postgres)

```
users          id, firebase_uid (unique), email, name, avatar_url, created_at
agents         id, owner_id → users, template_slug (nullable), head_version_id, created_at,
               updated_at, deleted_at (soft delete)
agent_versions id, agent_id → agents, number (1,2,3… per agent), definition JSONB,
               note (nullable), created_by → users, created_at      — never updated
call_usage     id, user_id → users, agent_id (nullable), interaction_id (nullable),
               created_at                                            — one row per counted call
```

(Login sessions are Firebase session cookies, so there's no sessions table. `users` is keyed by
`firebase_uid` instead of `google_sub`.)

- `workspace_id` is **not** added now; ownership is `owner_id`. Adding workspaces later means a new
  table and a nullable column, not a rewrite.
- Restore = create a new version whose definition copies the old one (history stays linear).
- Templates are **not** in the DB; they're seed files in `app/agents/templates/<slug>/`
  (`agent.json`, `system_prompt.md`, `greeting.female.txt`, `greeting.male.txt`, `sample.json`),
  loaded at startup.
- Tooling: **SQLModel** (user's choice; 0.0.51 supports Python 3.14, Pydantic ≥2.11, SQLAlchemy
  2.0–2.1) with `sqlmodel.ext.asyncio.session.AsyncSession` over asyncpg, and Alembic autogenerating
  from `SQLModel.metadata`.
  - Table models (`table=True`) live in `app/db/models.py`. JSONB and other Postgres-specific
    columns use `sa_column=Column(JSONB)`; the row lock uses `.with_for_update()` on a `select()`.
  - API models: where a table and the API match (`users` → `me`), reuse a non-table SQLModel base
    class. Where they differ on purpose (agent head vs. versions, the definition blob validated as
    `AgentDefinition`, write-only secrets, `call_usage` never exposed), keep separate request and
    response models in `app/schemas/`.
  - Pin `sqlmodel` with an upper bound; it is pre-1.0 and may break between minor versions.
  - Tests use a Postgres test container: the call-limit row lock and JSONB need real Postgres.

## Auth — Firebase Authentication, Google provider only

- **Frontend:** Firebase JS SDK, `signInWithPopup(GoogleAuthProvider)`. Google is the only enabled
  provider. After sign-in the browser posts the Firebase **ID token** to `POST /api/v1/auth/session`.
- **Backend:** `firebase-admin` verifies the ID token (`verify_id_token`, checks
  `sign_in_provider == "google.com"`), upserts the user, and mints a Firebase **session cookie**
  (`create_session_cookie`) set as httpOnly, Secure, SameSite=Lax. Every later request — including
  the WebSocket bridge — is authenticated with `verify_session_cookie`. One mechanism for HTTP and
  WS, and no tokens in JS-readable storage.
- Sign-out: `POST /api/v1/auth/logout` clears the cookie and revokes refresh tokens; the frontend
  also calls Firebase `signOut()`.
- Every `/api/v1/agents*`, `/api/v1/calls`, `/api/v1/context/fetch` route requires a user; agents
  are filtered by `owner_id` (404, not 403, for someone else's agent).
- Firebase is used **only for identity**. Agents, versions and usage stay in Postgres.
- Local dev / tests: `AUTH_DEV_USER=<email>` short-circuits auth to a fixed user; tests otherwise
  monkeypatch the `firebase_admin.auth` verify functions.
- Settings: backend `FIREBASE_PROJECT_ID` + `GOOGLE_APPLICATION_CREDENTIALS` (service account),
  `SESSION_TTL` (Firebase allows 5 min–14 days; default 5 days), `DATABASE_URL`,
  `AGENT_SECRET_KEY`. Frontend `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`,
  `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_APP_ID`. Without a DB URL the app refuses to start
  (the Gemini key stays optional).

## Daily call limit

- Each user may start **`DAILY_CALL_LIMIT`** test calls per day (setting, default **5**). The day
  resets at midnight in `CALL_LIMIT_TIMEZONE` (default `Asia/Kolkata`). *My call on both values.*
- A call counts when `POST /api/v1/calls` creates a Gemini session. Flow, in one transaction:
  lock the user row (`SELECT … FOR UPDATE`), count today's `call_usage` rows, insert a reservation
  if under the limit, commit, create the Gemini session; if session creation fails, delete the
  reservation. Concurrent requests can't overshoot, and a failed setup doesn't cost a call. Calls
  that connect and then drop still count.
- Over the limit: **429** with `detail: {message, limit, used, resets_at}`.
- **Global cap** `DAILY_GLOBAL_CALL_LIMIT` (optional, unset = off) across all users, so a crowd of
  users can't exhaust the shared Gemini key; same 429 shape with `scope: "global"`. *My call.*
- `GET /api/v1/auth/me` and every `/calls` response include `calls: {limit, used, resets_at}`.
- UI: the phone shows "3 of 5 test calls left today" quietly under the call button;
  `use-call-readiness.ts` returns "Daily call limit reached — resets at 12:00 AM" as the disabled
  reason. No toast.
- Not built: per-user overrides or an admin UI. Changing the limit means changing the setting.

## API

```
POST   /api/v1/auth/session                 {id_token} → sets session cookie, returns me
GET    /api/v1/auth/me                      user + calls {limit, used, resets_at}
POST   /api/v1/auth/logout

GET    /api/v1/templates                      list (slug, name, description, language)
GET    /api/v1/templates/{slug}               full definition incl. both greetings

GET    /api/v1/agents                         mine, newest first
POST   /api/v1/agents                         {template_id?} | {definition} → agent + v1
GET    /api/v1/agents/{id}                    agent + head definition
PATCH  /api/v1/agents/{id}                    {definition, note?} → new version (save)
DELETE /api/v1/agents/{id}                    soft delete
GET    /api/v1/agents/{id}/versions           list (number, note, created_at)
GET    /api/v1/agents/{id}/versions/{n}       definition
POST   /api/v1/agents/{id}/versions/{n}/restore → new head version
POST   /api/v1/agents/{id}/duplicate

POST   /api/v1/agents/{id}/context            fetch the agent's context API server-side (uses
                                              stored secrets; same limits as today: http(s),
                                              15 s, 2 MB, JSON)
POST   /api/v1/calls                          {definition, agent_id?, caller_name, context?}
                                              → session (replaces /credit-call/sessions)
```

- `/calls` takes the **inline definition** so unsaved edits can be tested. If `context` is omitted
  it uses the definition's `sample`. Rendering errors keep today's shape: 422 with
  `detail.unresolved`.
- `with_auto_end_call()` is unchanged and still applied after rendering.
- Response: today's session fields plus `highlights: [{label, value}]` in place of `report_summary`,
  and `calls: {limit, used, resets_at}`. 429 when over the daily limit (see Daily call limit).
- `/api/v1/context/fetch` (ad-hoc, browser-provided config) stays for unsaved API configs.
- Generic `/api/v1/interactions*` routes are untouched.

## Frontend

**Routes** (adds a router; *builder's call* between react-router and TanStack Router):

- `/` → redirect to `/agents` (or sign-in).
- `/agents` — my agents (cards: name, description, language, updated) + "New agent" which opens a
  template picker (four templates + Blank).
- `/agents/:id` — the builder: today's three-pane playground, with the setup panel becoming the
  agent editor. Header gets: agent name, Save (with optional note), unsaved-changes dot, History
  drawer (versions list, view read-only, restore).

**State split** (providers stay `{state, actions, meta}`):

- `AgentDraft` (new, replaces most of `ConfigProvider`): loaded from the server, edited locally,
  dirty-tracked against the head version, saved via PATCH. `beforeunload` + router blocker on dirty.
- `PlaygroundPrefs` (localStorage, per device): caller name, transport, ringback.
- `ContextData`, `Prompt`, `Call` keep their roles but read from `AgentDraft`. Nesting:
  `Auth → PlaygroundPrefs → AgentDraft → ContextData → Prompt → Call`.
- Removed: `agent-profiles.ts` and the name-suggestion combobox (the agents list replaces it),
  the v1→v2 config migration.

**Editor sections** (in the setup panel, reusing beUI components):
Identity (name, gender, description) · Voice & model · Prompt & greeting (opens Prompt Studio, as
today) · Context (sample JSON editor / API request, with secret toggles per header) · Highlights
(label + path rows, path picker from the context JSON) · Behaviour (auto end call, proactive audio,
thinking level).

## Templates

Four seeds, each a complete, voice-ready agent (prompts written with the voice-conversation rules
already in `credit_expert.md`: no markdown, numbers spelled out, short turns):

| Slug | Default name | Language | Sample context |
|---|---|---|---|
| `credit-advisor` | Ayushi (f) | hi-IN | today's `sample_credit_context.py`, moved to JSON |
| `collections-emi` | *TBD by builder* | hi-IN | loan + overdue EMI schedule + payment history |
| `interview-coach` | *TBD* | en-IN | candidate profile + target role + question bank |
| `it-hr-helpdesk` | *TBD* | en-IN | employee profile + leave balance + open tickets + policy snippets |

`credit_expert.md` becomes the Credit Advisor's `system_prompt.md`, migrated to the new variable
names. The other three prompts and samples are new content.

## Customer templates (phase 2)

Customers can save an agent as a template that appears in their template picker, alongside the
built-in four.

- **Private to the owner.** There are no workspaces, so a customer's templates are visible only to
  them. *My call; sharing comes with workspaces.*
- **A snapshot, not a link.** Saving copies the agent's current head definition into the template.
  Later edits to the agent don't change the template, and editing an agent made from a template
  doesn't change the template either.
- **Greetings.** The template stores `greetings` for both genders: the agent's greeting for its own
  gender, and for the other gender the origin template's greeting if the agent's greeting is
  unedited, otherwise the same text. The save dialog shows the other-gender greeting as an
  editable field when the agent's language is Hindi, so customers can fix the verb forms there.
  *My call.*
- **Secrets are not copied.** Secret header values are stripped (key kept, `has_value: false`);
  an agent created from the template asks for them again. *My call.*
- **Managing them.** From the agent's header menu: "Save as template". On `/agents`, a "Templates"
  tab lists the customer's templates with rename, edit description, "Update from agent…"
  (overwrite the snapshot from one of their agents) and delete. No version history for templates.
  Built-in templates can't be edited or deleted.
- **Picker.** Two groups: "Built-in" and "My templates" (hidden when empty). Creating an agent
  from either works the same way.

Data model addition:

```
templates      id, owner_id → users, name, description, definition JSONB,
               greetings JSONB {female, male}, source_agent_id (nullable), created_at,
               updated_at, deleted_at
```

API (built-in templates keep their slug as id; customer templates use their UUID):

```
GET    /api/v1/templates                      built-in + mine; each has source "builtin" | "custom"
GET    /api/v1/templates/{id}                 slug or UUID
POST   /api/v1/agents/{id}/save-as-template   {name, description, other_greeting?} → template
PATCH  /api/v1/templates/{id}                 {name?, description?} | {from_agent_id} (custom only)
DELETE /api/v1/templates/{id}                 soft delete (custom only; 403 for built-in)
POST   /api/v1/agents                         {template_id} now accepts slug or UUID
```

Testing additions: owner isolation for templates, built-ins immutable, secrets stripped on save,
snapshot unaffected by later agent edits.

## Phase 3 — webhook actions

Kept out of the first two phases deliberately; the definition reserves `actions`.

- An action = `{name, description, parameters (JSON Schema), url, method, headers (secret-capable)}`.
  Sent to Gemini as function tools alongside `end_call`.
- Execution is **server-side**: on a function-call event, the browser (either transport) posts to
  `POST /api/v1/agents/{id}/actions/{name}/invoke`; the server calls the webhook (same limits as
  context fetch) and returns the result; the browser sends it back as the function result.
- Must revisit before shipping: `end-call.ts`'s stall heuristic (only treat a stall as hang-up when
  no action call is pending and the last tool call wasn't another action), and whether non-
  `end_call` tools are also swallowed at thinking level `low`+. **Spike this first** against
  captured events (quota), and if needed force `minimal` when actions exist.

## Phasing

1. **Generic core, no DB.** Agent definition model, `/calls`, templates on disk, credit pieces
   removed, highlights, frontend reads a definition. Playground works against templates.
2. **Persistence.** Postgres, Firebase sign-in, daily call limit, agents/versions API, `/agents`
   list, builder save/history, secrets, customer templates.
3. **Webhook actions** (after the spike).

## Testing

- Existing patterns hold: `create_app(Settings(_env_file=None, …))`, mocked Gemini client,
  `httpx.MockTransport` for outbound fetches, the fake socket for the WS bridge (update it if the
  bridge starts checking auth).
- New: definition validation, template seed loading (every seed renders against its own sample with
  no unresolved variables), version append-only + restore, owner isolation (user B gets 404 on A's
  agent), secret values never present in any API response, call limit (Nth+1 call → 429, failed
  session creation releases the reservation, day rollover in the configured timezone, concurrent
  requests can't overshoot — needs real Postgres for the row lock), non-Google Firebase tokens
  rejected.

## Left to the builder

Router library; exact editor layout within the existing panel and Prompt Studio
conventions; names and content for the three new templates; how the editor tracks the template's
alternate-gender greeting; Alembic layout.

## Decided after review

- Sign-in: Firebase Authentication with Google only (user).
- ORM: SQLModel (user).
- Product name: agent.turf (user).
- Customer templates: customers can save agents as templates in their picker (user); visibility, snapshot semantics, greetings and secret handling are my calls.
- Frontend data: TanStack Query for all server data; Zustand (with `persist`) for shared client state; frontend work applies the emil-design-eng, vercel-react-best-practices and vercel-composition-patterns skills (user).
- Usage: a per-user daily call limit (user); default value, timezone and the optional global cap
  are my calls.
