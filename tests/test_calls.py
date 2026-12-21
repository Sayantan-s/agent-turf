"""Tests for the templates and calls endpoints."""

from __future__ import annotations

from datetime import UTC, datetime, timedelta
from types import SimpleNamespace
from typing import Any
from unittest.mock import AsyncMock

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


def _mock_gemini(app) -> SimpleNamespace:
    expires_at = datetime.now(UTC) + timedelta(minutes=30)
    interactions = SimpleNamespace(
        create=AsyncMock(return_value=_FakeInteraction(id="int_001")),
        auth_tokens=SimpleNamespace(
            create=AsyncMock(
                return_value=_FakeAuthToken(auth_token="auth_tokens/tok", expires_at=expires_at)
            )
        ),
    )
    app.state.gemini_service._client = SimpleNamespace(
        aio=SimpleNamespace(interactions=interactions, aclose=AsyncMock())
    )
    return interactions


def _app(api_key: str | None = "test-key"):
    return create_app(Settings(_env_file=None, gemini_api_key=api_key))


def _credit_definition(client: TestClient) -> dict[str, Any]:
    return client.get("/api/v1/templates/credit-advisor").json()["definition"]


def test_list_templates_returns_templates_in_order_with_builtins() -> None:
    with TestClient(_app(None)) as client:
        body = client.get("/api/v1/templates").json()

    assert [template["id"] for template in body["templates"]] == [
        "credit-advisor",
        "collections-emi",
        "interview-coach",
        "it-hr-helpdesk",
    ]
    assert body["templates"][0]["source"] == "builtin"
    assert body["templates"][0]["name"] == "Ayushi"
    assert [template["title"] for template in body["templates"]] == [
        "Credit Advisor",
        "Collections & EMI",
        "Interview Coach",
        "IT & HR Helpdesk",
    ]
    assert set(body["builtins"]) == {"agent_name", "agent_gender", "caller_name", "context"}


def test_get_template_detail_and_404() -> None:
    with TestClient(_app(None)) as client:
        detail = client.get("/api/v1/templates/credit-advisor")
        missing = client.get("/api/v1/templates/nope")

    assert detail.status_code == 200
    body = detail.json()
    assert body["id"] == "credit-advisor"
    assert body["title"] == "Credit Advisor"
    assert "रहा" in body["greetings"]["male"]
    assert "रही" in body["greetings"]["female"]
    assert "end_call" not in body["definition"]["system_prompt"]
    assert missing.status_code == 404
    assert missing.json()["detail"] == "Unknown template"


def test_create_call_renders_credit_advisor_and_mints_token() -> None:
    app = _app()
    with TestClient(app) as client:
        interactions = _mock_gemini(app)
        definition = _credit_definition(client)
        response = client.post(
            "/api/v1/calls", json={"definition": definition, "caller_name": "राहुल"}
        )

    assert response.status_code == 201
    body = response.json()
    assert body["interaction_id"] == "int_001"
    assert body["auth_token"] == "auth_tokens/tok"
    assert body["caller_name"] == "राहुल"
    assert body["agent_name"] == "Ayushi"
    assert "राहुल जी" in body["first_message"]
    highlights = body["highlights"]
    assert highlights[0] == {
        "label": "Score",
        "path": "data.credit_report_v3.score",
        "value": "702",
    }
    assert len(highlights[3]["value"]) == 1
    assert len(highlights[4]["value"]) == 9

    kwargs = interactions.create.await_args.kwargs
    assert kwargs["store"] is False
    assert kwargs["generation_config"] == {
        "speech_config": [{"voice": "Fola", "language": "hi-IN"}],
        "thinking_level": "minimal",
    }
    assert [tool["name"] for tool in kwargs["tools"]] == ["end_call"]
    assert kwargs["system_instruction"].endswith(END_CALL_INSTRUCTIONS)
    assert '"creditBureau": "Crif"' in kwargs["system_instruction"]


def test_create_call_uses_explicit_context_over_sample() -> None:
    app = _app()
    with TestClient(app) as client:
        _mock_gemini(app)
        definition = {
            **_credit_definition(client),
            "greeting": "Hi {{caller_name}}, score {{data.score}}",
            "highlights": [{"label": "Score", "path": "data.score"}],
        }
        response = client.post(
            "/api/v1/calls",
            json={
                "definition": definition,
                "caller_name": "Asha",
                "context": {"data": {"score": 811}},
            },
        )

    assert response.status_code == 201
    assert response.json()["first_message"] == "Hi Asha, score 811"
    assert response.json()["highlights"][0]["value"] == 811


def test_create_call_returns_422_with_unresolved() -> None:
    app = _app()
    with TestClient(app) as client:
        interactions = _mock_gemini(app)
        definition = {**_credit_definition(client), "system_prompt": "Hi {{data.missing}}"}
        response = client.post("/api/v1/calls", json={"definition": definition, "caller_name": "R"})

    assert response.status_code == 422
    assert response.json()["detail"]["unresolved"] == ["data.missing"]
    interactions.create.assert_not_awaited()


def test_create_call_returns_503_without_api_key() -> None:
    with TestClient(_app(None)) as client:
        definition = _credit_definition(client)
        response = client.post("/api/v1/calls", json={"definition": definition, "caller_name": "R"})

    assert response.status_code == 503
    assert "GEMINI_API_KEY" in response.json()["detail"]


def test_create_call_rejects_blank_system_prompt() -> None:
    app = _app()
    with TestClient(app) as client:
        interactions = _mock_gemini(app)
        definition = {**_credit_definition(client), "system_prompt": "   "}
        response = client.post("/api/v1/calls", json={"definition": definition, "caller_name": "R"})

    assert response.status_code == 422
    interactions.create.assert_not_awaited()


def test_create_call_without_auto_end_call_sends_no_tools() -> None:
    app = _app()
    with TestClient(app) as client:
        interactions = _mock_gemini(app)
        definition = {**_credit_definition(client), "auto_end_call": False}
        response = client.post("/api/v1/calls", json={"definition": definition, "caller_name": "R"})

    assert response.status_code == 201
    kwargs = interactions.create.await_args.kwargs
    assert "tools" not in kwargs
    assert "end_call" not in kwargs["system_instruction"]


def test_credit_call_routes_are_gone() -> None:
    with TestClient(_app(None)) as client:
        assert client.get("/api/v1/credit-call/defaults").status_code == 404
