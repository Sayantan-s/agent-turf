"""FastAPI application factory and lifespan management."""

from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import Settings, get_settings
from app.routers import context_router, credit_call_router, health_router, interactions_router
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

    application.include_router(health_router)
    application.include_router(interactions_router)
    application.include_router(credit_call_router)
    application.include_router(context_router)

    return application


app = create_app()
