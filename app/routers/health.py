"""Health and readiness endpoints."""

from fastapi import APIRouter

from app.dependencies import GeminiServiceDep, SettingsDep
from app.schemas.interactions import HealthResponse

router = APIRouter(tags=["health"])


@router.get("/health", response_model=HealthResponse, summary="Health check")
async def health_check(
    settings: SettingsDep,
    gemini_service: GeminiServiceDep,
) -> HealthResponse:
    """Return application health and Gemini configuration status."""
    return HealthResponse(
        app_name=settings.app_name,
        environment=settings.app_env,
        gemini_configured=gemini_service.is_configured,
        gemini_api_version=settings.gemini_api_version,
    )
