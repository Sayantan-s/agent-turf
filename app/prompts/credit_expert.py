"""Prompt templates and context helpers for the credit expert voice persona."""

from __future__ import annotations

from pathlib import Path
from typing import Any, Literal

from app.prompts.template import render_template

AgentGender = Literal["female", "male"]

DEFAULT_AGENT_NAME = "Ayushi"

CREDIT_EXPERT_SYSTEM_TEMPLATE = (
    Path(__file__).with_name("credit_expert.md").read_text(encoding="utf-8").strip()
)

# Hindi first-person verbs agree with the speaker's gender, so each gender gets its own greeting.
FIRST_MESSAGE_TEMPLATES: dict[AgentGender, str] = {
    "female": (
        "नमस्ते! मैं {{agent_name}} बोल रही हूँ, आपकी क्रेडिट एक्सपर्ट। "
        "मैं आपकी क्रेडिट रिपोर्ट और स्कोर समझने में आपकी मदद करने के लिए कॉल कर रही हूँ। "
        "क्या मैं {{user_name}} जी से बात कर रही हूँ?"
    ),
    "male": (
        "नमस्ते! मैं {{agent_name}} बोल रहा हूँ, आपका क्रेडिट एक्सपर्ट। "
        "मैं आपकी क्रेडिट रिपोर्ट और स्कोर समझने में आपकी मदद करने के लिए कॉल कर रहा हूँ। "
        "क्या मैं {{user_name}} जी से बात कर रहा हूँ?"
    ),
}

# Built-in variables available to every template, alongside paths into the context JSON.
BUILTIN_VARIABLES: dict[str, str] = {
    "user_name": "The caller's name the agent verifies",
    "agent_name": "The agent's name",
    "agent_gender": "female or male",
    "credit_context": "The whole context JSON",
}


def build_template_values(
    *,
    user_name: str,
    agent_name: str,
    agent_gender: AgentGender,
    credit_context: dict[str, Any],
) -> dict[str, Any]:
    """Values for the built-in variables."""
    return {
        "user_name": user_name.strip(),
        "agent_name": agent_name.strip(),
        "agent_gender": agent_gender,
        "credit_context": credit_context,
    }


def build_credit_expert_first_message(
    *,
    values: dict[str, Any],
    credit_context: dict[str, Any],
    agent_gender: AgentGender = "female",
    template: str | None = None,
) -> str:
    """Render the opening greeting; raises TemplateError on unresolved variables."""
    source = (
        template.strip() if template and template.strip() else FIRST_MESSAGE_TEMPLATES[agent_gender]
    )
    return render_template(source, values, credit_context)


def build_credit_expert_system_instruction(
    *,
    values: dict[str, Any],
    credit_context: dict[str, Any],
    template: str | None = None,
) -> str:
    """Render the persona prompt; raises TemplateError on unresolved variables."""
    source = template.strip() if template and template.strip() else CREDIT_EXPERT_SYSTEM_TEMPLATE
    return render_template(source, values, credit_context)


def summarize_credit_context(credit_context: dict[str, Any]) -> dict[str, Any]:
    """Extract key credit report highlights from `<credit_context>` for UI inspection."""
    data = credit_context.get("data", {}) if isinstance(credit_context, dict) else {}
    report = data.get("credit_report_v3", {}) if isinstance(data, dict) else {}
    account = report.get("account", {}) if isinstance(report, dict) else {}
    issues_block = (
        data.get("priority_issues_and_resolution_current_report", {})
        if isinstance(data, dict)
        else {}
    )

    active_accounts = account.get("otherAccounts", [])
    closed_accounts = account.get("closedAccounts", [])
    enquiries = report.get("enquiryAccounts", [])
    top_issues_raw = issues_block.get("top_issues", [])

    top_issues = [
        {
            "category": str(item.get("category", "")),
            "criticality": str(item.get("criticality", "")),
            "issue": str(item.get("issue", "")),
            "recommendation": str(item.get("recommendation", "")),
        }
        for item in top_issues_raw
        if isinstance(item, dict)
    ]

    return {
        "score": str(report.get("score")) if report.get("score") is not None else None,
        "bureau": report.get("creditBureau"),
        "last_updated_at": report.get("lastUpdatedAt"),
        "days_since_refresh": report.get("days_since_report_refresh"),
        "active_accounts_count": len(active_accounts) if isinstance(active_accounts, list) else 0,
        "closed_accounts_count": len(closed_accounts) if isinstance(closed_accounts, list) else 0,
        "enquiries_count": len(enquiries) if isinstance(enquiries, list) else 0,
        "top_issues": top_issues,
    }
