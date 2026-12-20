"""Service wrapper around Google GenAI's Interactions and Live Interactions APIs."""

from __future__ import annotations

import asyncio
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from datetime import UTC, datetime, timedelta
from typing import Any

from google import genai
from google.genai.interactions import InteractionWebSocketConnection
from pydantic import BaseModel

from app.config import Settings
from app.schemas.interactions import (
    AuthTokenResponse,
    CreateInteractionRequest,
    CreateLiveSessionRequest,
    InteractionResponse,
    LiveSessionResponse,
)

# 429 is left out on purpose: the SDK honours `retry-after`, which is hours long once a daily
# quota is spent, so retrying it would hang the request without any error or log line.
_RETRY_OPTIONS = {"attempts": 3, "http_status_codes": [408, 500, 502, 503, 504]}

# A caller is listening to a dial tone while the session is created.
LIVE_SESSION_TIMEOUT_SECONDS = 20.0


class GeminiConfigurationError(RuntimeError):
    """Raised when required Gemini API credentials are missing."""


def serialize_sdk_object(obj: Any) -> dict[str, Any]:
    """Normalize a GenAI SDK Pydantic model or mapping into a JSON-serializable dict."""
    if isinstance(obj, BaseModel):
        return obj.model_dump(mode="json", exclude_none=True)
    if isinstance(obj, dict):
        return obj
    return {"value": obj}


class GeminiInteractionsService:
    """Async service managing Gemini Interactions and Live Interactions connections."""

    def __init__(self, settings: Settings) -> None:
        self._settings = settings
        self._client: genai.Client | None = None

    @property
    def is_configured(self) -> bool:
        """Return True if a non-empty Gemini API key is configured."""
        return bool(self._settings.gemini_api_key)

    def _build_http_options(self) -> dict[str, Any]:
        options: dict[str, Any] = {
            "api_version": self._settings.gemini_api_version,
            "retry_options": _RETRY_OPTIONS,
        }
        if self._settings.gemini_base_url:
            options["base_url"] = self._settings.gemini_base_url
        return options

    def _build_client(self, api_key: str) -> genai.Client:
        return genai.Client(
            api_key=api_key,
            http_options=self._build_http_options(),
        )

    def get_client(self) -> genai.Client:
        """Return the shared GenAI client, initializing it on first access."""
        if self._client is None:
            print("Initializing GeminiInteractionsService client...", self._settings.gemini_api_key)
            if not self._settings.gemini_api_key:
                raise GeminiConfigurationError(
                    "GEMINI_API_KEY is not configured. Set it in your environment or .env file."
                )
            self._client = self._build_client(self._settings.gemini_api_key)
        return self._client

    async def close(self) -> None:
        """Close the underlying async GenAI client transport if initialized."""
        if self._client is not None:
            await self._client.aio.aclose()
            self._client = None

    async def create_interaction(self, request: CreateInteractionRequest) -> InteractionResponse:
        """Create a standard or multi-turn Gemini Interaction."""
        client = self.get_client()
        payload: dict[str, Any] = {
            "model": request.model or self._settings.gemini_interaction_model,
            "input": request.input,
            "store": request.store,
            "background": request.background,
        }
        if request.system_instruction is not None:
            payload["system_instruction"] = request.system_instruction
        if request.previous_interaction_id is not None:
            payload["previous_interaction_id"] = request.previous_interaction_id
        if request.response_modalities is not None:
            payload["response_modalities"] = request.response_modalities
        if request.tools is not None:
            payload["tools"] = request.tools

        generation_config: dict[str, Any] = {}
        if request.temperature is not None:
            generation_config["temperature"] = request.temperature
        if request.max_output_tokens is not None:
            generation_config["max_output_tokens"] = request.max_output_tokens
        if request.thinking_level is not None:
            generation_config["thinking_level"] = request.thinking_level
        if generation_config:
            payload["generation_config"] = generation_config

        interaction = await client.aio.interactions.create(**payload)
        return InteractionResponse.model_validate(serialize_sdk_object(interaction))

    async def get_interaction(self, interaction_id: str) -> InteractionResponse:
        """Retrieve an existing interaction by ID."""
        client = self.get_client()
        interaction = await client.aio.interactions.get(interaction_id)
        return InteractionResponse.model_validate(serialize_sdk_object(interaction))

    async def cancel_interaction(self, interaction_id: str) -> InteractionResponse:
        """Cancel an in-progress interaction by ID."""
        client = self.get_client()
        interaction = await client.aio.interactions.cancel(interaction_id)
        return InteractionResponse.model_validate(serialize_sdk_object(interaction))

    async def delete_interaction(self, interaction_id: str) -> None:
        """Delete a stored interaction by ID."""
        client = self.get_client()
        await client.aio.interactions.delete(interaction_id)

    def _build_live_generation_config(self, request: CreateLiveSessionRequest) -> dict[str, Any]:
        generation_config: dict[str, Any] = {}

        wants_audio = (
            request.response_modalities is None
            or "audio" in request.response_modalities
            or request.voice is not None
            or request.language is not None
        )
        if wants_audio:
            voice = request.voice or self._settings.gemini_default_voice
            speech_entry: dict[str, Any] = {"voice": voice}
            if request.language:
                speech_entry["language"] = request.language
            generation_config["speech_config"] = [speech_entry]

        if request.audio_config is not None:
            audio_cfg = request.audio_config.model_dump(exclude_none=True)
            idle_timeout = audio_cfg.pop("idle_timeout_seconds", None)
            if idle_timeout is not None:
                audio_cfg["standby_config"] = {"idle_timeout_seconds": idle_timeout}
            if audio_cfg:
                generation_config["audio_config"] = audio_cfg

        if request.proactivity_config is not None:
            proactivity_cfg = request.proactivity_config.model_dump(exclude_none=True)
            if proactivity_cfg:
                generation_config["proactivity_config"] = proactivity_cfg

        if request.thinking_level is not None:
            generation_config["thinking_level"] = request.thinking_level

        return generation_config

    async def create_live_session(self, request: CreateLiveSessionRequest) -> LiveSessionResponse:
        """Create a live interaction, raising `TimeoutError` if Gemini takes too long."""
        async with asyncio.timeout(LIVE_SESSION_TIMEOUT_SECONDS):
            return await self._create_live_session(request)

    async def _create_live_session(self, request: CreateLiveSessionRequest) -> LiveSessionResponse:
        """Initialize a Live Interaction session and optionally mint an ephemeral auth token."""
        client = self.get_client()
        model = request.model or self._settings.gemini_live_model
        payload: dict[str, Any] = {
            "model": model,
            "store": request.store,
            "api_version": self._settings.gemini_api_version,
        }
        if request.response_modalities is not None:
            payload["response_modalities"] = request.response_modalities
        if request.input is not None:
            payload["input"] = request.input
        if request.input_mode is not None:
            payload["input_mode"] = request.input_mode
        if request.system_instruction is not None:
            payload["system_instruction"] = request.system_instruction
        if request.previous_interaction_id is not None:
            payload["previous_interaction_id"] = request.previous_interaction_id
        if request.tools is not None:
            payload["tools"] = request.tools

        generation_config = self._build_live_generation_config(request)
        if generation_config:
            payload["generation_config"] = generation_config

        interaction = await client.aio.interactions.create(**payload)
        interaction_data = serialize_sdk_object(interaction)
        interaction_id = interaction_data.get("id")
        if not interaction_id:
            raise RuntimeError("Gemini Interactions API did not return an interaction ID.")

        auth_token: str | None = None
        expires_at: datetime | None = None
        if request.issue_auth_token:
            token_resp = await self.create_auth_token(
                interaction_id=interaction_id,
                ttl_seconds=request.auth_token_ttl_seconds,
            )
            auth_token = token_resp.auth_token
            expires_at = token_resp.expires_at

        return LiveSessionResponse(
            interaction_id=interaction_id,
            status=interaction_data.get("status"),
            model=interaction_data.get("model", model),
            websocket_path=f"/api/v1/live/ws/{interaction_id}",
            auth_token=auth_token,
            auth_token_expires_at=expires_at,
        )

    async def create_auth_token(
        self,
        interaction_id: str,
        ttl_seconds: int | None = None,
    ) -> AuthTokenResponse:
        """Mint a short-lived ephemeral auth token scoped to a live interaction."""
        client = self.get_client()
        effective_ttl = ttl_seconds or self._settings.gemini_default_token_ttl_seconds
        expire_time = datetime.now(UTC) + timedelta(seconds=effective_ttl)
        token = await client.aio.interactions.auth_tokens.create(
            interaction_id,
            expire_time=expire_time,
            api_version=self._settings.gemini_api_version,
        )
        if not token.auth_token:
            raise RuntimeError("Gemini auth_tokens.create did not return an auth_token.")
        return AuthTokenResponse(
            interaction_id=interaction_id,
            auth_token=token.auth_token,
            expires_at=token.expires_at,
        )

    async def revoke_auth_token(self, interaction_id: str, auth_token: str) -> None:
        """Revoke an ephemeral auth token for a live interaction."""
        client = self.get_client()
        await client.aio.interactions.auth_tokens.delete(
            interaction_id,
            auth_token,
            api_version=self._settings.gemini_api_version,
        )

    @asynccontextmanager
    async def open_live_connection(
        self,
        interaction_id: str,
        *,
        auth_token: str | None = None,
    ) -> AsyncIterator[InteractionWebSocketConnection[Any, Any]]:
        """Open a bidirectional WebSocket connection to an existing live interaction."""
        scoped_client: genai.Client | None = None
        if auth_token:
            scoped_client = self._build_client(auth_token)
            active_client = scoped_client
        else:
            active_client = self.get_client()

        try:
            async with active_client.aio.interactions.connect(
                interaction_id,
                api_version=self._settings.gemini_api_version,
                timeout=self._settings.gemini_live_connect_timeout,
            ) as connection:
                yield connection
        finally:
            if scoped_client is not None:
                await scoped_client.aio.aclose()
