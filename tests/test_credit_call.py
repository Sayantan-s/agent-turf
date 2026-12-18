"""Tests for the Ayushi Credit Expert voice call endpoints and prompt builder."""

from __future__ import annotations

from datetime import UTC, datetime, timedelta
from types import SimpleNamespace
from unittest.mock import AsyncMock

from fastapi.testclient import TestClient
from pydantic import BaseModel

from app.config import Settings
from app.main import create_app


class _FakeInteraction(BaseModel):
    id: str
    status: str = "in_progress"
    model: str = "gemini-live-1"


class _FakeAuthToken(BaseModel):
    auth_token: str
    expires_at: datetime


def test_sample_credit_context_endpoint() -> None:
    app = create_app(Settings(_env_file=None, gemini_api_key=None))
    with TestClient(app) as client:
        response = client.get("/api/v1/credit-call/sample-context")

    assert response.status_code == 200
    body = response.json()
    assert body["credit_context"]["data"]["credit_report_v3"]["score"] == "702"
    assert body["credit_context"]["data"]["credit_report_v3"]["creditBureau"] == "Crif"


def test_create_credit_call_session_returns_503_without_api_key() -> None:
    app = create_app(Settings(_env_file=None, gemini_api_key=None))
    with TestClient(app) as client:
        response = client.post(
            "/api/v1/credit-call/sessions",
            json={"user_name": "राहुल"},
        )

    assert response.status_code == 503
    assert "GEMINI_API_KEY" in response.json()["detail"]


def test_create_credit_call_session_renders_prompt_and_mints_token() -> None:
    app = create_app(Settings(_env_file=None, gemini_api_key="test-key"))
    expires_at = datetime.now(UTC) + timedelta(minutes=30)

    fake_live = _FakeInteraction(id="int_credit_001", model="gemini-live-1")
    fake_token = _FakeAuthToken(auth_token="auth_tokens/credit_tok", expires_at=expires_at)

    mock_auth_tokens = SimpleNamespace(create=AsyncMock(return_value=fake_token))
    mock_interactions = SimpleNamespace(
        create=AsyncMock(return_value=fake_live),
        auth_tokens=mock_auth_tokens,
    )
    mock_client = SimpleNamespace(
        aio=SimpleNamespace(interactions=mock_interactions, aclose=AsyncMock())
    )

    with TestClient(app) as client:
        app.state.gemini_service._client = mock_client
        response = client.post(
            "/api/v1/credit-call/sessions",
            json={
                "user_name": "राहुल",
                "model": "gemini-live-1",
                "voice": "Fola",
                "language": "hi-IN",
            },
        )

    assert response.status_code == 201
    body = response.json()
    assert body["interaction_id"] == "int_credit_001"
    assert body["auth_token"] == "auth_tokens/credit_tok"
    assert body["user_name"] == "राहुल"
    assert "राहुल जी" in body["first_message"]
    assert body["report_summary"]["score"] == "702"
    assert body["report_summary"]["bureau"] == "Crif"
    assert body["report_summary"]["active_accounts_count"] == 1
    assert body["report_summary"]["closed_accounts_count"] == 9
    assert len(body["report_summary"]["top_issues"]) == 2

    create_kwargs = mock_interactions.create.await_args.kwargs
    assert create_kwargs["model"] == "gemini-live-1"
    assert create_kwargs["store"] is False
    assert create_kwargs["api_version"] == "v1beta"
    assert create_kwargs["generation_config"] == {
        "speech_config": [{"voice": "Fola", "language": "hi-IN"}],
        "thinking_level": "low",
    }
    assert "<credit_context>" in create_kwargs["system_instruction"]
    assert "राहुल" in create_kwargs["system_instruction"]
    assert '"creditBureau": "Crif"' in create_kwargs["system_instruction"]
