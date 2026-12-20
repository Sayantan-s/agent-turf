"""Turn upstream Gemini failures into logged, readable HTTP responses."""

import logging
from typing import Any

from fastapi import FastAPI, Request, status
from fastapi.responses import JSONResponse

# The SDK raises these but doesn't re-export them publicly (google-genai 3.12).
from google.genai._interactions_errors import APIError, APITimeoutError

logger = logging.getLogger(__name__)

# Gemini statuses that mean the same thing to our client. Anything else, such as a rejected
# API key, is a problem between this server and Gemini, so it becomes a 502.
_PASS_THROUGH = {
    status.HTTP_400_BAD_REQUEST,
    status.HTTP_404_NOT_FOUND,
    status.HTTP_429_TOO_MANY_REQUESTS,
}


def _upstream_message(exc: APIError) -> str:
    """Prefer Gemini's own sentence over the SDK's `Error code: ... - {...}` wrapper."""
    body: Any = exc.body
    if isinstance(body, dict):
        error = body.get("error", body)
        if isinstance(error, dict) and isinstance(error.get("message"), str):
            return error["message"]
    return str(exc)


async def _handle_api_error(request: Request, exc: APIError) -> JSONResponse:
    message = _upstream_message(exc)
    logger.warning(
        "Gemini error on %s %s: %s %s",
        request.method,
        request.url.path,
        exc.status_code or type(exc).__name__,
        message,
    )
    if isinstance(exc, APITimeoutError):
        code = status.HTTP_504_GATEWAY_TIMEOUT
    elif exc.status_code in _PASS_THROUGH:
        code = exc.status_code
    else:
        code = status.HTTP_502_BAD_GATEWAY
    return JSONResponse({"detail": message}, status_code=code)


async def _handle_timeout(request: Request, exc: TimeoutError) -> JSONResponse:
    logger.warning("Timed out on %s %s", request.method, request.url.path)
    return JSONResponse(
        {"detail": "Gemini took too long to respond. Try again in a moment."},
        status_code=status.HTTP_504_GATEWAY_TIMEOUT,
    )


def register_error_handlers(application: FastAPI) -> None:
    """Attach the handlers; Starlette picks the one for the closest parent class."""
    application.add_exception_handler(APIError, _handle_api_error)  # type: ignore[arg-type]
    application.add_exception_handler(TimeoutError, _handle_timeout)  # type: ignore[arg-type]
