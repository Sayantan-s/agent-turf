import type { ApiRequestConfig } from "@/types/agents";
import type { ContextFetchRequest } from "@/types/gemini";

export interface ApiSnapshot {
  data: unknown;
  statusCode: number;
  elapsedMs: number;
  sizeBytes: number;
  fetchedAt: number;
  /** The request that produced this response, to tell when the form has moved on. */
  signature: string;
}

export const SENSITIVE_HEADER = /auth|token|secret|key|cookie|password|session/i;

export const requestSignature = (request: ApiRequestConfig) =>
  JSON.stringify([
    request.method,
    request.url.trim(),
    request.headers.filter((row) => row.key.trim()).map((row) => [row.key.trim(), row.value ?? ""]),
    request.method === "POST" ? request.body.trim() : "",
  ]);

export type BodyCheck = { ok: true; value: unknown } | { ok: false; error: string };

export function checkBody(request: ApiRequestConfig): BodyCheck {
  if (request.method !== "POST" || !request.body.trim()) return { ok: true, value: undefined };
  try {
    return { ok: true, value: JSON.parse(request.body) };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "Invalid JSON." };
  }
}

export function checkUrl(url: string): string | null {
  const trimmed = url.trim();
  if (!trimmed) return "Enter the URL to request.";
  if (!/^https?:\/\//i.test(trimmed)) return "The URL must start with http:// or https://";
  return null;
}

export function toFetchPayload(request: ApiRequestConfig, body: unknown): ContextFetchRequest {
  return {
    method: request.method,
    url: request.url.trim(),
    headers: Object.fromEntries(
      request.headers.filter((row) => row.key.trim()).map((row) => [row.key.trim(), row.value ?? ""]),
    ),
    body,
  };
}

export type JsonObjectCheck = { ok: true; value: Record<string, unknown> } | { ok: false; error: string };

export function asJsonObject(value: unknown, what: string): JsonObjectCheck {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return { ok: false, error: `${what} must be a JSON object, not ${Array.isArray(value) ? "an array" : typeof value}.` };
  }
  return { ok: true, value: value as Record<string, unknown> };
}

export function parsePasted(text: string): JsonObjectCheck {
  if (!text.trim()) return { ok: false, error: "Paste a JSON object, or load the sample to start from." };
  try {
    return asJsonObject(JSON.parse(text), "The pasted data");
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "Invalid JSON." };
  }
}
