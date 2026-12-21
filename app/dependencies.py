"""FastAPI dependency providers."""

from typing import Annotated

import httpx
from fastapi import Depends
from starlette.requests import HTTPConnection

from app.config import Settings
from app.services.gemini import GeminiInteractionsService


def get_gemini_service(connection: HTTPConnection) -> GeminiInteractionsService:
    """Return the application-scoped GeminiInteractionsService from app state."""
    return connection.app.state.gemini_service


def get_app_settings(connection: HTTPConnection) -> Settings:
    """Return the settings this app was created with, not a fresh read of the environment."""
    return connection.app.state.settings


def get_http_client(connection: HTTPConnection) -> httpx.AsyncClient:
    """Return the application-scoped HTTP client used for outbound context fetches."""
    return connection.app.state.http_client


SettingsDep = Annotated[Settings, Depends(get_app_settings)]
GeminiServiceDep = Annotated[GeminiInteractionsService, Depends(get_gemini_service)]
HttpClientDep = Annotated[httpx.AsyncClient, Depends(get_http_client)]
