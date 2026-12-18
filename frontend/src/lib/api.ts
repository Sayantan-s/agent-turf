import type {
  CreateCreditCallRequest,
  CreateInteractionRequest,
  CreateLiveSessionRequest,
  CreditCallSessionResponse,
  HealthResponse,
  InteractionResponse,
  LiveSessionResponse,
  SampleCreditContextResponse,
} from "../types/gemini";

async function parseJsonOrThrow<T>(response: Response): Promise<T> {
  if (!response.ok) {
    let detail = `${response.status} ${response.statusText}`;
    try {
      const body = (await response.json()) as { detail?: string };
      if (body.detail) {
        detail = body.detail;
      }
    } catch {
      // Keep HTTP status fallback when response is not JSON.
    }
    throw new Error(detail);
  }
  return (await response.json()) as T;
}

export async function fetchHealth(): Promise<HealthResponse> {
  const response = await fetch("/health");
  return parseJsonOrThrow<HealthResponse>(response);
}

export async function createInteraction(
  payload: CreateInteractionRequest,
): Promise<InteractionResponse> {
  const response = await fetch("/api/v1/interactions", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return parseJsonOrThrow<InteractionResponse>(response);
}

export async function createLiveSession(
  payload: CreateLiveSessionRequest,
): Promise<LiveSessionResponse> {
  const response = await fetch("/api/v1/live/sessions", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return parseJsonOrThrow<LiveSessionResponse>(response);
}

export async function fetchSampleCreditContext(): Promise<SampleCreditContextResponse> {
  const response = await fetch("/api/v1/credit-call/sample-context");
  return parseJsonOrThrow<SampleCreditContextResponse>(response);
}

export async function createCreditCallSession(
  payload: CreateCreditCallRequest,
): Promise<CreditCallSessionResponse> {
  const response = await fetch("/api/v1/credit-call/sessions", {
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
  const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
  const url = new URL(websocketPath, `${protocol}//${window.location.host}`);
  if (authToken) {
    url.searchParams.set("auth_token", authToken);
  }
  return url.toString();
}
