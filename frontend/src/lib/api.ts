import type {
  ContextFetchRequest,
  ContextFetchResponse,
  CreateCreditCallRequest,
  CreateInteractionRequest,
  CreateLiveSessionRequest,
  CreditCallSessionResponse,
  HealthResponse,
  InteractionResponse,
  LiveSessionResponse,
  PromptDefaultsResponse,
  SampleCreditContextResponse,
} from "../types/gemini";

const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL ?? "").replace(/\/+$/, "");

function apiUrl(path: string): string {
  return `${API_BASE_URL}${path}`;
}

/** A failed API call. `unresolved` lists template variables the backend couldn't fill. */
export class ApiError extends Error {
  readonly status: number;
  readonly unresolved: string[];

  constructor(status: number, message: string, unresolved: string[] = []) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.unresolved = unresolved;
  }
}

type ErrorDetail =
  | string
  | { message?: string; unresolved?: string[] }
  | { msg?: string; loc?: (string | number)[] }[];

function describeDetail(detail: ErrorDetail | undefined): { message: string | null; unresolved: string[] } {
  if (!detail) return { message: null, unresolved: [] };
  if (typeof detail === "string") return { message: detail, unresolved: [] };
  if (Array.isArray(detail)) {
    // FastAPI validation errors: [{ loc: ["body", "url"], msg: "..." }]
    const first = detail[0];
    const field = first?.loc?.filter((part) => part !== "body").join(".");
    return { message: first?.msg ? (field ? `${field}: ${first.msg}` : first.msg) : null, unresolved: [] };
  }
  return { message: detail.message ?? null, unresolved: detail.unresolved ?? [] };
}

async function parseJsonOrThrow<T>(response: Response): Promise<T> {
  if (!response.ok) {
    let message = `${response.status} ${response.statusText}`;
    let unresolved: string[] = [];
    try {
      const body = (await response.json()) as { detail?: ErrorDetail };
      const described = describeDetail(body.detail);
      if (described.message) message = described.message;
      unresolved = described.unresolved;
    } catch {
      // Keep HTTP status fallback when response is not JSON.
    }
    throw new ApiError(response.status, message, unresolved);
  }
  return (await response.json()) as T;
}

export async function fetchHealth(): Promise<HealthResponse> {
  const response = await fetch(apiUrl("/health"));
  return parseJsonOrThrow<HealthResponse>(response);
}

export async function createInteraction(
  payload: CreateInteractionRequest,
): Promise<InteractionResponse> {
  const response = await fetch(apiUrl("/api/v1/interactions"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return parseJsonOrThrow<InteractionResponse>(response);
}

export async function createLiveSession(
  payload: CreateLiveSessionRequest,
): Promise<LiveSessionResponse> {
  const response = await fetch(apiUrl("/api/v1/live/sessions"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return parseJsonOrThrow<LiveSessionResponse>(response);
}

export async function fetchSampleCreditContext(): Promise<SampleCreditContextResponse> {
  const response = await fetch(apiUrl("/api/v1/credit-call/sample-context"));
  return parseJsonOrThrow<SampleCreditContextResponse>(response);
}

export async function fetchPromptDefaults(): Promise<PromptDefaultsResponse> {
  const response = await fetch(apiUrl("/api/v1/credit-call/defaults"));
  return parseJsonOrThrow<PromptDefaultsResponse>(response);
}

/** Fetches context JSON from a user-configured API through the backend (no CORS). */
export async function fetchContext(
  payload: ContextFetchRequest,
  signal?: AbortSignal,
): Promise<ContextFetchResponse> {
  const response = await fetch(apiUrl("/api/v1/context/fetch"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
    signal,
  });
  return parseJsonOrThrow<ContextFetchResponse>(response);
}

export async function createCreditCallSession(
  payload: CreateCreditCallRequest,
): Promise<CreditCallSessionResponse> {
  console.log("Creating credit call session with payload:", payload);
  const response = await fetch(apiUrl("/api/v1/credit-call/sessions"), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return parseJsonOrThrow<CreditCallSessionResponse>(response);
}

export function buildLiveWebSocketUrl(
  websocketPath: string,
  authToken?: string | null,
): string {
  const baseUrl = API_BASE_URL
    ? new URL(API_BASE_URL)
    : new URL(`${window.location.protocol}//${window.location.host}`);
  baseUrl.protocol = baseUrl.protocol === "https:" ? "wss:" : "ws:";

  const url = new URL(websocketPath, baseUrl);
  if (authToken) {
    url.searchParams.set("auth_token", authToken);
  }
  return url.toString();
}
