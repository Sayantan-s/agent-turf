"""FastAPI application factory and lifespan management."""

from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from app.config import Settings, get_settings
from app.errors import register_error_handlers
from app.routers import (
    calls_router,
    context_router,
    health_router,
    interactions_router,
    templates_router,
)
from app.services.context_fetch import create_http_client
from app.services.gemini import GeminiInteractionsService


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncIterator[None]:
    """Initialize shared services on startup and close them cleanly on shutdown."""
    settings: Settings = app.state.settings
    service = GeminiInteractionsService(settings)
    app.state.gemini_service = service
    app.state.http_client = create_http_client()
    try:
        yield
    finally:
        await service.close()
        await app.state.http_client.aclose()


def create_app(settings: Settings | None = None) -> FastAPI:
    """Create and configure the FastAPI application instance."""
    resolved_settings = settings or get_settings()

    application = FastAPI(
        title=resolved_settings.app_name,
        version="0.1.0",
        description="FastAPI backend powered by Gemini Interactions and Live Interactions APIs.",
        debug=resolved_settings.debug,
        lifespan=lifespan,
    )
    application.state.settings = resolved_settings

    application.add_middleware(
        CORSMiddleware,
        allow_origins=resolved_settings.cors_origins,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    register_error_handlers(application)

    application.include_router(health_router)
    application.include_router(interactions_router)
    application.include_router(templates_router)
    application.include_router(calls_router)
    application.include_router(context_router)

    _mount_frontend_spa(application, resolved_settings)

    return application


def _mount_frontend_spa(application: FastAPI, settings: Settings) -> None:
    """Serve the built React SPA when `frontend/dist` is present in production."""
    if not settings.serve_frontend:
        return

    dist_dir = Path(settings.frontend_dist_dir).resolve()
    index_file = dist_dir / "index.html"
    if not index_file.is_file():
        return

    assets_dir = dist_dir / "assets"
    if assets_dir.is_dir():
        application.mount("/assets", StaticFiles(directory=assets_dir), name="frontend-assets")

    @application.get("/{full_path:path}", include_in_schema=False)
    async def serve_spa(full_path: str) -> FileResponse:
        if full_path == "api" or full_path.startswith("api/"):
            raise HTTPException(status_code=404, detail="Not found")

        if full_path:
            candidate = (dist_dir / full_path).resolve()
            if candidate.is_relative_to(dist_dir) and candidate.is_file():
                return FileResponse(candidate)

        return FileResponse(index_file)


app = create_app()
