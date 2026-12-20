"""Tests for Gemini Interactions and Live Interactions REST and WebSocket endpoints."""

from __future__ import annotations

import asyncio
import base64
import json
from datetime import UTC, datetime, timedelta
from types import SimpleNamespace
from unittest.mock import AsyncMock

import pytest
from fastapi.testclient import TestClient
from pydantic import BaseModel

from app.config import Settings
from app.main import create_app


class _FakeInteraction(BaseModel):
    id: str
    status: str = "completed"
    model: str = "gemini-2.5-flash"
    outputs: list[dict[str, str]] | None = None


class _FakeAuthToken(BaseModel):
    auth_token: str
    expires_at: datetime


def test_create_interaction_returns_503_when_unconfigured() -> None:
    app = create_app(Settings(_env_file=None, gemini_api_key=None))
    with TestClient(app) as client:
        response = client.post("/api/v1/interactions", json={"input": "Hello"})

    assert response.status_code == 503
    assert "GEMINI_API_KEY" in response.json()["detail"]


def test_interactions_crud_endpoints() -> None:
    app = create_app(Settings(_env_file=None, gemini_api_key="test-key"))
    fake_created = _FakeInteraction(
        id="int_123",
        status="completed",
        model="gemini-2.5-flash",
        outputs=[{"type": "text", "text": "Hi there!"}],
    )
    fake_fetched = _FakeInteraction(id="int_123", status="completed")
    fake_cancelled = _FakeInteraction(id="int_123", status="cancelled")

    mock_interactions = SimpleNamespace(
        create=AsyncMock(return_value=fake_created),
        get=AsyncMock(return_value=fake_fetched),
        cancel=AsyncMock(return_value=fake_cancelled),
        delete=AsyncMock(return_value=None),
    )
    mock_client = SimpleNamespace(
        aio=SimpleNamespace(interactions=mock_interactions, aclose=AsyncMock())
    )

    with TestClient(app) as client:
        app.state.gemini_service._client = mock_client

        create_resp = client.post(
            "/api/v1/interactions",
            json={
                "input": "Hello",
                "system_instruction": "Be concise.",
                "temperature": 0.4,
            },
        )
        assert create_resp.status_code == 201
        assert create_resp.json()["id"] == "int_123"
        assert create_resp.json()["outputs"] == [{"type": "text", "text": "Hi there!"}]
        mock_interactions.create.assert_awaited_once_with(
            model="gemini-2.5-flash",
            input="Hello",
            store=True,
            background=False,
            system_instruction="Be concise.",
            generation_config={"temperature": 0.4},
        )

        get_resp = client.get("/api/v1/interactions/int_123")
        assert get_resp.status_code == 200
        assert get_resp.json()["id"] == "int_123"

        cancel_resp = client.post("/api/v1/interactions/int_123/cancel")
        assert cancel_resp.status_code == 200
        assert cancel_resp.json()["status"] == "cancelled"

        delete_resp = client.delete("/api/v1/interactions/int_123")
        assert delete_resp.status_code == 204


def test_create_live_session_and_auth_tokens() -> None:
    app = create_app(Settings(_env_file=None, gemini_api_key="test-key"))
    expires_at = datetime.now(UTC) + timedelta(minutes=30)

    fake_live = _FakeInteraction(id="int_live_001", status="in_progress", model="gemini-live-1")
    fake_token = _FakeAuthToken(auth_token="auth_tokens/tok_abc", expires_at=expires_at)

    mock_auth_tokens = SimpleNamespace(
        create=AsyncMock(return_value=fake_token),
        delete=AsyncMock(return_value=None),
    )
    mock_interactions = SimpleNamespace(
        create=AsyncMock(return_value=fake_live),
        auth_tokens=mock_auth_tokens,
    )
    mock_client = SimpleNamespace(
        aio=SimpleNamespace(interactions=mock_interactions, aclose=AsyncMock())
    )

    with TestClient(app) as client:
        app.state.gemini_service._client = mock_client

        resp = client.post(
            "/api/v1/live/sessions",
            json={
                "model": "gemini-live-duplex-1",
                "system_instruction": "You are a helpful voice assistant.",
                "voice": "Fola",
                "language": "en-US",
                "audio_config": {"vad_mode": "auto", "idle_timeout_seconds": 30},
                "proactivity_config": {"proactive_audio": True},
                "thinking_level": "low",
            },
        )
        assert resp.status_code == 201
        body = resp.json()
        assert body["interaction_id"] == "int_live_001"
        assert body["websocket_path"] == "/api/v1/live/ws/int_live_001"
        assert body["auth_token"] == "auth_tokens/tok_abc"

        mock_interactions.create.assert_awaited_once_with(
            model="gemini-live-duplex-1",
            store=False,
            api_version="v1beta",
            system_instruction="You are a helpful voice assistant.",
            generation_config={
                "speech_config": [{"voice": "Fola", "language": "en-US"}],
                "audio_config": {
                    "vad_mode": "auto",
                    "standby_config": {"idle_timeout_seconds": 30},
                },
                "proactivity_config": {"proactive_audio": True},
                "thinking_level": "low",
            },
        )

        token_resp = client.post(
            "/api/v1/live/sessions/int_live_001/auth-tokens",
            json={"ttl_seconds": 600},
        )
        assert token_resp.status_code == 201
        assert token_resp.json()["auth_token"] == "auth_tokens/tok_abc"

        revoke_resp = client.delete(
            "/api/v1/live/sessions/int_live_001/auth-tokens/auth_tokens/tok_abc"
        )
        assert revoke_resp.status_code == 204
        mock_auth_tokens.delete.assert_awaited_once_with(
            "int_live_001",
            "auth_tokens/tok_abc",
            api_version="v1beta",
        )


class _InMemoryWebSocket:
    """In-memory async WebSocket stand-in for testing InteractionWebSocketConnection."""

    def __init__(self) -> None:
        self.client_to_server: asyncio.Queue[str | bytes] = asyncio.Queue()
        self.server_to_client: asyncio.Queue[str | bytes] = asyncio.Queue()
        self.closed = False

    async def send(self, data: str | bytes) -> None:
        await self.client_to_server.put(data)

    async def recv(self) -> str | bytes:
        return await self.server_to_client.get()

    async def close(self) -> None:
        self.closed = True


def test_live_websocket_bridge_end_to_end(monkeypatch: pytest.MonkeyPatch) -> None:
    import google.genai._interactions_websocket as ws_module

    received_by_gemini: list[dict[str, object]] = []
    connect_calls: list[dict[str, object]] = []
    fake_ws = _InMemoryWebSocket()

    async def drive_mock_gemini() -> None:
        # 1. Receive interaction.connect
        connect_msg = json.loads(await fake_ws.client_to_server.get())
        received_by_gemini.append(connect_msg)
        await fake_ws.server_to_client.put(
            json.dumps(
                {
                    "event_type": "interaction.connected",
                    "interaction_id": connect_msg["id"],
                }
            )
        )

        # 2. Receive text input and binary audio chunk
        received_by_gemini.append(json.loads(await fake_ws.client_to_server.get()))
        received_by_gemini.append(json.loads(await fake_ws.client_to_server.get()))

        # 3. Stream model response events back to FastAPI
        for server_event in (
            {"event_type": "step.start", "index": 0, "step": {"type": "model_output"}},
            {"event_type": "step.delta", "index": 0, "delta": {"type": "text", "text": "Hello!"}},
            {"event_type": "step.stop", "index": 0},
            {
                "event_type": "function_call",
                "call_id": "call_1",
                "name": "end_call",
                "arguments": {"reason": "caller_done"},
            },
        ):
            await fake_ws.server_to_client.put(json.dumps(server_event))

        # 4. Receive the tool result
        received_by_gemini.append(json.loads(await fake_ws.client_to_server.get()))

        # 5. Receive interaction.complete and emit terminal event
        received_by_gemini.append(json.loads(await fake_ws.client_to_server.get()))
        await fake_ws.server_to_client.put(
            json.dumps({"event_type": "interaction.completed", "status": {"code": 0}})
        )

    class _FakeWsConnect:
        def __init__(self, url: str, **kwargs: object) -> None:
            connect_calls.append({"url": url, "kwargs": kwargs})
            self._driver_task: asyncio.Task[None] | None = None

        async def __aenter__(self) -> _InMemoryWebSocket:
            self._driver_task = asyncio.create_task(drive_mock_gemini())
            return fake_ws

        async def __aexit__(self, *args: object) -> bool:
            if self._driver_task is not None:
                await self._driver_task
            return False

    monkeypatch.setattr(ws_module, "ws_connect", _FakeWsConnect)

    app = create_app(
        Settings(
            _env_file=None,
            gemini_api_key="master-key",
            gemini_base_url="https://generativelanguage.googleapis.com",
            gemini_api_version="v1beta",
        )
    )

    events: list[dict[str, object]] = []
    with (
        TestClient(app) as client,
        client.websocket_connect(
            "/api/v1/live/ws/int_live_ws?auth_token=auth_tokens/scoped_123"
        ) as ws,
    ):
        events.append(ws.receive_json())  # interaction.connected

        # Invalid message should yield a structured validation error without dropping WS
        ws.send_text('{"type": "unknown_type"}')
        events.append(ws.receive_json())

        ws.send_json({"type": "text", "text": "Hi Gemini"})
        ws.send_bytes(b"\x01\x02\x03\x04")

        events.append(ws.receive_json())  # step.start
        events.append(ws.receive_json())  # step.delta
        events.append(ws.receive_json())  # step.stop
        events.append(ws.receive_json())  # function_call

        ws.send_json(
            {
                "type": "function_result",
                "call_id": "call_1",
                "name": "end_call",
                "result": {"status": "ready"},
            }
        )

        ws.send_json({"type": "complete"})
        events.append(ws.receive_json())  # interaction.completed

    assert len(connect_calls) == 1
    assert (
        connect_calls[0]["url"]
        == "wss://generativelanguage.googleapis.com/v1beta/interactions/live"
    )
    headers = connect_calls[0]["kwargs"]["additional_headers"]  # type: ignore[index]
    assert headers["x-goog-api-key"] == "auth_tokens/scoped_123"  # type: ignore[index]
    assert received_by_gemini == [
        {"event_type": "interaction.connect", "id": "int_live_ws"},
        {"event_type": "input", "content": [{"type": "text", "text": "Hi Gemini"}]},
        {
            "event_type": "input.audio.append",
            "data": base64.b64encode(b"\x01\x02\x03\x04").decode("ascii"),
        },
        {
            "event_type": "function_result",
            "call_id": "call_1",
            "name": "end_call",
            "result": {"status": "ready"},
            "is_error": False,
        },
        {"event_type": "interaction.complete"},
    ]
    assert [e["event_type"] for e in events] == [
        "interaction.connected",
        "client.validation_error",
        "step.start",
        "step.delta",
        "step.stop",
        "function_call",
        "interaction.completed",
    ]
    assert events[5]["call_id"] == "call_1"
    assert events[5]["name"] == "end_call"
