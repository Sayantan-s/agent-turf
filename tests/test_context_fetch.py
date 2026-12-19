"""Tests for the server-side context fetch endpoint."""

from __future__ import annotations

import json

import httpx
from fastapi.testclient import TestClient

from app.config import Settings
from app.main import create_app
from app.services.context_fetch import MAX_RESPONSE_BYTES


def _post(handler, payload: dict) -> httpx.Response:
    app = create_app(Settings(_env_file=None, gemini_api_key=None))
    with TestClient(app) as client:
        app.state.http_client = httpx.AsyncClient(transport=httpx.MockTransport(handler))
        return client.post("/api/v1/context/fetch", json=payload)


def test_fetch_returns_json_with_status_and_size() -> None:
    seen: dict = {}

    def handler(request: httpx.Request) -> httpx.Response:
        seen["method"] = request.method
        seen["auth"] = request.headers.get("authorization")
        seen["body"] = json.loads(request.content)
        return httpx.Response(200, json={"data": {"score": 702}})

    response = _post(
        handler,
        {
            "method": "POST",
            "url": "https://api.example.test/report",
            "headers": {"Authorization": "Bearer t"},
            "body": {"user": "1"},
        },
    )

    assert response.status_code == 200
    body = response.json()
    assert body["status_code"] == 200
    assert body["data"] == {"data": {"score": 702}}
    assert body["size_bytes"] > 0
    assert seen == {"method": "POST", "auth": "Bearer t", "body": {"user": "1"}}


def test_fetch_rejects_non_http_scheme() -> None:
    response = _post(lambda r: httpx.Response(200), {"url": "file:///etc/passwd"})
    assert response.status_code == 422


def test_fetch_rejects_non_json_response() -> None:
    response = _post(lambda r: httpx.Response(200, text="<html>"), {"url": "https://x.test"})
    assert response.status_code == 422
    assert "JSON" in response.json()["detail"]


def test_fetch_maps_upstream_errors_to_502() -> None:
    response = _post(lambda r: httpx.Response(401, text="nope"), {"url": "https://x.test"})
    assert response.status_code == 502
    assert "401" in response.json()["detail"]


def test_fetch_maps_timeouts_to_504() -> None:
    def handler(request: httpx.Request) -> httpx.Response:
        raise httpx.ReadTimeout("slow", request=request)

    response = _post(handler, {"url": "https://x.test"})
    assert response.status_code == 504


def test_fetch_caps_response_size() -> None:
    big = b"[" + b"1," * (MAX_RESPONSE_BYTES // 2) + b"1]"
    response = _post(lambda r: httpx.Response(200, content=big), {"url": "https://x.test"})
    assert response.status_code == 413
