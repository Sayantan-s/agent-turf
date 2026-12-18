"""FastAPI dependency providers."""

from typing import Annotated

from fastapi import Depends
from starlette.requests import HTTPConnection

from app.config import Settings, get_settings
from app.services.gemini import GeminiInteractionsService


def get_gemini_service(connection: HTTPConnection) -> GeminiInteractionsService:
    """Return the application-scoped GeminiInteractionsService from app state."""
    return connection.app.state.gemini_service


SettingsDep = Annotated[Settings, Depends(get_settings)]
GeminiServiceDep = Annotated[GeminiInteractionsService, Depends(get_gemini_service)]
