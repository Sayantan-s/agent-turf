"""Agent-initiated hang-up, kept apart from any persona prompt so it works with all of them."""

from typing import Any

END_CALL_TOOL: dict[str, Any] = {
    "type": "function",
    "name": "end_call",
    "description": (
        "Hang up the phone call. Use it in the same turn as your short goodbye, once the caller "
        "has made clear they need nothing else. Never use it while the caller still has a "
        "question or before they have answered yours."
    ),
    "parameters": {
        "type": "object",
        "properties": {
            "reason": {
                "type": "string",
                "description": "Short reason for hanging up, e.g. 'caller_done'.",
            }
        },
    },
}

END_CALL_INSTRUCTIONS = """\
# Ending the call
You can hang up with the `end_call` tool. These rules take priority over anything above about how \
to end a call.
- The caller is done when they say goodbye, say they need nothing else, or answer "anything \
else?" with words like "नहीं", "बस", "ठीक है, धन्यवाद", "no" or "bye".
- When they are done, say ONE short goodbye in the language of the call and call `end_call` in \
that same turn. The goodbye must not contain a question, a new topic or a summary.
- Do not ask again whether they need anything. Do not go silent, and do not say you need a \
moment ("एक मिनट").
- "ठीक है" or "अच्छा" in the middle of a conversation only means they are listening. Carry on.
- If it is unclear whether they are done, ask one short question and wait for the answer.
- If they raise something new, even during your goodbye, answer it and do not hang up.
- Never mention the tool or say that you are disconnecting the call.

Done: caller "नहीं, बस इतना ही।" → you say "बात करके अच्छा लगा, आपका दिन शुभ हो।" and call `end_call`.
Not done: caller "नहीं... अच्छा, एक और बात।" → you say "जी, बताइए।" and do not call it."""


def with_auto_end_call(system_instruction: str) -> tuple[str, list[dict[str, Any]]]:
    """Add the hang-up instructions to any system prompt, and return the tool they rely on."""
    return f"{system_instruction.rstrip()}\n\n{END_CALL_INSTRUCTIONS}", [END_CALL_TOOL]
