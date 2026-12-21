"""`{{ path }}` templates shared by the system prompt and the opening line.

A path is either a built-in value (``caller_name``, ``agent_name``, ...) or a dot path into the
context JSON, with list indexes as segments (``data.accounts.0.lender``). The frontend mirrors
these rules in ``frontend/src/features/prompt/template.ts``; keep the two in step.
"""

from __future__ import annotations

import json
import re
from collections.abc import Mapping
from typing import Any

VARIABLE_PATTERN = re.compile(r"\{\{\s*([\w.\-]+)\s*\}\}")

_MISSING = object()


class TemplateError(ValueError):
    """Raised when a template references paths that resolve to nothing."""

    def __init__(self, unresolved: list[str]) -> None:
        self.unresolved = unresolved
        joined = ", ".join(f"{{{{{path}}}}}" for path in unresolved)
        super().__init__(f"Unresolved template variables: {joined}")


def extract_variables(template: str) -> list[str]:
    """Return the distinct variable paths in a template, in order of first use."""
    seen: dict[str, None] = {}
    for match in VARIABLE_PATTERN.finditer(template):
        seen.setdefault(match.group(1), None)
    return list(seen)


def resolve_path(context: Any, path: str) -> Any:
    """Walk a dot path through dicts and lists; returns the sentinel `_MISSING` on a miss."""
    current = context
    for segment in path.split("."):
        if isinstance(current, Mapping):
            if segment not in current:
                return _MISSING
            current = current[segment]
        elif isinstance(current, list):
            if not segment.isdigit() or int(segment) >= len(current):
                return _MISSING
            current = current[int(segment)]
        else:
            return _MISSING
    return current


def format_value(value: Any) -> str:
    """Render a resolved value as prompt text."""
    if value is None:
        return ""
    if isinstance(value, str):
        return value
    if isinstance(value, bool):
        return "true" if value else "false"
    if isinstance(value, int | float):
        return str(value)
    return json.dumps(value, ensure_ascii=False, indent=2)


def render_template(
    template: str,
    values: Mapping[str, Any],
    context: Mapping[str, Any] | None = None,
) -> str:
    """Substitute every `{{ path }}`; built-in `values` win over context paths."""
    unresolved: list[str] = []

    def substitute(match: re.Match[str]) -> str:
        path = match.group(1)
        if path in values:
            return format_value(values[path])
        resolved = resolve_path(context or {}, path)
        if resolved is _MISSING:
            if path not in unresolved:
                unresolved.append(path)
            return match.group(0)
        return format_value(resolved)

    rendered = VARIABLE_PATTERN.sub(substitute, template)
    if unresolved:
        raise TemplateError(unresolved)
    return rendered
