export type ResponseModality = "text" | "image" | "audio" | "video" | "document";

export interface HealthResponse {
  status: "ok";
  app_name: string;
  environment: string;
  gemini_configured: boolean;
  gemini_api_version: string;
}

export interface CreateInteractionRequest {
  model?: string;
  input: string;
  system_instruction?: string;
  previous_interaction_id?: string;
  store?: boolean;
  background?: boolean;
  response_modalities?: ResponseModality[];
  temperature?: number;
}

export interface InteractionOutput {
  type?: string;
  text?: string;
  [key: string]: unknown;
}

export interface InteractionResponse {
  id?: string | null;
  status?: string | null;
  model?: string | null;
  outputs?: InteractionOutput[] | null;
  usage?: Record<string, unknown> | null;
  [key: string]: unknown;
}

export interface CreateLiveSessionRequest {
  model?: string;
  system_instruction?: string;
  store?: boolean;
  response_modalities?: ResponseModality[];
  voice?: string;
  language?: string;
  thinking_level?: "minimal" | "low" | "medium" | "high";
  audio_config?: {
    vad_mode?: "auto" | "manual";
    idle_timeout_seconds?: number;
  };
  proactivity_config?: {
    proactive_audio?: boolean;
    proactive_video?: boolean;
  };
  issue_auth_token?: boolean;
}

export interface LiveSessionResponse {
  interaction_id: string;
  status?: string | null;
  model?: string | null;
  websocket_path: string;
  auth_token?: string | null;
  auth_token_expires_at?: string | null;
}

export interface LiveServerEvent {
  event_type: string;
  interaction_id?: string;
  index?: number;
  text?: string;
  data?: string;
  message?: string;
  delta?: {
    type?: string;
    text?: string;
    data?: string;
    mime_type?: string;
  };
  step?: {
    type?: string;
  };
  [key: string]: unknown;
}

export interface ConversationMessage {
  id: string;
  role: "user" | "assistant" | "system";
  text: string;
  interactionId?: string;
  timestamp: string;
}

export type { AgentGender } from "./agents";

export interface ContextFetchRequest {
  method: "GET" | "POST";
  url: string;
  headers: Record<string, string>;
  body?: unknown;
}

export interface ContextFetchResponse {
  status_code: number;
  elapsed_ms: number;
  size_bytes: number;
  data: unknown;
}
