/** Mirrors `app/agents/definition.py` and `app/schemas/agents.py`. */

export type AgentGender = "female" | "male";
export type ThinkingLevel = "minimal" | "low" | "medium" | "high";
export type ContextSource = "sample" | "api";
export type TemplateSource = "builtin" | "custom";

export interface HeaderRow {
  /** Client-only row key for React lists; the backend ignores it. */
  id?: string;
  key: string;
  value: string | null;
  secret: boolean;
}

export interface ApiRequestConfig {
  method: "GET" | "POST";
  url: string;
  headers: HeaderRow[];
  /** JSON text, sent with POST only. */
  body: string;
}

export interface ContextConfig {
  source: ContextSource;
  sample: Record<string, unknown>;
  api: ApiRequestConfig;
  /** Fetch the API again while the call dials, so the agent reads fresh data. */
  refetch_on_call: boolean;
}

export interface Highlight {
  label: string;
  path: string;
}

export interface AgentDefinition {
  name: string;
  gender: AgentGender;
  description: string;
  language: string;
  voice: string;
  model: string;
  thinking_level: ThinkingLevel;
  proactive_audio: boolean;
  auto_end_call: boolean;
  system_prompt: string;
  greeting: string;
  context: ContextConfig;
  highlights: Highlight[];
  actions: Record<string, unknown>[];
}

export interface ResolvedHighlight {
  label: string;
  path: string;
  value: unknown;
}

export interface TemplateSummary {
  id: string;
  source: TemplateSource;
  /** Shown in the picker, e.g. "Credit Advisor". */
  title: string;
  /** The agent's default name. */
  name: string;
  description: string;
  language: string;
  gender: AgentGender;
}

export interface TemplateListResponse {
  templates: TemplateSummary[];
  builtins: Record<string, string>;
}

export interface TemplateDetail {
  id: string;
  source: TemplateSource;
  title: string;
  definition: AgentDefinition;
  greetings: Record<AgentGender, string>;
}

export interface CreateCallRequest {
  definition: AgentDefinition;
  caller_name: string;
  context?: Record<string, unknown>;
  issue_auth_token?: boolean;
}

export interface CallSessionResponse {
  interaction_id: string;
  status?: string | null;
  model: string;
  websocket_path: string;
  auth_token?: string | null;
  auth_token_expires_at?: string | null;
  caller_name: string;
  agent_name: string;
  agent_gender: AgentGender;
  first_message: string;
  highlights: ResolvedHighlight[];
}
