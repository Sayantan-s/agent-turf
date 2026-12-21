"""Start a live test call with any agent definition."""

from fastapi import APIRouter, HTTPException, status

from app.agents.render import render_call
from app.dependencies import GeminiServiceDep
from app.prompts.template import TemplateError
from app.schemas.agents import CallSessionResponse, CreateCallRequest
from app.schemas.interactions import CreateLiveSessionRequest
from app.services.gemini import GeminiConfigurationError

router = APIRouter(prefix="/api/v1/calls", tags=["calls"])


@router.post(
    "",
    response_model=CallSessionResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Create a live call session for an agent",
)
async def create_call(
    payload: CreateCallRequest,
    gemini_service: GeminiServiceDep,
) -> CallSessionResponse:
    """Render the agent's prompt and greeting, then open a Gemini Live Interaction."""
    definition = payload.definition
    context = payload.context if payload.context is not None else definition.context.sample
    try:
        rendered = render_call(definition, payload.caller_name, context)
    except TemplateError as exc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail={"message": str(exc), "unresolved": exc.unresolved},
        ) from exc

    live_request = CreateLiveSessionRequest(
        model=definition.model,
        system_instruction=rendered.system_instruction,
        store=False,
        voice=definition.voice,
        language=definition.language,
        thinking_level=definition.thinking_level,
        proactivity_config=({"proactive_audio": True} if definition.proactive_audio else None),
        tools=rendered.tools,
        issue_auth_token=payload.issue_auth_token,
    )
    try:
        live_session = await gemini_service.create_live_session(live_request)
    except GeminiConfigurationError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=str(exc),
        ) from exc

    return CallSessionResponse(
        interaction_id=live_session.interaction_id,
        status=live_session.status,
        model=live_session.model or definition.model,
        websocket_path=live_session.websocket_path,
        auth_token=live_session.auth_token,
        auth_token_expires_at=live_session.auth_token_expires_at,
        caller_name=payload.caller_name.strip(),
        agent_name=definition.name,
        agent_gender=definition.gender,
        first_message=rendered.first_message,
        highlights=rendered.highlights,
    )
