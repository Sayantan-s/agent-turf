"""The agent definition: everything persona-specific about a voice agent, as one document."""

from __future__ import annotations

from typing import Annotated, Any, Literal

from pydantic import BaseModel, Field, StringConstraints

from app.schemas.interactions import ThinkingLevel

AgentGender = Literal["female", "male"]

# Built-in variables available to every template, alongside paths into the context JSON.
BUILTIN_VARIABLES: dict[str, str] = {
    "agent_name": "The agent's name",
    "agent_gender": "female or male",
    "caller_name": "The caller's name the agent verifies",
    "context": "The whole context JSON",
}

NonBlank = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1)]


class HeaderRow(BaseModel):
    """One HTTP header of the context API request; secret values are write-only (phase 2)."""

    key: str
    value: str | None = None
    secret: bool = False


class ApiRequestConfig(BaseModel):
    """The request that fetches the agent's context JSON."""

    method: Literal["GET", "POST"] = "GET"
    url: str = ""
    headers: list[HeaderRow] = Field(default_factory=list)
    body: str = ""


class ContextConfig(BaseModel):
    """Where the agent's context JSON comes from."""

    source: Literal["sample", "api"] = "sample"
    sample: dict[str, Any] = Field(default_factory=dict)
    api: ApiRequestConfig = Field(default_factory=ApiRequestConfig)
    refetch_on_call: bool = False


class Highlight(BaseModel):
    """A labelled path into the context JSON, shown in the inspector during a call."""

    label: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=40)]
    path: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=200)]


class AgentDefinition(BaseModel):
    """A voice agent's persona, voice, prompts and context."""

    name: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=40)]
    gender: AgentGender = "female"
    description: Annotated[str, StringConstraints(strip_whitespace=True, max_length=140)] = ""
    language: str = "hi-IN"
    voice: str = "Fola"
    model: str = "gemini-live-1"
    thinking_level: ThinkingLevel = "minimal"
    proactive_audio: bool = False
    auto_end_call: bool = True
    system_prompt: NonBlank
    greeting: NonBlank
    context: ContextConfig = Field(default_factory=ContextConfig)
    highlights: list[Highlight] = Field(default_factory=list, max_length=12)
    actions: list[dict[str, Any]] = Field(default_factory=list)
