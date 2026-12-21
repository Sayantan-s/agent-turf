"""Turn an agent definition into what a live call needs: prompt, greeting, tools, highlights."""

from __future__ import annotations

from dataclasses import dataclass
from typing import Any

from pydantic import BaseModel

from app.agents.definition import AgentDefinition, Highlight
from app.prompts.call_ending import with_auto_end_call
from app.prompts.template import _MISSING, TemplateError, render_template, resolve_path


class ResolvedHighlight(BaseModel):
    """A highlight with its value from the context; None when the path finds nothing."""

    label: str
    path: str
    value: Any = None


@dataclass(frozen=True)
class RenderedCall:
    system_instruction: str
    first_message: str
    tools: list[dict[str, Any]] | None
    highlights: list[ResolvedHighlight]


def build_values(
    definition: AgentDefinition, caller_name: str, context: dict[str, Any]
) -> dict[str, Any]:
    """Values for the built-in template variables."""
    return {
        "agent_name": definition.name.strip(),
        "agent_gender": definition.gender,
        "caller_name": caller_name.strip(),
        "context": context,
    }


def resolve_highlights(
    highlights: list[Highlight], context: dict[str, Any]
) -> list[ResolvedHighlight]:
    """The raw JSON value at each highlight's path. Never raises."""
    resolved = []
    for highlight in highlights:
        value = resolve_path(context, highlight.path)
        resolved.append(
            ResolvedHighlight(
                label=highlight.label,
                path=highlight.path,
                value=None if value is _MISSING else value,
            )
        )
    return resolved


def render_call(
    definition: AgentDefinition, caller_name: str, context: dict[str, Any]
) -> RenderedCall:
    """Render prompt and greeting; one TemplateError lists every unresolved path in both."""
    values = build_values(definition, caller_name, context)
    unresolved: list[str] = []
    rendered: list[str] = []
    for template in (definition.system_prompt, definition.greeting):
        try:
            rendered.append(render_template(template, values, context))
        except TemplateError as exc:
            unresolved.extend(path for path in exc.unresolved if path not in unresolved)
    if unresolved:
        raise TemplateError(unresolved)

    system_instruction, first_message = rendered
    tools = None
    if definition.auto_end_call:
        system_instruction, tools = with_auto_end_call(system_instruction)
    return RenderedCall(
        system_instruction=system_instruction,
        first_message=first_message,
        tools=tools,
        highlights=resolve_highlights(definition.highlights, context),
    )
