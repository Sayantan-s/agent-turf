"""Gemini failures must surface quickly instead of leaving requests pending.

These run the real SDK against a local server, because the original bug was in how the SDK retries.
"""

import json
import threading
import time
from collections.abc import Iterator
from http.server import BaseHTTPRequestHandler, HTTPServer

import pytest
from fastapi.testclient import TestClient

from app.agents.templates import get_templates
from app.config import Settings
from app.main import create_app
from app.services import gemini


class _FakeGemini(HTTPServer):
    def __init__(self) -> None:
        super().__init__(("127.0.0.1", 0), _Handler)
        self.reply_status = 429
        self.reply_headers: dict[str, str] = {}
        self.message = ""
        self.delay = 0.0
        self.hits = 0


class _Handler(BaseHTTPRequestHandler):
    server: _FakeGemini

    def do_POST(self) -> None:
        self.server.hits += 1
        self.rfile.read(int(self.headers.get("content-length", 0)))
        time.sleep(self.server.delay)
        body = json.dumps({"error": {"message": self.server.message, "code": "x"}}).encode()
        try:
            self.send_response(self.server.reply_status)
            for name, value in self.server.reply_headers.items():
                self.send_header(name, value)
            self.send_header("content-type", "application/json")
            self.send_header("content-length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
        except BrokenPipeError, ConnectionResetError:
            pass  # The client gave up, which the timeout test expects.

    def log_message(self, *args: object) -> None:
        pass


@pytest.fixture
def fake_gemini() -> Iterator[_FakeGemini]:
    server = _FakeGemini()
    threading.Thread(target=server.serve_forever, daemon=True).start()
    yield server
    server.shutdown()
    server.server_close()


def _post_session(server: _FakeGemini):
    app = create_app(
        Settings(
            _env_file=None,
            gemini_api_key="test-key",
            gemini_base_url=f"http://127.0.0.1:{server.server_port}",
        )
    )
    with TestClient(app) as client:
        definition = get_templates()["credit-advisor"].definition.model_dump(mode="json")
        return client.post("/api/v1/calls", json={"definition": definition, "caller_name": "Rahul"})


def test_spent_quota_fails_at_once_with_geminis_message(
    fake_gemini: _FakeGemini, caplog: pytest.LogCaptureFixture
) -> None:
    fake_gemini.reply_headers = {"retry-after": "36881"}
    fake_gemini.message = "Rate limit exceeded for model gemini-live-1."

    started = time.monotonic()
    response = _post_session(fake_gemini)

    assert time.monotonic() - started < 5
    assert response.status_code == 429
    assert response.json()["detail"] == fake_gemini.message
    assert fake_gemini.hits == 1
    assert fake_gemini.message in caplog.text


def test_rejected_key_becomes_bad_gateway(fake_gemini: _FakeGemini) -> None:
    fake_gemini.reply_status = 403
    fake_gemini.message = "API key not valid."

    response = _post_session(fake_gemini)

    assert response.status_code == 502
    assert response.json()["detail"] == "API key not valid."


@pytest.mark.parametrize(
    ("delay", "headers"), [(2.0, {}), (0.0, {"retry-after": "3600"})], ids=["slow", "long-retry"]
)
def test_slow_gemini_times_out(
    fake_gemini: _FakeGemini,
    monkeypatch: pytest.MonkeyPatch,
    delay: float,
    headers: dict[str, str],
) -> None:
    monkeypatch.setattr(gemini, "LIVE_SESSION_TIMEOUT_SECONDS", 0.5)
    fake_gemini.reply_status = 503
    fake_gemini.delay = delay
    fake_gemini.reply_headers = headers

    response = _post_session(fake_gemini)

    assert response.status_code == 504
    assert "too long" in response.json()["detail"]
