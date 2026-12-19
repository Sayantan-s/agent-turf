"""Context data endpoints: fetch JSON from a user-configured API through the backend."""

from fastapi import APIRouter, HTTPException

from app.dependencies import HttpClientDep
from app.schemas.context import ContextFetchRequest, ContextFetchResponse
from app.services.context_fetch import ContextFetchError, fetch_context

router = APIRouter(prefix="/api/v1/context", tags=["context"])


@router.post(
    "/fetch", response_model=ContextFetchResponse, summary="Fetch context JSON from an API"
)
async def fetch_context_endpoint(
    payload: ContextFetchRequest,
    client: HttpClientDep,
) -> ContextFetchResponse:
    """Proxy one request server-side and return its JSON body."""
    try:
        return await fetch_context(client, payload)
    except ContextFetchError as exc:
        raise HTTPException(status_code=exc.status_code, detail=exc.message) from exc
