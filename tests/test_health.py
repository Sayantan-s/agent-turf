"""Tests for health and configuration endpoints."""

from pathlib import Path

from fastapi.testclient import TestClient

from app.config import Settings
from app.main import create_app


def test_health_without_api_key() -> None:
    app = create_app(Settings(_env_file=None, gemini_api_key=None, serve_frontend=False))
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
    app = create_app(Settings(_env_file=None, gemini_api_key="test-key", serve_frontend=False))
    with TestClient(app) as client:
        response = client.get("/health")

    assert response.status_code == 200
    assert response.json()["gemini_configured"] is True


def test_spa_static_serving_does_not_shadow_api_or_health(tmp_path: Path) -> None:
    (tmp_path / "index.html").write_text("<html><body>SPA</body></html>", encoding="utf-8")
    (tmp_path / "robots.txt").write_text("User-agent: *\nAllow: /\n", encoding="utf-8")

    app = create_app(
        Settings(
            _env_file=None,
            gemini_api_key="test-key",
            serve_frontend=True,
            frontend_dist_dir=str(tmp_path),
        )
    )
    with TestClient(app) as client:
        root_resp = client.get("/")
        assert root_resp.status_code == 200
        assert "SPA" in root_resp.text

        robots_resp = client.get("/robots.txt")
        assert robots_resp.status_code == 200
        assert "User-agent:" in robots_resp.text

        health_resp = client.get("/health")
        assert health_resp.status_code == 200
        assert health_resp.json()["status"] == "ok"

        missing_api = client.get("/api/v1/nonexistent")
        assert missing_api.status_code == 404
