"""FastAPI endpoints for the Ayushi Credit Expert voice call workflow."""

from fastapi import APIRouter, HTTPException, status

from app.data.sample_credit_context import get_sample_credit_context
from app.dependencies import GeminiServiceDep
from app.prompts.credit_expert import (
    build_credit_expert_first_message,
    build_credit_expert_system_instruction,
    summarize_credit_context,
)
from app.schemas.credit_call import (
    CreateCreditCallRequest,
    CreditCallSessionResponse,
    CreditReportSummary,
    SampleCreditContextResponse,
)
from app.schemas.interactions import CreateLiveSessionRequest
from app.services.gemini import GeminiConfigurationError

router = APIRouter(prefix="/api/v1/credit-call", tags=["credit-call"])


@router.get(
    "/sample-context",
    response_model=SampleCreditContextResponse,
    summary="Get sample credit_context JSON",
)
async def get_sample_context() -> SampleCreditContextResponse:
    """Return the built-in sample credit_context payload for demo calls."""
    return SampleCreditContextResponse(credit_context=get_sample_credit_context())


@router.post(
    "/sessions",
    response_model=CreditCallSessionResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Create an Ayushi Credit Expert live call session",
)
async def create_credit_call_session(
    payload: CreateCreditCallRequest,
    gemini_service: GeminiServiceDep,
) -> CreditCallSessionResponse:
    """Create a Gemini Live Interaction configured with Ayushi's prompt and credit context."""
    credit_context = payload.credit_context or get_sample_credit_context()
    system_instruction = build_credit_expert_system_instruction(
        user_name=payload.user_name,
        credit_context=credit_context,
    )
    first_message = build_credit_expert_first_message(
        user_name=payload.user_name,
        custom_first_message=payload.first_message_template,
    )
    report_summary = CreditReportSummary.model_validate(summarize_credit_context(credit_context))

    live_request = CreateLiveSessionRequest(
        model=payload.model,
        system_instruction=system_instruction,
        store=False,
        voice=payload.voice,
        language=payload.language,
        thinking_level=payload.thinking_level,
        proactivity_config=({"proactive_audio": True} if payload.proactive_audio else None),
        issue_auth_token=payload.issue_auth_token,
    )

    try:
        live_session = await gemini_service.create_live_session(live_request)
    except GeminiConfigurationError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=str(exc),
        ) from exc

    return CreditCallSessionResponse(
        interaction_id=live_session.interaction_id,
        status=live_session.status,
        model=live_session.model or payload.model,
        websocket_path=live_session.websocket_path,
        auth_token=live_session.auth_token,
        auth_token_expires_at=live_session.auth_token_expires_at,
        user_name=payload.user_name.strip(),
        first_message=first_message,
        report_summary=report_summary,
    )
