"""Tests for health and configuration endpoints."""

from fastapi.testclient import TestClient

from app.config import Settings
from app.main import create_app


def test_health_without_api_key() -> None:
    app = create_app(Settings(_env_file=None, gemini_api_key=None))
    with TestClient(app) as client:
        response = client.get("/health")

    assert response.status_code == 200
    assert response.json() == {
        "status": "ok",
        "app_name": "pfm-v-agent",
        "environment": "development",
        "gemini_configured": False,
        "gemini_api_version": "v1beta",
    }


def test_health_with_api_key() -> None:
    app = create_app(Settings(_env_file=None, gemini_api_key="test-key"))
    with TestClient(app) as client:
        response = client.get("/health")

    assert response.status_code == 200
    assert response.json()["gemini_configured"] is True
