"""Tests for `{{ path }}` template rendering."""

from __future__ import annotations

import pytest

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
