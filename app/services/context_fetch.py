"""Server-side fetch of context JSON, so the browser is never blocked by CORS."""

from __future__ import annotations

import json
import time
from typing import Any

import httpx

from app.schemas.context import ContextFetchRequest, ContextFetchResponse

MAX_RESPONSE_BYTES = 2 * 1024 * 1024
FETCH_TIMEOUT_SECONDS = 15.0


class ContextFetchError(Exception):
    """A fetch failure with the HTTP status the playground should see."""

    def __init__(self, status_code: int, message: str) -> None:
        super().__init__(message)
        self.status_code = status_code
        self.message = message


def create_http_client() -> httpx.AsyncClient:
    return httpx.AsyncClient(timeout=FETCH_TIMEOUT_SECONDS, follow_redirects=True)


async def fetch_context(
    client: httpx.AsyncClient, request: ContextFetchRequest
) -> ContextFetchResponse:
    """Make the request, cap the body at 2 MB and require a JSON response."""
    kwargs: dict[str, Any] = {"headers": request.headers}
    if request.method == "POST" and request.body is not None:
        kwargs["json"] = request.body

    started = time.perf_counter()
    try:
        async with client.stream(request.method, request.url, **kwargs) as response:
            chunks: list[bytes] = []
            size = 0
            async for chunk in response.aiter_bytes():
                size += len(chunk)
                if size > MAX_RESPONSE_BYTES:
                    raise ContextFetchError(413, "The response is larger than 2 MB.")
                chunks.append(chunk)
    except httpx.TimeoutException as exc:
        raise ContextFetchError(504, "The API didn't respond within 15 seconds.") from exc
    except httpx.HTTPError as exc:
        raise ContextFetchError(502, f"Couldn't reach the API: {exc}") from exc

    elapsed_ms = round((time.perf_counter() - started) * 1000)
    raw = b"".join(chunks)

    if not response.is_success:
        snippet = raw[:200].decode("utf-8", errors="replace").strip()
        detail = f"The API responded {response.status_code} {response.reason_phrase}."
        raise ContextFetchError(502, f"{detail} {snippet}".strip())

    try:
        data = json.loads(raw)
    except ValueError as exc:
        raise ContextFetchError(422, "The API didn't return JSON.") from exc

    return ContextFetchResponse(
        status_code=response.status_code,
        elapsed_ms=elapsed_ms,
        size_bytes=size,
        data=data,
    )
