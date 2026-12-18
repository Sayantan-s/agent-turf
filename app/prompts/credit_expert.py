"""Prompt templates and context helpers for the Ayushi Credit Expert voice persona."""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

CREDIT_EXPERT_SYSTEM_TEMPLATE = (
    Path(__file__).with_name("credit_expert.md").read_text(encoding="utf-8").strip()
)

FIRST_MESSAGE_TEMPLATE = (
    "नमस्ते! मैं आयुषी बोल रही हूँ, आपकी क्रेडिट एक्सपर्ट। "
    "मैं आपकी क्रेडिट रिपोर्ट और स्कोर समझने में आपकी मदद करने के लिए कॉल कर रही हूँ। "
    "क्या मैं {{user_name}} जी से बात कर रही हूँ?"
)


def build_credit_expert_first_message(
    user_name: str,
    custom_first_message: str | None = None,
) -> str:
    """Render the opening greeting for the caller."""
    template = custom_first_message.strip() if custom_first_message else FIRST_MESSAGE_TEMPLATE
    return template.replace("{{user_name}}", user_name.strip())


def build_credit_expert_system_instruction(
    user_name: str,
    credit_context: dict[str, Any],
) -> str:
    """Render Ayushi's system instruction with caller name and <credit_context> JSON."""
    serialized_context = json.dumps(credit_context, ensure_ascii=False, indent=2)
    return CREDIT_EXPERT_SYSTEM_TEMPLATE.replace("{{user_name}}", user_name.strip()).replace(
        "{{credit_context}}", serialized_context
    )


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
