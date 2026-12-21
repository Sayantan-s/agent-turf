# agent.turf Phase 1 — Generic Agent Core Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the hard-coded credit expert with a generic agent definition, four built-in templates and a generic `/api/v1/calls` route, with the playground editing one agent draft in localStorage — and rebrand to agent.turf.

**Architecture:** A Pydantic `AgentDefinition` captures everything persona-specific. Templates are seed folders on disk loaded at startup. `POST /api/v1/calls` takes the definition inline, renders prompt + greeting + highlights, and delegates to the existing `create_live_session`. On the frontend, all server data goes through TanStack Query (templates, template detail, context fetch, call creation), and client state lives in Zustand stores with `persist`: the agent draft being edited, per-device playground prefs, and the last API snapshot. `ConfigProvider` and `ContextDataProvider`'s storage logic go away. `PromptProvider` and `CallProvider` stay React context: they own refs, the transport lifecycle and derived values, and `call-context.ts`'s re-render split already works. Phase 2 swaps the draft store's localStorage persistence for server queries/mutations; nothing in this phase needs a DB.

**Tech Stack:** FastAPI, Pydantic 2, pytest; React 19, TypeScript, Vite, Tailwind v4, beUI, TanStack Query v5 (server data), Zustand v5 (client state).

**Spec:** `docs/superpowers/specs/2026-12-21-configurable-agents-design.md` (phase 1 = "Generic core, no DB" + the Name section).

## Global Constraints

- Product name is **agent.turf** — lowercase, with the dot, everywhere user-facing. Repo folder and the `app` package are not renamed.
- Built-in template variables: `agent_name`, `agent_gender`, `caller_name`, `context`. `user_name` and `credit_context` no longer exist anywhere.
- `template.ts` must keep mirroring `app/prompts/template.py`.
- Voice prompts: no markdown in spoken output, numbers spelled out, short turns; Hindi prompts are Devanagari-only.
- `end_call` stays out of persona prompts; `with_auto_end_call()` is applied after rendering, unchanged.
- No backward compatibility: `/api/v1/credit-call/*` and `pfm-playground:*` localStorage keys are removed (old keys are deleted on load).
- Frontend data fetching uses TanStack Query only — no `useEffect` + `fetch` for server data. Client state that outlives a component or is shared across distant ones uses a Zustand store, read through narrow selectors (`useStore(s => s.x)`), never the whole store. Local UI state stays `useState`.
- Before writing frontend code in Tasks 5–8, load and apply the skills `emil-design-eng`, `vercel-react-best-practices` and `vercel-composition-patterns` (re-render discipline, no boolean-prop sprawl — compound components for the template picker and highlights rows, interaction polish).
- UI follows CLAUDE.md: beUI components, spring tokens from `src/lib/ease.ts`, pointer-down menus via `src/lib/press.ts`, outcomes in footers not toasts.
- Backend checks: `uv run ruff check . && uv run ruff format --check . && uv run pytest`. Frontend checks: `cd frontend && npm run build && npm run lint`.

## Review Focus

1. **A browser with old `pfm-playground:*` keys** opens to the Credit Advisor template with no errors, and the old keys are gone. → manual step in Task 6.
2. **A corrupt or older-shaped draft in localStorage** (missing fields, unknown template slug) falls back to the Credit Advisor template instead of a blank screen. → `isStoredDraft` + the boot fallback in Task 6 with its manual check.
3. **Switching template with unsaved edits** asks before discarding them (anti-goal: losing work). → Task 7.
4. **A highlight path that resolves to nothing, or to a large array/object** gives `null` / the raw value, never a 422 or a crash; the inspector shows "—" or a count. → `test_highlights_*` in Task 2, renderer in Task 8.
5. **Gender switch** swaps an unedited greeting to the template's other gender, and keeps an edited one. → Task 6 action + manual check.

---

## File Structure

Backend — new:
- `app/agents/__init__.py` — re-exports.
- `app/agents/definition.py` — `AgentDefinition` and its sub-models.
- `app/agents/templates.py` — loads seed folders into `AgentTemplate` objects.
- `app/agents/render.py` — builds values, renders prompt/greeting, resolves highlights.
- `app/agents/templates/<slug>/{agent.json,system_prompt.md,greeting.female.txt,greeting.male.txt,sample.json}` × 4.
- `app/schemas/agents.py` — API request/response models.
- `app/routers/templates.py`, `app/routers/calls.py`.
- `tests/test_agent_templates.py`, `tests/test_calls.py`.

Backend — deleted: `app/routers/credit_call.py`, `app/schemas/credit_call.py`, `app/prompts/credit_expert.py`, `app/prompts/credit_expert.md`, `app/data/` (whole package), `tests/test_credit_call.py`. `tests/test_prompt_template.py` loses its credit-specific tests.

Frontend — new:
- `src/lib/query-client.ts` — the shared `QueryClient` and `queryKeys`.
- `src/types/agents.ts` — mirrors `app/schemas/agents.py` + `AgentDefinition`.
- `src/features/agent/queries.ts` — `useTemplates`, `useTemplate`, `templateQuery` options.
- `src/features/agent/draft-store.ts` — Zustand store for the draft being edited (persisted).
- `src/features/agent/use-agent-draft.ts` — selectors and derived values (`edited`, `nameError`, …).
- `src/features/agent/options.ts` — voice/model/language constants (moved from `features/config/options.ts`).
- `src/features/playground/prefs-store.ts` — Zustand store: caller name, transport, ringback (persisted).
- `src/features/context/snapshot-store.ts` — Zustand store for the last API response (persisted, own key).
- `src/features/playground/setup/template-picker.tsx`, `highlights-section.tsx`.
- `src/features/playground/inspector/highlights.tsx` (replaces `report.tsx`).

Frontend — deleted: `src/features/config/` (whole folder), `src/features/agent/agent-profiles.ts`, `agent-name-field.tsx`, `src/features/playground/inspector/report.tsx`.

---

### Task 1: Agent definition and template loader, with the Credit Advisor seed

**Files:**
- Create: `app/agents/__init__.py`, `app/agents/definition.py`, `app/agents/templates.py`
- Create: `app/agents/templates/credit-advisor/{agent.json,system_prompt.md,greeting.female.txt,greeting.male.txt,sample.json}`
- Test: `tests/test_agent_templates.py`

**Interfaces:**
- Produces (in `app/agents/definition.py`):
  - `AgentGender = Literal["female", "male"]`; `ThinkingLevel` re-used from `app/schemas/interactions.py`.
  - `HeaderRow(BaseModel)`: `key: str`, `value: str | None = None`, `secret: bool = False`.
  - `ApiRequestConfig(BaseModel)`: `method: Literal["GET","POST"] = "GET"`, `url: str = ""`, `headers: list[HeaderRow] = []`, `body: str = ""`.
  - `ContextConfig(BaseModel)`: `source: Literal["sample","api"] = "sample"`, `sample: dict[str, Any] = {}`, `api: ApiRequestConfig = ApiRequestConfig()`, `refetch_on_call: bool = False`.
  - `Highlight(BaseModel)`: `label: str` (1–40 chars, stripped), `path: str` (1–200 chars, stripped).
  - `AgentDefinition(BaseModel)`: `name: str` (1–40, stripped), `gender: AgentGender = "female"`, `description: str = ""` (≤140), `language: str = "hi-IN"`, `voice: str = "Fola"`, `model: str = "gemini-live-1"`, `thinking_level: ThinkingLevel = "minimal"`, `proactive_audio: bool = False`, `auto_end_call: bool = True`, `system_prompt: str` (min 1 after strip), `greeting: str` (min 1 after strip), `context: ContextConfig = ContextConfig()`, `highlights: list[Highlight] = []` (≤12), `actions: list[dict[str, Any]] = []`.
- Produces (in `app/agents/templates.py`):
  - `AgentTemplate(BaseModel)`: `slug: str`, `definition: AgentDefinition`, `greetings: dict[AgentGender, str]`.
  - `TEMPLATES_DIR: Path` = `app/agents/templates`.
  - `load_templates(directory: Path = TEMPLATES_DIR) -> dict[str, AgentTemplate]` — ordered by `agent.json`'s `"order"` field.
  - `get_templates() -> dict[str, AgentTemplate]` — `lru_cache`d `load_templates()`.
- `BUILTIN_VARIABLES: dict[str, str]` in `app/agents/definition.py` = `{"agent_name": "The agent's name", "agent_gender": "female or male", "caller_name": "The caller's name the agent verifies", "context": "The whole context JSON"}`.

Seed folder format: `agent.json` holds every `AgentDefinition` field except `system_prompt`, `greeting`, `context.sample`, plus `"order": int`. The loader reads `system_prompt.md` → `system_prompt`, `sample.json` → `context.sample`, both greeting files → `greetings`, and sets `definition.greeting = greetings[definition.gender]`.

Credit Advisor content: `system_prompt.md` = current `app/prompts/credit_expert.md` with `{{user_name}}` → `{{caller_name}}`, `{{credit_context}}` → `{{context}}` (keep the surrounding `<credit_context>` tags as written). Greetings = current `FIRST_MESSAGE_TEMPLATES` with `{{user_name}}` → `{{caller_name}}`. `sample.json` = `get_sample_credit_context()` dumped with `ensure_ascii=False, indent=2`. `agent.json`: `order 1`, name `Ayushi`, gender `female`, description `Explains credit reports and scores, in Hindi`, `hi-IN`, voice `Fola`, thinking `minimal`, highlights:
`Score → data.credit_report_v3.score`, `Bureau → data.credit_report_v3.creditBureau`, `Last updated → data.credit_report_v3.lastUpdatedAt`, `Active accounts → data.credit_report_v3.account.otherAccounts`, `Closed accounts → data.credit_report_v3.account.closedAccounts`, `Top issues → data.priority_issues_and_resolution_current_report.top_issues`.

- [ ] **Step 1: Write the failing tests**

```python
def test_loads_credit_advisor_template() -> None:
    templates = load_templates()
    credit = templates["credit-advisor"]
    assert credit.definition.name == "Ayushi"
    assert credit.definition.context.sample["data"]["credit_report_v3"]["score"] == "702"
    assert credit.definition.greeting == credit.greetings["female"]
    assert "{{caller_name}}" in credit.greetings["male"]
    assert "{{context}}" in credit.definition.system_prompt

def test_no_template_uses_removed_variables() -> None:
    for template in load_templates().values():
        texts = [template.definition.system_prompt, *template.greetings.values()]
        for text in texts:
            assert "user_name" not in extract_variables(text)
            assert "credit_context" not in extract_variables(text)

def test_definition_rejects_blank_prompt_and_name() -> None:
    with pytest.raises(ValidationError):
        AgentDefinition(name="  ", system_prompt="x", greeting="y")
    with pytest.raises(ValidationError):
        AgentDefinition(name="A", system_prompt="   ", greeting="y")

def test_load_templates_reads_a_custom_folder(tmp_path: Path) -> None:
    # write a minimal seed (agent.json with order/name, system_prompt.md, two greetings, sample.json {})
    ...
    assert list(load_templates(tmp_path)) == ["demo"]
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `uv run pytest tests/test_agent_templates.py -v`
Expected: FAIL — `ModuleNotFoundError: No module named 'app.agents'`.

- [ ] **Step 3: Implement `definition.py`, `templates.py` and the credit-advisor seed folder** as specified in Interfaces. Generate `sample.json` with a one-off `uv run python -c` script, not by hand.

- [ ] **Step 4: Run tests to verify they pass**

Run: `uv run pytest tests/test_agent_templates.py -v`
Expected: 4 passed.

- [ ] **Step 5: Commit**

```bash
git add app/agents tests/test_agent_templates.py
git commit -m "feat: agent definition model and template loader with credit advisor seed"
```

---

### Task 2: Render a call from a definition, including highlights

**Files:**
- Create: `app/agents/render.py`
- Test: `tests/test_agent_templates.py` (append)

**Interfaces:**
- Consumes: `AgentDefinition`, `Highlight` (Task 1); `render_template`, `resolve_path`, `_MISSING`, `TemplateError` from `app/prompts/template.py`; `with_auto_end_call` from `app/prompts/call_ending.py`.
- Produces:
  - `build_values(definition: AgentDefinition, caller_name: str, context: dict[str, Any]) -> dict[str, Any]` — keys exactly `agent_name`, `agent_gender`, `caller_name`, `context` (names stripped).
  - `RenderedCall` (frozen dataclass): `system_instruction: str`, `first_message: str`, `tools: list[dict[str, Any]] | None`, `highlights: list[ResolvedHighlight]`.
  - `ResolvedHighlight(BaseModel)`: `label: str`, `path: str`, `value: Any = None`.
  - `resolve_highlights(highlights: list[Highlight], context: dict[str, Any]) -> list[ResolvedHighlight]` — `value` is the raw JSON value at `path`, or `None` if missing. Never raises.
  - `render_call(definition: AgentDefinition, caller_name: str, context: dict[str, Any]) -> RenderedCall` — renders `system_prompt` and `greeting`; if both raise `TemplateError`, raise one `TemplateError` with the union of unresolved paths (system prompt's first, deduped). Applies `with_auto_end_call` when `definition.auto_end_call`.

- [ ] **Step 1: Write the failing tests**

```python
def test_every_template_renders_against_its_own_sample() -> None:
    for slug, template in load_templates().items():
        for gender, greeting in template.greetings.items():
            definition = template.definition.model_copy(update={"gender": gender, "greeting": greeting})
            rendered = render_call(definition, "Rahul", definition.context.sample)
            assert "Rahul" in rendered.first_message, slug
            assert "{{" not in rendered.system_instruction, slug

def test_render_call_reports_unresolved_from_prompt_and_greeting_together() -> None:
    definition = AgentDefinition(name="A", system_prompt="{{x}} {{y}}", greeting="{{y}} {{z}}")
    with pytest.raises(TemplateError) as exc:
        render_call(definition, "R", {})
    assert exc.value.unresolved == ["x", "y", "z"]

def test_auto_end_call_toggles_tool() -> None:
    base = AgentDefinition(name="A", system_prompt="p", greeting="g")
    assert [t["name"] for t in render_call(base, "R", {}).tools] == ["end_call"]
    assert render_call(base.model_copy(update={"auto_end_call": False}), "R", {}).tools is None

def test_highlights_resolve_scalars_lists_and_missing_paths() -> None:
    context = {"a": {"score": "702", "items": [1, 2, 3]}}
    resolved = resolve_highlights(
        [Highlight(label="Score", path="a.score"), Highlight(label="Items", path="a.items"),
         Highlight(label="Gone", path="a.nope.deeper")],
        context,
    )
    assert [h.value for h in resolved] == ["702", [1, 2, 3], None]
```

Path resolution is unchanged from `template.py`: built-ins match whole names only, and every other path walks the context JSON from its root (`data.credit_report_v3.score`, not `context.data…`). The spec's `{{context.data…}}` example is superseded by this.

- [ ] **Step 2: Run to verify failure**

Run: `uv run pytest tests/test_agent_templates.py -v`
Expected: the four new tests FAIL with `ImportError` on `app.agents.render`.

- [ ] **Step 3: Implement `render.py`** per Interfaces.

- [ ] **Step 4: Run to verify pass**

Run: `uv run pytest tests/test_agent_templates.py -v`
Expected: 8 passed.

- [ ] **Step 5: Commit**

```bash
git add app/agents/render.py tests/test_agent_templates.py
git commit -m "feat: render calls and highlights from an agent definition"
```

---

### Task 3: Templates and calls API; remove the credit-call route

**Files:**
- Create: `app/schemas/agents.py`, `app/routers/templates.py`, `app/routers/calls.py`, `tests/test_calls.py`
- Modify: `app/routers/__init__.py`, `app/main.py:14,58`, `app/schemas/__init__.py`, `app/prompts/__init__.py`, `tests/test_prompt_template.py`
- Delete: `app/routers/credit_call.py`, `app/schemas/credit_call.py`, `app/prompts/credit_expert.py`, `app/prompts/credit_expert.md`, `app/data/`, `tests/test_credit_call.py`

**Interfaces:**
- Consumes: Task 1 + Task 2; `GeminiServiceDep`, `CreateLiveSessionRequest`, `GeminiConfigurationError` as `credit_call.py` uses them today.
- Produces (schemas in `app/schemas/agents.py`):
  - `TemplateSummary`: `id` (the slug for built-ins), `source: Literal["builtin", "custom"]` (always `"builtin"` in phase 1; phase 2 adds customer templates), `name, description, language, gender`.
  - `TemplateListResponse`: `templates: list[TemplateSummary]`, `builtins: dict[str, str]`.
  - `TemplateDetailResponse`: `id: str`, `source: Literal["builtin", "custom"]`, `definition: AgentDefinition`, `greetings: dict[AgentGender, str]`.
  - `CreateCallRequest`: `definition: AgentDefinition`, `caller_name: str` (1–120), `context: dict[str, Any] | None = None`, `issue_auth_token: bool = True`.
  - `CallSessionResponse`: `interaction_id, status, model, websocket_path, auth_token, auth_token_expires_at` (as today), `caller_name: str`, `agent_name: str`, `agent_gender: AgentGender`, `first_message: str`, `highlights: list[ResolvedHighlight]`.
- Routes:
  - `GET /api/v1/templates` → `TemplateListResponse` (templates in `order`).
  - `GET /api/v1/templates/{template_id}` → `TemplateDetailResponse`; 404 `{"detail": "Unknown template"}`.
  - `POST /api/v1/calls` → 201 `CallSessionResponse`. Context = `payload.context` if not None else `definition.context.sample`. `TemplateError` → 422 `{"detail": {"message", "unresolved"}}`. `GeminiConfigurationError` → 503. Live request maps definition fields exactly as `credit_call.py` mapped payload fields today (`store=False`, `proactivity_config` when `proactive_audio`).

- [ ] **Step 1: Write the failing tests** in `tests/test_calls.py`, reusing the `_FakeInteraction`/`_FakeAuthToken`/`_mock_gemini` helpers moved from `test_credit_call.py`:

```python
def test_list_templates_returns_four_in_order_with_builtins(): ...
    # [t["id"] for t in body["templates"]] == ["credit-advisor", "collections-emi", "interview-coach", "it-hr-helpdesk"]
    # set(body["builtins"]) == {"agent_name", "agent_gender", "caller_name", "context"}
    # (asserts the full list once Task 4 lands; in this task assert body["templates"][0]["id"] == "credit-advisor")
def test_get_template_detail_and_404(): ...
def test_create_call_renders_credit_advisor_and_mints_token():
    # definition = GET /api/v1/templates/credit-advisor ["definition"]; POST /api/v1/calls {definition, caller_name: "राहुल"}
    # 201; "राहुल जी" in first_message; highlights[0] == {"label": "Score", "path": "data.credit_report_v3.score", "value": "702"}
    # len(highlights[3]["value"]) == 1 and len(highlights[4]["value"]) == 9  (active/closed accounts)
    # create kwargs: store False, generation_config == {"speech_config": [{"voice": "Fola", "language": "hi-IN"}], "thinking_level": "minimal"}
    # tools names == ["end_call"]; '"creditBureau": "Crif"' in system_instruction
def test_create_call_uses_explicit_context_over_sample(): ...
def test_create_call_returns_422_with_unresolved(): ...   # detail.unresolved == ["data.missing"]
def test_create_call_returns_503_without_api_key(): ...
def test_create_call_rejects_blank_system_prompt(): ...   # 422 from validation, Gemini never called
def test_credit_call_routes_are_gone(): ...               # GET /api/v1/credit-call/defaults → 404
```

- [ ] **Step 2: Run to verify failure**

Run: `uv run pytest tests/test_calls.py -v`
Expected: FAIL — 404s on `/api/v1/templates`.

- [ ] **Step 3: Implement schemas and both routers; register them in `app/main.py`; delete the credit files listed above; trim `tests/test_prompt_template.py` to the four generic `render_template`/`extract_variables` tests and update `app/prompts/__init__.py` exports.**

- [ ] **Step 4: Run the full backend suite**

Run: `uv run ruff check . && uv run ruff format --check . && uv run pytest`
Expected: all pass; `grep -rn "credit_context\|user_name\|credit-call" app tests` prints nothing except the `<credit_context>` tag inside `app/agents/templates/credit-advisor/system_prompt.md`.

- [ ] **Step 5: Commit**

```bash
git add -A app tests
git commit -m "feat: templates and calls API; remove credit-call route"
```

---

### Task 4: The three new templates

**Files:**
- Create: `app/agents/templates/collections-emi/*`, `interview-coach/*`, `it-hr-helpdesk/*`
- Modify: `tests/test_calls.py` (tighten the list assertion)

Use the voice-conversation-design skill when writing the prompts. Each `system_prompt.md` follows `credit-advisor/system_prompt.md`'s structure (role, caller verification with `{{caller_name}}`, what to cover, voice rules, boundaries) and embeds `{{context}}` inside a tag named for the domain. Each sample is realistic, ≤ 30 KB, fictional (no real people, lenders or employers).

| Slug | order | name / gender / voice | language | description | Sample contains | Highlights |
|---|---|---|---|---|---|---|
| `collections-emi` | 2 | Kabir / male / Puck | hi-IN | Reminds about overdue EMIs and agrees a payment date, in Hindi | `loan` (lender, product, principal, emi_amount, tenure), `overdue` (amount, days_past_due, missed_emis[]), `payments[]` (date, amount, mode) | Overdue amount, Days past due, EMI amount, Missed EMIs |
| `interview-coach` | 3 | Meera / female / Kore | en-IN | Runs a mock interview and gives feedback, in English | `candidate` (name, experience_years, current_role, skills[]), `target_role` (title, level, company_type), `questions[]` (topic, question) | Target role, Experience, Questions |
| `it-hr-helpdesk` | 4 | Arjun / male / Charon | en-IN | Answers IT and HR questions for employees, in English | `employee` (name, id, department, manager), `leave_balance` (casual, sick, earned), `tickets[]` (id, title, status), `policies[]` (topic, summary) | Department, Leave balance, Open tickets |

Collections prompt boundaries (spell out): never threaten, never discuss the debt with anyone but the verified caller, no calls framed as legal action, offer a payment date rather than demand full payment. English templates: plain English, same voice rules minus the Devanagari rule.

- [ ] **Step 1: Tighten the test** — `test_list_templates_returns_four_in_order_with_builtins` asserts the full slug list from Task 3.
- [ ] **Step 2: Run to verify failure** — `uv run pytest tests/test_calls.py -v` → FAIL on the slug list.
- [ ] **Step 3: Write the three seed folders** per the table.
- [ ] **Step 4: Run** — `uv run pytest` → all pass (`test_every_template_renders_against_its_own_sample` now covers all four, both genders).
- [ ] **Step 5: Commit** — `git add app/agents/templates tests/test_calls.py && git commit -m "feat: collections, interview coach and helpdesk templates"`

---

### Task 5: TanStack Query, types and API client

**Files:**
- Create: `frontend/src/types/agents.ts`, `frontend/src/lib/query-client.ts`, `frontend/src/features/agent/queries.ts`
- Modify: `frontend/package.json` (add `@tanstack/react-query@^5`, `@tanstack/react-query-devtools@^5` as dev dep, `zustand@^5`), `frontend/src/main.tsx` (wrap in `QueryClientProvider`; devtools in dev only), `frontend/src/lib/api.ts`, `frontend/src/types/gemini.ts` (delete `CreditIssueSummary`, `CreditReportSummary`, `SampleCreditContextResponse`, `CreateCreditCallRequest`, `CreditCallSessionResponse`, `PromptDefaultsResponse`)

**Interfaces:**
- Produces in `types/agents.ts` (snake_case, mirroring Task 1/3 exactly): `AgentGender`, `ThinkingLevel`, `HeaderRow`, `ApiRequestConfig`, `ContextConfig`, `Highlight`, `AgentDefinition`, `ResolvedHighlight` (`value: unknown`), `TemplateSummary`, `TemplateListResponse`, `TemplateDetail`, `CreateCallRequest`, `CallSessionResponse`.
- Produces in `lib/api.ts`: `listTemplates(): Promise<TemplateListResponse>`, `getTemplate(slug: string): Promise<TemplateDetail>`, `createCall(payload: CreateCallRequest): Promise<CallSessionResponse>`. Remove `fetchSampleCreditContext`, `fetchPromptDefaults`, `createCreditCallSession` and the stray `console.log`. `fetchContext` stays.
- Produces in `lib/query-client.ts`: `queryClient = new QueryClient({ defaultOptions: { queries: { retry: 1, refetchOnWindowFocus: false } } })`; `queryKeys = { templates: ["templates"] as const, template: (slug: string) => ["templates", slug] as const, health: ["health"] as const }`.
- Produces in `features/agent/queries.ts`: `templatesQuery` and `templateQuery(slug)` (`queryOptions`, `staleTime: Infinity` — seeds don't change while the server runs); hooks `useTemplates()` and `useTemplate(slug: string | null)` (`enabled: slug !== null`).
- `use-health.ts` moves onto `useQuery({ queryKey: queryKeys.health, refetchInterval: 15_000 })`, keeping its `HealthState` return shape.

This task leaves the frontend not compiling until Task 6; fold its commit into Task 6.

- [ ] **Step 1: Install deps, add the provider, types, API functions and query hooks.**
- [ ] **Step 2: Run** `cd frontend && npx tsc -b --noEmit` — errors only in files Task 6 rewrites (`features/config/` consumers, call-provider, context-data-provider, prompt-provider, report, agent-*). Continue to Task 6.

---

### Task 6: Zustand stores for the draft, prefs and API snapshot

**Files:**
- Create: `frontend/src/features/agent/draft-store.ts`, `use-agent-draft.ts`, `options.ts`, `frontend/src/features/playground/prefs-store.ts`, `frontend/src/features/context/snapshot-store.ts`
- Modify: `frontend/src/App.tsx`, `features/agent/use-agent-name.ts`, `features/context/context-data-context.ts`, `context-data-provider.tsx`, `features/call/call-provider.tsx`, `call-context.ts`, `call-reducer.ts`, `transports/types.ts`, every component importing `@/features/config/*`
- Delete: `frontend/src/features/config/`, `features/agent/agent-profiles.ts`, `agent-name-field.tsx`

**Interfaces:**
- Consumes: Task 5's types, API and query hooks.
- Produces:
  - **`usePrefsStore`** (`persist`, name `agent.turf:prefs:v1`): state `{ callerName: string; transport: TransportKind; ringback: boolean }`, default `{ callerName: "Rahul", transport: "webrtc", ringback: true }`; action `set<K>(key: K, value: PrefsState[K])`. Selector hook `useCallerNameError(): string | null` ("Enter the caller's name.").
  - **`useDraftStore`** (`persist`, name `agent.turf:draft:v1`, `version: 1`, `partialize` → `{ templateId, draft }`):
    - state `{ templateId: string | null; draft: AgentDefinition | null }`;
    - actions `update<K extends keyof AgentDefinition>(key, value)`, `updateContext(patch: Partial<ContextConfig>)`, `replace(templateId: string, draft: AgentDefinition)`.
    - `merge` validates the persisted value with `isStoredDraft(value): boolean` (string `templateId`; `draft` has string `name`, `system_prompt`, `greeting` and object `context`); invalid → `{ templateId: null, draft: null }`. `migrate` returns the initial state for any other version.
  - **`useAgentDraft()`** in `use-agent-draft.ts` — the one hook components use, composing the store with `useTemplate(templateId)` and `useTemplates()`:
    - returns `{ status: "loading" | "error" | "ready"; error: string | null; draft: AgentDefinition | null; template: TemplateDetail | undefined; templates: TemplateSummary[]; builtins: Record<string, string>; retry(): void }`.
    - Boot (inside a `useBootDraft()` hook called once in `Playground`): delete every `localStorage` key starting with `pfm-playground:`; once templates load, if `templateId` is null or not in the list, `await queryClient.fetchQuery(templateQuery("credit-advisor"))` and `replace("credit-advisor", detail.definition)`; else spread the stored draft over `template.definition` once so missing fields get defaults.
  - Narrow selector hooks in `use-agent-draft.ts` (components subscribe to only what they read): `useDraftField<K>(key: K): AgentDefinition[K]`, `useDraftEdited(): { edited: boolean; greetingEdited: boolean; systemPromptEdited: boolean }`, `useAgentNameError(): string | null`.
    - `edited` = `JSON.stringify(draft) !== JSON.stringify({...template.definition, greeting: template.greetings[draft.gender]})`; `greetingEdited` = `draft.greeting !== template.greetings[draft.gender]`; `systemPromptEdited` = `draft.system_prompt !== template.definition.system_prompt`.
  - Draft actions needing the template, in `use-agent-draft.ts`: `useDraftActions(): { setGender(g: AgentGender): void; resetField(key: "system_prompt" | "greeting"): void; loadTemplate(slug: string): Promise<void> }`.
    - `setGender(g)`: if `!greetingEdited`, also `greeting = template.greetings[g]`; set `voice = DEFAULT_VOICE[g]` when `voiceGender(voice) !== g` (today's behaviour).
    - `resetField("greeting")` → `template.greetings[draft.gender]`; `resetField("system_prompt")` → `template.definition.system_prompt`.
    - `loadTemplate(slug)`: `fetchQuery(templateQuery(slug))` then `replace(slug, detail.definition)`.
  - **`useSnapshotStore`** (`persist`, name `agent.turf:api-snapshot:v1`; storage errors swallowed so an oversize response lasts the session): `{ snapshot: ApiSnapshot | null; setSnapshot(s: ApiSnapshot | null) }`.
- **Context provider**: keeps its `{state, actions, meta}` shape for consumers but loses its own storage and sample fetch. `source` = `draft.context.source` (`"sample" | "api"`; `"paste"` is gone — the sample JSON *is* the editable paste). Data for `"sample"` = `draft.context.sample`. `send()` becomes a `useMutation({ mutationFn: fetchContext })` writing `useSnapshotStore`; `sending`/`sendError` come from the mutation. `resolveForCall()` returns `draft.context.sample` for sample, today's API logic for api.
- **Call provider**: session creation is `useMutation({ mutationFn: createCall })` invoked with `mutateAsync({ definition: draft, caller_name: prefs.callerName.trim(), context })` inside the existing dialing flow; read draft/prefs with `useDraftStore.getState()` / `usePrefsStore.getState()` at call time instead of mirroring them into refs. Session type → `CallSessionResponse`. `useCallAgentName` reads `session?.agent_name ?? draft.name`. Remove `saveAgentProfile`.
- Provider order in `App.tsx`: `QueryClientProvider (main.tsx) → ContextDataProvider → PromptProvider → CallProvider`. While `useAgentDraft().status !== "ready"`, `Playground` renders the existing empty/loading treatment (Retry button on error) instead of the panels.

- [ ] **Step 1: Implement the stores, hooks and rewiring.**
- [ ] **Step 2: Verify the build** — `cd frontend && npm run build && npm run lint` → exit 0. (Prompt studio and setup UI may still reference old field names; fix just enough to compile — Tasks 7–8 finish them.)
- [ ] **Step 3: Manual check** (backend + `npm run dev`):
  1. In devtools set `localStorage["pfm-playground:config:v2"]="{}"`, reload → app shows Ayushi / Credit Advisor; the key is gone.
  2. Set `localStorage["agent.turf:draft:v1"]='{"state":{"templateId":"nope"},"version":1}'`, reload → falls back to Credit Advisor.
  3. React DevTools "highlight updates": typing in the caller name doesn't re-render the phone or inspector.
  4. Place a call → it connects and greets with the caller name.
- [ ] **Step 4: Commit**

```bash
git add -A frontend
git commit -m "feat(frontend): tanstack query and zustand stores replace config"
```

---

### Task 7: Setup panel — template picker, context editor, highlights

**Files:**
- Create: `frontend/src/features/playground/setup/template-picker.tsx`, `highlights-section.tsx`
- Modify: `setup/setup-panel.tsx`, `setup/agent-section.tsx`, `features/context/context-source-editor.tsx`

**Interfaces:**
- Consumes: `useAgentDraft`, `useDraftField`, `useDraftEdited`, `useDraftActions`, `useDraftStore`, `usePrefsStore` (Task 6).
- Produces: `<TemplatePicker />`, `<HighlightsSection disabled={boolean} />`.

Behaviour:
- **TemplatePicker** sits at the top of the setup panel: a beUI select (pointer-down via `press.ts`) listing `templates` by name with description as secondary text. Choosing a different template when `edited` opens a beUI confirm dialog — title "Switch to {name}?", body "Your changes to {current name} will be replaced.", actions "Switch" / "Keep editing". Not edited → switch immediately. Disabled during a call.
- **Agent section**: name (plain text field, `useAgentNameError()`), gender (segmented, calls `setGender`), description (single-line, 140 max). Remove the profile-suggestion combobox.
- **Caller section** reads/writes `usePrefsStore`. Voice & model + Line sections: thinking level, proactive audio, auto end call write the draft; transport and ringback write prefs.
- **Context editor**: two sources, "Sample JSON" (editable JSON textarea bound to `draft.context.sample`; invalid JSON shows the parse error in place and keeps the last valid object in the draft) and "API request" (today's UI). Copy: replace "Bundled demo bureau report…" with "The JSON this agent is tested with. Comes from the template; edit freely." and the API placeholder with `https://api.example.com/context`. "Load sample" becomes "Reset to template sample".
- **HighlightsSection**: rows of label + path inputs, add (max 12) / remove; the path input suggests leaf and container paths from the current context data (reuse `buildDataTree`/`flattenTree`). Empty state: "Pick values from the context to show in the inspector during a call."

- [ ] **Step 1: Implement the components.**
- [ ] **Step 2: Verify** — `cd frontend && npm run build && npm run lint` → exit 0.
- [ ] **Step 3: Manual check:** switch Credit Advisor → Interview Coach with no edits (instant, English, Meera); edit the name, switch again → dialog appears, "Keep editing" keeps the edit; gender switch on an unedited greeting changes the verb forms (रही → रहा), and after editing the greeting a gender switch leaves it alone; invalid sample JSON shows an error and calling still uses the last valid JSON.
- [ ] **Step 4: Commit** — `git commit -am "feat(frontend): template picker, sample context editor and highlights"` (add new files first).

---

### Task 8: Prompt Studio and inspector on the generic definition

**Files:**
- Modify: `features/prompt/prompt-provider.tsx`, `prompt-context.ts`, `studio-body.tsx`, `editor/variable-pill.tsx`, `template.ts` (doc comment only: built-in names), `features/playground/setup/prompts-section.tsx`, `features/playground/inspector/inspector.tsx`, `features/playground/phone/phone.tsx:129`
- Create: `features/playground/inspector/highlights.tsx`
- Delete: `features/playground/inspector/report.tsx`

**Interfaces:**
- Consumes: `useAgentDraft`, `useDraftField`, `useDraftEdited`, `useDraftActions` (Task 6), `CallSessionResponse.highlights` (Task 5).
- Changes:
  - `PromptProvider`: no `/defaults` fetch and no `DefaultsState`. `BUILTIN_ORDER = ["caller_name", "agent_name", "agent_gender", "context"]`; descriptions from `useAgentDraft().builtins`. `opening`/`system` `TemplateStatus` built from `draft.greeting`/`draft.system_prompt`, `edited` from `useDraftEdited()`. Editing writes via `useDraftStore`'s `update("greeting" | "system_prompt", text)`; the studio's reset calls `resetField`.
  - `studio-body.tsx:211` warning: show when every variable in the system prompt is a built-in other than `context` (i.e. it has neither `{{context}}` nor any context-JSON path) — copy: "No context variables: the agent won't see the data".
  - `variable-pill.tsx`: `"credit_context"` → `"context"`.
  - `phone.tsx:129`: subtitle `{draft.description || templateName} · {language}`.
  - **Highlights tab** (replaces Report; tab label "Highlights"): renders `session.highlights` as a `<dl>` reusing the `Stat` look. `value === null` → "—"; string/number/boolean → text; array → "{n} items" ("1 item" when n = 1) with a disclosure showing pretty JSON (max-height scroll, `STUDIO_SCROLLER`-style `touch-pan-y` not needed here); object → disclosure with pretty JSON. Empty `highlights` → existing `EmptyState` with "This agent has no highlights. Add some in setup." Before any call → existing empty state.

- [ ] **Step 1: Implement.**
- [ ] **Step 2: Verify** — `cd frontend && npm run build && npm run lint` → exit 0; `grep -rn "credit\|Credit\|user_name" frontend/src` → no matches.
- [ ] **Step 3: Manual check:** open Prompt Studio on Collections — pills show `caller_name`/`context` with resolved previews; edit the greeting, reset restores the template's; call Credit Advisor → Highlights tab shows Score 702, Bureau Crif, Active accounts "1 item" (singular for n = 1), Closed accounts "9 items", Top issues expandable.
- [ ] **Step 4: Commit** — `git add -A frontend/src && git commit -m "feat(frontend): prompt studio and highlights on the agent definition"`

---

### Task 9: Rebrand to agent.turf and update docs

**Files:**
- Modify: `frontend/index.html:7`, `frontend/src/features/playground/top-bar.tsx`, `frontend/package.json` (`name`), `frontend/package-lock.json` (`name`, via `npm install`), `pyproject.toml` (`name`, `description`), `uv.lock` (via `uv sync`), `app/config.py` (`app_name`), `app/main.py` (FastAPI `title`, `description`), `README.md`, `CLAUDE.md`, `.env.example` (if it names the product)

Values:
- `<title>agent.turf</title>`; top bar: accent dot, "agent.turf" (font-medium), muted "· Voice playground".
- `pyproject.toml`: `name = "agent-turf"`, `description = "agent.turf — configurable voice agents on Gemini Live"`. `frontend/package.json`: `"name": "agent-turf-frontend"`. `Settings.app_name = "agent.turf"`; FastAPI `title="agent.turf API"`.
- `README.md`: heading `# agent.turf`, one paragraph on what it is (templates, playground), run instructions unchanged.
- `CLAUDE.md`: rewrite the product sentence ("agent.turf is a builder for voice agents…"), replace the `credit_call.py`, credit prompt, `features/config/` and `agent-profiles.ts` bullets with `app/agents/` (definition, templates, render), `routers/templates.py`, `routers/calls.py`, `features/agent/` (draft + storage), `features/playground/prefs-*`, built-in variables list, and the seed folder format. Keep every unchanged section as is.

- [ ] **Step 1: Make the edits; run `uv sync` and `cd frontend && npm install`.**
- [ ] **Step 2: Verify everything** — `uv run ruff check . && uv run ruff format --check . && uv run pytest && cd frontend && npm run build && npm run lint` → all pass; `grep -rni "pfm" --exclude-dir={node_modules,.git,dist,.venv} . | grep -v "docs/superpowers"` → no matches.
- [ ] **Step 3: Commit** — `git add -A && git commit -m "chore: rebrand to agent.turf and update docs"`
