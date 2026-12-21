"""Tests for agent definitions, seed templates and call rendering."""

from __future__ import annotations

import json
from pathlib import Path

import pytest
from pydantic import ValidationError

from app.agents.definition import AgentDefinition, Highlight
from app.agents.render import render_call, resolve_highlights
from app.agents.templates import load_templates
from app.prompts.template import TemplateError, extract_variables


def test_loads_credit_advisor_template() -> None:
    templates = load_templates()
    credit = templates["credit-advisor"]
    assert credit.definition.name == "Ayushi"
    assert credit.definition.context.sample["data"]["credit_report_v3"]["score"] == "702"
    assert credit.definition.greeting == credit.greetings["female"]
    assert "{{caller_name}}" in credit.greetings["male"]
    assert "{{context}}" in credit.definition.system_prompt


def test_no_template_uses_removed_variables() -> None:
    for template in load_templates().values():
        for text in [template.definition.system_prompt, *template.greetings.values()]:
            variables = extract_variables(text)
            assert "user_name" not in variables
            assert "credit_context" not in variables


def test_definition_rejects_blank_prompt_and_name() -> None:
    with pytest.raises(ValidationError):
        AgentDefinition(name="  ", system_prompt="x", greeting="y")
    with pytest.raises(ValidationError):
        AgentDefinition(name="A", system_prompt="   ", greeting="y")


def test_load_templates_reads_a_custom_folder(tmp_path: Path) -> None:
    seed = tmp_path / "demo"
    seed.mkdir()
    (seed / "agent.json").write_text(json.dumps({"order": 1, "name": "Demo", "gender": "male"}))
    (seed / "system_prompt.md").write_text("You are {{agent_name}}.")
    (seed / "greeting.female.txt").write_text("Hi, female {{caller_name}}")
    (seed / "greeting.male.txt").write_text("Hi, male {{caller_name}}")
    (seed / "sample.json").write_text("{}")

    templates = load_templates(tmp_path)

    assert list(templates) == ["demo"]
    assert templates["demo"].definition.greeting == "Hi, male {{caller_name}}"
    assert templates["demo"].definition.system_prompt == "You are {{agent_name}}."


def test_every_template_renders_against_its_own_sample() -> None:
    for slug, template in load_templates().items():
        for gender, greeting in template.greetings.items():
            definition = template.definition.model_copy(
                update={"gender": gender, "greeting": greeting}
            )
            rendered = render_call(definition, "Rahul", definition.context.sample)
            assert "Rahul" in rendered.first_message, slug
            assert "{{" not in rendered.system_instruction, slug


def test_render_call_reports_unresolved_from_prompt_and_greeting_together() -> None:
    definition = AgentDefinition(name="A", system_prompt="{{x}} {{y}}", greeting="{{y}} {{z}}")
    with pytest.raises(TemplateError) as exc:
        render_call(definition, "R", {})
    assert exc.value.unresolved == ["x", "y", "z"]


def test_auto_end_call_toggles_tool() -> None:
    base = AgentDefinition(name="A", system_prompt="p", greeting="g")
    rendered = render_call(base, "R", {})
    assert [tool["name"] for tool in rendered.tools or []] == ["end_call"]
    assert render_call(base.model_copy(update={"auto_end_call": False}), "R", {}).tools is None


def test_highlights_resolve_scalars_lists_and_missing_paths() -> None:
    context = {"a": {"score": "702", "items": [1, 2, 3]}}
    resolved = resolve_highlights(
        [
            Highlight(label="Score", path="a.score"),
            Highlight(label="Items", path="a.items"),
            Highlight(label="Gone", path="a.nope.deeper"),
        ],
        context,
    )
    assert [highlight.value for highlight in resolved] == ["702", [1, 2, 3], None]
