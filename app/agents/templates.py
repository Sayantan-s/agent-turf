"""Built-in agent templates, loaded from seed folders on disk.

Each folder under ``templates/`` holds:

- ``agent.json``: every ``AgentDefinition`` field except the prompt, greeting and sample, plus
  ``order`` (position in the picker) and ``title`` (the name shown in the picker).
- ``system_prompt.md``, ``greeting.female.txt``, ``greeting.male.txt`` and ``sample.json``.
"""

from __future__ import annotations

import json
from functools import lru_cache
from pathlib import Path
from typing import Any, get_args

from pydantic import BaseModel

from app.agents.definition import AgentDefinition, AgentGender

TEMPLATES_DIR = Path(__file__).with_name("templates")


class AgentTemplate(BaseModel):
    """A ready-made agent definition, with a greeting for each gender."""

    slug: str
    title: str
    definition: AgentDefinition
    greetings: dict[AgentGender, str]


def _read(folder: Path, name: str) -> str:
    return (folder / name).read_text(encoding="utf-8").strip()


def _load_one(folder: Path) -> tuple[int, AgentTemplate]:
    config: dict[str, Any] = json.loads(_read(folder, "agent.json"))
    order = int(config.pop("order", 0))
    title = str(config.pop("title", folder.name))
    greetings = {
        gender: _read(folder, f"greeting.{gender}.txt") for gender in get_args(AgentGender)
    }
    context = dict(config.pop("context", {}))
    context["sample"] = json.loads(_read(folder, "sample.json"))
    gender = config.get("gender", "female")
    definition = AgentDefinition(
        **config,
        system_prompt=_read(folder, "system_prompt.md"),
        greeting=greetings[gender],
        context=context,
    )
    return order, AgentTemplate(
        slug=folder.name, title=title, definition=definition, greetings=greetings
    )


def load_templates(directory: Path = TEMPLATES_DIR) -> dict[str, AgentTemplate]:
    """Every seed folder in `directory`, ordered by its `order` field."""
    loaded = [_load_one(folder) for folder in directory.iterdir() if folder.is_dir()]
    loaded.sort(key=lambda item: (item[0], item[1].slug))
    return {template.slug: template for _, template in loaded}


@lru_cache
def get_templates() -> dict[str, AgentTemplate]:
    """The built-in templates; seeds don't change while the server runs."""
    return load_templates()
