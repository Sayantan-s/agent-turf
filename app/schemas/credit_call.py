"""Pydantic schemas for the credit expert voice call endpoints."""

from datetime import datetime
from typing import Annotated, Any, Literal

from pydantic import BaseModel, Field, StringConstraints

from app.schemas.interactions import ThinkingLevel


class CreditIssueSummary(BaseModel):
    """Summary of a top priority credit issue."""

    category: str
    criticality: str
    issue: str
    recommendation: str


class CreditReportSummary(BaseModel):
    """Extracted highlights from the caller's credit context."""

    score: str | None = None
    bureau: str | None = None
    last_updated_at: str | None = None
    days_since_refresh: int | None = None
    active_accounts_count: int = 0
    closed_accounts_count: int = 0
    enquiries_count: int = 0
    top_issues: list[CreditIssueSummary] = Field(default_factory=list)


class SampleCreditContextResponse(BaseModel):
    """Default credit context JSON for previewing and testing calls."""

    credit_context: dict[str, Any]


class CreateCreditCallRequest(BaseModel):
    """Request payload to start an Ayushi Credit Expert live call session."""

    user_name: str = Field(min_length=1, max_length=120)
    credit_context: dict[str, Any] | None = Field(
        default=None,
        description="Full credit_context JSON. Uses the built-in sample report if omitted.",
    )
    agent_name: Annotated[
        str, StringConstraints(strip_whitespace=True, min_length=1, max_length=40)
    ] = "Ayushi"
    agent_gender: Literal["female", "male"] = "female"
    first_message_template: str | None = Field(
        default=None,
        description="Greeting template with {{variables}}. Uses the gender default if omitted.",
    )
    system_prompt_template: str | None = Field(
        default=None,
        description="Persona prompt template with {{variables}}. Uses the default if omitted.",
    )
    model: str = "gemini-live-1"
    voice: str = "Fola"
    language: str = "hi-IN"
    thinking_level: ThinkingLevel = "low"
    proactive_audio: bool = False
    auto_end_call: bool = True
    issue_auth_token: bool = True


class CreditCallSessionResponse(BaseModel):
    """Session details returned to connect the browser over WebRTC or WebSocket."""

    interaction_id: str
    status: str | None = None
    model: str
    websocket_path: str
    auth_token: str | None = None
    auth_token_expires_at: datetime | None = None
    user_name: str
    agent_name: str
    agent_gender: Literal["female", "male"]
    first_message: str
    report_summary: CreditReportSummary


class PromptDefaultsResponse(BaseModel):
    """Default templates the playground seeds its editors with."""

    agent_name: str
    system_prompt: str
    opening_lines: dict[Literal["female", "male"], str]
    builtins: dict[str, str]
