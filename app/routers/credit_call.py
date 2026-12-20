"""FastAPI endpoints for the credit expert voice call workflow."""

from fastapi import APIRouter, HTTPException, status

from app.data.sample_credit_context import get_sample_credit_context
from app.dependencies import GeminiServiceDep
from app.prompts.call_ending import with_auto_end_call
from app.prompts.credit_expert import (
    BUILTIN_VARIABLES,
    CREDIT_EXPERT_SYSTEM_TEMPLATE,
    DEFAULT_AGENT_NAME,
    FIRST_MESSAGE_TEMPLATES,
    build_credit_expert_first_message,
    build_credit_expert_system_instruction,
    build_template_values,
    summarize_credit_context,
)
from app.prompts.template import TemplateError
from app.schemas.credit_call import (
    CreateCreditCallRequest,
    CreditCallSessionResponse,
    CreditReportSummary,
    PromptDefaultsResponse,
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


@router.get(
    "/defaults",
    response_model=PromptDefaultsResponse,
    summary="Get the default prompt templates",
)
async def get_prompt_defaults() -> PromptDefaultsResponse:
    """Return the default persona prompt, gendered greetings and built-in variables."""
    return PromptDefaultsResponse(
        agent_name=DEFAULT_AGENT_NAME,
        system_prompt=CREDIT_EXPERT_SYSTEM_TEMPLATE,
        opening_lines=FIRST_MESSAGE_TEMPLATES,
        builtins=BUILTIN_VARIABLES,
    )


@router.post(
    "/sessions",
    response_model=CreditCallSessionResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Create a credit expert live call session",
)
async def create_credit_call_session(
    payload: CreateCreditCallRequest,
    gemini_service: GeminiServiceDep,
) -> CreditCallSessionResponse:
    """Create a Gemini Live Interaction configured with the agent's prompt and context."""
    credit_context = payload.credit_context or get_sample_credit_context()
    values = build_template_values(
        user_name=payload.user_name,
        agent_name=payload.agent_name,
        agent_gender=payload.agent_gender,
        credit_context=credit_context,
    )
    try:
        system_instruction = build_credit_expert_system_instruction(
            values=values,
            credit_context=credit_context,
            template=payload.system_prompt_template,
        )
        first_message = build_credit_expert_first_message(
            values=values,
            credit_context=credit_context,
            agent_gender=payload.agent_gender,
            template=payload.first_message_template,
        )
    except TemplateError as exc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail={"message": str(exc), "unresolved": exc.unresolved},
        ) from exc

    tools = None
    if payload.auto_end_call:
        system_instruction, tools = with_auto_end_call(system_instruction)

    report_summary = CreditReportSummary.model_validate(summarize_credit_context(credit_context))

    live_request = CreateLiveSessionRequest(
        model=payload.model,
        system_instruction=system_instruction,
        store=False,
        voice=payload.voice,
        language=payload.language,
        thinking_level=payload.thinking_level,
        proactivity_config=({"proactive_audio": True} if payload.proactive_audio else None),
        tools=tools,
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
        agent_name=payload.agent_name,
        agent_gender=payload.agent_gender,
        first_message=first_message,
        report_summary=report_summary,
    )
