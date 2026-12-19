"""Tests for `{{ path }}` template rendering and the prompt builders."""

from __future__ import annotations

import pytest

from app.prompts.credit_expert import (
    build_credit_expert_first_message,
    build_credit_expert_system_instruction,
    build_template_values,
)
from app.prompts.template import TemplateError, extract_variables, render_template

CONTEXT = {"data": {"score": 702, "accounts": [{"lender": "HDFC"}, {"lender": "SBI"}], "ok": True}}


def test_render_resolves_builtins_nested_paths_and_list_indexes() -> None:
    rendered = render_template(
        "{{ name }}: {{data.score}} from {{data.accounts.1.lender}} ({{data.ok}})",
        {"name": "Parth"},
        CONTEXT,
    )
    assert rendered == "Parth: 702 from SBI (true)"


def test_render_serializes_objects_as_json() -> None:
    rendered = render_template("{{data.accounts.0}}", {}, CONTEXT)
    assert rendered == '{\n  "lender": "HDFC"\n}'


def test_render_raises_with_every_unresolved_path_once() -> None:
    with pytest.raises(TemplateError) as info:
        render_template("{{a}} {{data.accounts.9}} {{a}} {{data.score.x}}", {}, CONTEXT)
    assert info.value.unresolved == ["a", "data.accounts.9", "data.score.x"]


def test_extract_variables_keeps_first_use_order() -> None:
    assert extract_variables("{{b}} {{ a }} {{b}}") == ["b", "a"]


def test_gendered_default_greetings() -> None:
    values = build_template_values(
        user_name="राहुल", agent_name="Parth", agent_gender="male", credit_context=CONTEXT
    )
    male = build_credit_expert_first_message(
        values=values, credit_context=CONTEXT, agent_gender="male"
    )
    female = build_credit_expert_first_message(
        values=values, credit_context=CONTEXT, agent_gender="female"
    )
    assert "Parth बोल रहा हूँ" in male and "राहुल जी" in male
    assert "रही" not in male
    assert "बोल रही हूँ" in female


def test_system_prompt_uses_agent_identity_and_context() -> None:
    values = build_template_values(
        user_name="राहुल", agent_name="Parth", agent_gender="male", credit_context=CONTEXT
    )
    prompt = build_credit_expert_system_instruction(values=values, credit_context=CONTEXT)
    assert '"Parth"' in prompt
    assert "Ayushi" not in prompt
    assert "You are male." in prompt
    assert '"score": 702' in prompt


def test_custom_templates_override_defaults() -> None:
    values = build_template_values(
        user_name="राहुल", agent_name="Parth", agent_gender="male", credit_context=CONTEXT
    )
    prompt = build_credit_expert_system_instruction(
        values=values, credit_context=CONTEXT, template="Score {{data.score}} for {{user_name}}"
    )
    assert prompt == "Score 702 for राहुल"
