"""Tests for the Ayushi Credit Expert voice call endpoints and prompt builder."""

from __future__ import annotations

from datetime import UTC, datetime, timedelta
from types import SimpleNamespace
from unittest.mock import AsyncMock

import pytest
from fastapi.testclient import TestClient
from pydantic import BaseModel

from app.config import Settings
from app.main import create_app
from app.prompts.call_ending import END_CALL_INSTRUCTIONS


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
    assert [tool["name"] for tool in create_kwargs["tools"]] == ["end_call"]
    assert "<credit_context>" in create_kwargs["system_instruction"]
    assert "राहुल" in create_kwargs["system_instruction"]
    assert '"creditBureau": "Crif"' in create_kwargs["system_instruction"]


def _mock_gemini(app) -> SimpleNamespace:
    expires_at = datetime.now(UTC) + timedelta(minutes=30)
    interactions = SimpleNamespace(
        create=AsyncMock(return_value=_FakeInteraction(id="int_002")),
        auth_tokens=SimpleNamespace(
            create=AsyncMock(
                return_value=_FakeAuthToken(auth_token="auth_tokens/x", expires_at=expires_at)
            )
        ),
    )
    app.state.gemini_service._client = SimpleNamespace(
        aio=SimpleNamespace(interactions=interactions, aclose=AsyncMock())
    )
    return interactions


def test_prompt_defaults_endpoint() -> None:
    app = create_app(Settings(_env_file=None, gemini_api_key=None))
    with TestClient(app) as client:
        body = client.get("/api/v1/credit-call/defaults").json()

    assert body["agent_name"] == "Ayushi"
    assert "{{agent_name}}" in body["system_prompt"]
    assert "end_call" not in body["system_prompt"]
    assert "रहा" in body["opening_lines"]["male"]
    assert "रही" in body["opening_lines"]["female"]
    assert set(body["builtins"]) == {"user_name", "agent_name", "agent_gender", "credit_context"}


def test_session_uses_custom_agent_identity_and_templates() -> None:
    app = create_app(Settings(_env_file=None, gemini_api_key="test-key"))
    with TestClient(app) as client:
        interactions = _mock_gemini(app)
        response = client.post(
            "/api/v1/credit-call/sessions",
            json={
                "user_name": "राहुल",
                "agent_name": "  Parth ",
                "agent_gender": "male",
                "first_message_template": (
                    "नमस्ते {{user_name}} जी, स्कोर {{data.credit_report_v3.score}}"
                ),
            },
        )

    assert response.status_code == 201
    body = response.json()
    assert body["agent_name"] == "Parth"
    assert body["agent_gender"] == "male"
    assert body["first_message"] == "नमस्ते राहुल जी, स्कोर 702"
    instruction = interactions.create.await_args.kwargs["system_instruction"]
    assert '"Parth"' in instruction
    assert "Ayushi" not in instruction


def test_session_returns_422_for_unresolved_variables() -> None:
    app = create_app(Settings(_env_file=None, gemini_api_key="test-key"))
    with TestClient(app) as client:
        interactions = _mock_gemini(app)
        response = client.post(
            "/api/v1/credit-call/sessions",
            json={"user_name": "राहुल", "system_prompt_template": "Hi {{nope.missing}}"},
        )

    assert response.status_code == 422
    assert response.json()["detail"]["unresolved"] == ["nope.missing"]
    interactions.create.assert_not_awaited()


@pytest.mark.parametrize("template", [None, "You are a hotel receptionist."])
def test_auto_end_call_works_with_any_system_prompt(template: str | None) -> None:
    app = create_app(Settings(_env_file=None, gemini_api_key="test-key"))
    with TestClient(app) as client:
        interactions = _mock_gemini(app)
        response = client.post(
            "/api/v1/credit-call/sessions",
            json={"user_name": "राहुल", "system_prompt_template": template},
        )

    assert response.status_code == 201
    create_kwargs = interactions.create.await_args.kwargs
    assert [tool["name"] for tool in create_kwargs["tools"]] == ["end_call"]
    assert create_kwargs["system_instruction"].endswith(END_CALL_INSTRUCTIONS)
    if template:
        assert create_kwargs["system_instruction"].startswith(template)


def test_auto_end_call_can_be_switched_off() -> None:
    app = create_app(Settings(_env_file=None, gemini_api_key="test-key"))
    with TestClient(app) as client:
        interactions = _mock_gemini(app)
        response = client.post(
            "/api/v1/credit-call/sessions",
            json={"user_name": "राहुल", "auto_end_call": False},
        )

    assert response.status_code == 201
    create_kwargs = interactions.create.await_args.kwargs
    assert "tools" not in create_kwargs
    assert "end_call" not in create_kwargs["system_instruction"]
