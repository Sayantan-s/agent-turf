"""Tests for agent definitions, seed templates and call rendering."""

from __future__ import annotations

import json
from pathlib import Path

import pytest
from pydantic import ValidationError

from app.agents.definition import AgentDefinition
from app.agents.templates import load_templates
from app.prompts.template import extract_variables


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
