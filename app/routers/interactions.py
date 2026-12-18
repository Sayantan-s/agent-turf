"""REST and WebSocket endpoints for Gemini Interactions and Live Interactions."""

from __future__ import annotations

import asyncio
import base64
import logging
from typing import Any

from fastapi import APIRouter, HTTPException, Query, WebSocket, WebSocketDisconnect, status
from google.genai.interactions import APIWebSocketError, InteractionWebSocketConnection
from pydantic import ValidationError

from app.dependencies import GeminiServiceDep
from app.schemas.interactions import (
    AuthTokenResponse,
    CreateAuthTokenRequest,
    CreateInteractionRequest,
    CreateLiveSessionRequest,
    InteractionResponse,
    LiveAudioActivityEndClientMessage,
    LiveAudioActivityStartClientMessage,
    LiveAudioInputClientMessage,
    LiveAudioStreamClientMessage,
    LiveAudioStreamStopClientMessage,
    LiveCancelClientMessage,
    LiveClientMessage,
    LiveClientMessageAdapter,
    LiveCompleteClientMessage,
    LiveConfigUpdateClientMessage,
    LiveFunctionResultClientMessage,
    LiveRawClientMessage,
    LiveSessionResponse,
    LiveTextClientMessage,
    LiveVideoStreamClientMessage,
)
from app.services.gemini import GeminiConfigurationError, serialize_sdk_object

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/v1", tags=["interactions"])


@router.post(
    "/interactions",
    response_model=InteractionResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Create a Gemini Interaction",
)
async def create_interaction(
    payload: CreateInteractionRequest,
    gemini_service: GeminiServiceDep,
) -> InteractionResponse:
    """Create a standard or multi-turn Gemini Interaction."""
    try:
        return await gemini_service.create_interaction(payload)
    except GeminiConfigurationError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=str(exc),
        ) from exc


@router.get(
    "/interactions/{interaction_id}",
    response_model=InteractionResponse,
    summary="Get a Gemini Interaction",
)
async def get_interaction(
    interaction_id: str,
    gemini_service: GeminiServiceDep,
) -> InteractionResponse:
    """Fetch an existing interaction by ID."""
    try:
        return await gemini_service.get_interaction(interaction_id)
    except GeminiConfigurationError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=str(exc),
        ) from exc


@router.post(
    "/interactions/{interaction_id}/cancel",
    response_model=InteractionResponse,
    summary="Cancel a Gemini Interaction",
)
async def cancel_interaction(
    interaction_id: str,
    gemini_service: GeminiServiceDep,
) -> InteractionResponse:
    """Cancel an in-progress Gemini Interaction."""
    try:
        return await gemini_service.cancel_interaction(interaction_id)
    except GeminiConfigurationError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=str(exc),
        ) from exc


@router.delete(
    "/interactions/{interaction_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Delete a Gemini Interaction",
)
async def delete_interaction(
    interaction_id: str,
    gemini_service: GeminiServiceDep,
) -> None:
    """Delete a stored Gemini Interaction."""
    try:
        await gemini_service.delete_interaction(interaction_id)
    except GeminiConfigurationError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=str(exc),
        ) from exc


@router.post(
    "/live/sessions",
    response_model=LiveSessionResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Initialize a Live Interaction session",
)
async def create_live_session(
    payload: CreateLiveSessionRequest,
    gemini_service: GeminiServiceDep,
) -> LiveSessionResponse:
    """Create a Live Interaction session and optionally mint an ephemeral auth token."""
    try:
        return await gemini_service.create_live_session(payload)
    except GeminiConfigurationError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=str(exc),
        ) from exc


@router.post(
    "/live/sessions/{interaction_id}/auth-tokens",
    response_model=AuthTokenResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Mint an ephemeral Live Interaction auth token",
)
async def create_live_auth_token(
    interaction_id: str,
    gemini_service: GeminiServiceDep,
    payload: CreateAuthTokenRequest | None = None,
) -> AuthTokenResponse:
    """Create a short-lived auth token scoped to an existing live interaction."""
    try:
        ttl = payload.ttl_seconds if payload is not None else None
        return await gemini_service.create_auth_token(interaction_id, ttl_seconds=ttl)
    except GeminiConfigurationError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=str(exc),
        ) from exc


@router.delete(
    "/live/sessions/{interaction_id}/auth-tokens/{auth_token:path}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Revoke a Live Interaction auth token",
)
async def revoke_live_auth_token(
    interaction_id: str,
    auth_token: str,
    gemini_service: GeminiServiceDep,
) -> None:
    """Revoke an interaction-scoped ephemeral auth token."""
    try:
        await gemini_service.revoke_auth_token(interaction_id, auth_token)
    except GeminiConfigurationError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=str(exc),
        ) from exc


async def _dispatch_client_message(
    connection: InteractionWebSocketConnection[Any, Any],
    msg: LiveClientMessage,
) -> None:
    """Translate a validated client message into a Gemini Live Interactions event."""
    match msg:
        case LiveTextClientMessage(text=text):
            await connection.send(text)
        case LiveAudioInputClientMessage(data=data, mime_type=mime_type):
            await connection.send(
                {
                    "event_type": "input",
                    "content": [{"type": "audio", "mime_type": mime_type, "data": data}],
                }
            )
        case LiveAudioStreamClientMessage(data=data):
            await connection.send({"event_type": "input.audio.append", "data": data})
        case LiveAudioStreamStopClientMessage():
            await connection.send({"event_type": "input.audio.stop"})
        case LiveAudioActivityStartClientMessage():
            await connection.send({"event_type": "input.audio.activity_start"})
        case LiveAudioActivityEndClientMessage():
            await connection.send({"event_type": "input.audio.activity_end"})
        case LiveVideoStreamClientMessage(data=data, mime_type=mime_type, stream_id=stream_id):
            event: dict[str, Any] = {
                "event_type": "input.video.append",
                "data": data,
                "mime_type": mime_type,
            }
            if stream_id is not None:
                event["stream_id"] = stream_id
            await connection.send(event)
        case LiveFunctionResultClientMessage(
            call_id=call_id,
            name=name,
            result=result,
            is_error=is_error,
        ):
            fn_event: dict[str, Any] = {
                "event_type": "function_result",
                "call_id": call_id,
                "result": result,
                "is_error": is_error,
            }
            if name is not None:
                fn_event["name"] = name
            await connection.send(fn_event)
        case LiveConfigUpdateClientMessage(tools=tools, system_instruction=system_instruction):
            update_event: dict[str, Any] = {"event_type": "interaction.update"}
            if tools is not None:
                update_event["tools"] = tools
            if system_instruction is not None:
                update_event["system_instruction"] = system_instruction
            await connection.send(update_event)
        case LiveCompleteClientMessage():
            await connection.complete()
        case LiveCancelClientMessage():
            await connection.cancel()
        case LiveRawClientMessage(payload=raw_payload):
            await connection.send(raw_payload)


async def _relay_client_to_gemini(
    websocket: WebSocket,
    connection: InteractionWebSocketConnection[Any, Any],
) -> None:
    """Read binary audio or JSON control messages from the client and forward to Gemini."""
    while True:
        frame = await websocket.receive()
        frame_type = frame.get("type")
        if frame_type == "websocket.disconnect":
            return

        raw_bytes = frame.get("bytes")
        if raw_bytes is not None:
            encoded = base64.b64encode(raw_bytes).decode("ascii")
            await connection.send({"event_type": "input.audio.append", "data": encoded})
            continue

        raw_text = frame.get("text")
        if raw_text is None:
            continue

        try:
            message = LiveClientMessageAdapter.validate_json(raw_text)
        except ValidationError as exc:
            await websocket.send_json(
                {
                    "event_type": "client.validation_error",
                    "errors": exc.errors(include_url=False),
                }
            )
            continue

        await _dispatch_client_message(connection, message)


async def _relay_gemini_to_client(
    websocket: WebSocket,
    connection: InteractionWebSocketConnection[Any, Any],
) -> None:
    """Stream Gemini Live Interactions server events down to the WebSocket client."""
    async for event in connection.receive():
        await websocket.send_json(serialize_sdk_object(event))


@router.websocket("/live/ws/{interaction_id}")
async def live_interaction_websocket(
    websocket: WebSocket,
    interaction_id: str,
    gemini_service: GeminiServiceDep,
    auth_token: str | None = Query(default=None),
) -> None:
    """Bidirectional WebSocket bridge for an active Gemini Live Interaction."""
    await websocket.accept()

    try:
        async with gemini_service.open_live_connection(
            interaction_id,
            auth_token=auth_token,
        ) as connection:
            client_task = asyncio.create_task(
                _relay_client_to_gemini(websocket, connection),
                name=f"live-client-rx-{interaction_id}",
            )
            gemini_task = asyncio.create_task(
                _relay_gemini_to_client(websocket, connection),
                name=f"live-gemini-rx-{interaction_id}",
            )

            done, pending = await asyncio.wait(
                {client_task, gemini_task},
                return_when=asyncio.FIRST_COMPLETED,
            )

            for task in pending:
                task.cancel()
            await asyncio.gather(*pending, return_exceptions=True)

            for task in done:
                exc = task.exception()
                if exc is not None and not isinstance(exc, WebSocketDisconnect):
                    raise exc
    except WebSocketDisconnect:
        logger.debug("WebSocket client disconnected for interaction %s", interaction_id)
    except GeminiConfigurationError as exc:
        await websocket.send_json({"event_type": "error", "message": str(exc)})
        await websocket.close(code=1008, reason="Gemini API key not configured")
    except APIWebSocketError as exc:
        logger.warning("Gemini Live WebSocket error for %s: %s", interaction_id, exc)
        await websocket.send_json(
            {
                "event_type": "error",
                "message": str(exc),
                "close_code": exc.close_code,
                "http_status": exc.http_status,
            }
        )
        await websocket.close(code=1011, reason="Upstream Gemini WebSocket error")
