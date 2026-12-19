"""Schemas for fetching context JSON from a user-configured API."""

from typing import Any, Literal

from pydantic import BaseModel, Field, field_validator


class ContextFetchRequest(BaseModel):
    """An HTTP request the backend makes on the playground's behalf."""

    method: Literal["GET", "POST"] = "GET"
    url: str = Field(min_length=1, max_length=2048)
    headers: dict[str, str] = Field(default_factory=dict)
    body: Any | None = Field(default=None, description="JSON body, sent with POST only.")

    @field_validator("url")
    @classmethod
    def _http_only(cls, value: str) -> str:
        url = value.strip()
        if not url.lower().startswith(("http://", "https://")):
            raise ValueError("URL must start with http:// or https://")
        return url


class ContextFetchResponse(BaseModel):
    """The upstream response, parsed as JSON."""

    status_code: int
    elapsed_ms: int
    size_bytes: int
    data: Any
