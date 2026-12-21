"""API router exports."""

from app.routers.calls import router as calls_router
from app.routers.context import router as context_router
from app.routers.health import router as health_router
from app.routers.interactions import router as interactions_router
from app.routers.templates import router as templates_router

__all__ = [
    "calls_router",
    "context_router",
    "health_router",
    "interactions_router",
    "templates_router",
]
