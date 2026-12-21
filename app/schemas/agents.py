"""Pydantic schemas for the templates and calls endpoints."""

from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel, Field

from app.agents.definition import AgentDefinition, AgentGender
from app.agents.render import ResolvedHighlight

TemplateSource = Literal["builtin", "custom"]


class TemplateSummary(BaseModel):
    """A template as listed in the picker."""

    id: str
    source: TemplateSource
    title: str
    name: str
    description: str
    language: str
    gender: AgentGender


class TemplateListResponse(BaseModel):
    templates: list[TemplateSummary]
    builtins: dict[str, str]


class TemplateDetailResponse(BaseModel):
    id: str
    source: TemplateSource
    title: str
    definition: AgentDefinition
    greetings: dict[AgentGender, str]


class CreateCallRequest(BaseModel):
    """Start a test call with an agent definition, saved or not."""

    definition: AgentDefinition
    caller_name: str = Field(min_length=1, max_length=120)
    context: dict[str, Any] | None = Field(
        default=None,
        description="Context JSON for this call. Uses the definition's sample if omitted.",
    )
    issue_auth_token: bool = True


class CallSessionResponse(BaseModel):
    """Session details returned to connect the browser over WebRTC or WebSocket."""

    interaction_id: str
    status: str | None = None
    model: str
    websocket_path: str
    auth_token: str | None = None
    auth_token_expires_at: datetime | None = None
    caller_name: str
    agent_name: str
    agent_gender: AgentGender
    first_message: str
    highlights: list[ResolvedHighlight]
