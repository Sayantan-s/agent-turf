"""Pydantic models for Gemini Interactions and Live Interactions APIs."""

from datetime import datetime
from typing import Annotated, Any, Literal

from pydantic import BaseModel, ConfigDict, Field, TypeAdapter

ResponseModality = Literal["text", "image", "audio", "video", "document"]
InputMode = Literal["immediate", "silent"]
VadMode = Literal["auto", "manual"]
SpeechSensitivity = Literal["high", "low"]
ThinkingLevel = Literal["minimal", "low", "medium", "high"]


class HealthResponse(BaseModel):
    """Health check response."""

    status: Literal["ok"] = "ok"
    app_name: str
    environment: str
    gemini_configured: bool
    gemini_api_version: str


class LiveAudioConfigInput(BaseModel):
    """Audio processing options for live bidirectional interactions."""

    vad_mode: VadMode | None = None
    start_of_speech_sensitivity: SpeechSensitivity | None = None
    end_of_speech_sensitivity: SpeechSensitivity | None = None
    prefix_padding_ms: int | None = Field(default=None, ge=0)
    silence_duration_ms: int | None = Field(default=None, ge=0)
    idle_timeout_seconds: int | None = Field(default=None, ge=1)


class LiveProactivityConfigInput(BaseModel):
    """Proactivity settings for full-duplex live interactions."""

    proactive_audio: bool | None = None
    proactive_video: bool | None = None


class CreateInteractionRequest(BaseModel):
    """Payload to create a Gemini Interaction via `interactions.create`."""

    model: str | None = Field(
        default=None,
        description="Target Gemini model. Defaults to GEMINI_INTERACTION_MODEL.",
    )
    input: Any = Field(description="Text string or structured content list for the interaction.")
    system_instruction: str | None = None
    previous_interaction_id: str | None = None
    store: bool = True
    background: bool = False
    response_modalities: list[ResponseModality] | None = None
    temperature: float | None = Field(default=None, ge=0.0, le=2.0)
    max_output_tokens: int | None = Field(default=None, gt=0)
    thinking_level: ThinkingLevel | None = None
    tools: list[dict[str, Any]] | None = None


class InteractionResponse(BaseModel):
    """Serialized representation of a Gemini Interaction resource."""

    model_config = ConfigDict(extra="allow")

    id: str | None = None
    status: str | None = None
    model: str | None = None
    outputs: list[dict[str, Any]] | None = None
    usage: dict[str, Any] | None = None


class CreateLiveSessionRequest(BaseModel):
    """Payload to initialize a Live Interactions session."""

    model: str | None = Field(
        default=None,
        description="Live model ID (e.g. 'gemini-live-1', 'gemini-live-duplex-1').",
    )
    input: Any | None = Field(
        default=None,
        description="Optional initial seed input before streaming starts.",
    )
    input_mode: InputMode | None = None
    system_instruction: str | None = None
    previous_interaction_id: str | None = None
    store: bool = Field(
        default=False,
        description="Live Interactions typically require store=False.",
    )
    response_modalities: list[ResponseModality] | None = Field(
        default=None,
        description="Optional response modalities (e.g. ['audio'] or ['text', 'audio']).",
    )
    voice: str | None = Field(
        default=None,
        description="Voice name for synthesized speech output (defaults to GEMINI_DEFAULT_VOICE).",
    )
    language: str | None = Field(default=None, description="BCP-47 speech output language code.")
    audio_config: LiveAudioConfigInput | None = None
    proactivity_config: LiveProactivityConfigInput | None = None
    thinking_level: ThinkingLevel | None = "low"
    tools: list[dict[str, Any]] | None = None
    issue_auth_token: bool = Field(
        default=True,
        description="Whether to mint an ephemeral interaction-scoped auth token.",
    )
    auth_token_ttl_seconds: int | None = Field(default=None, ge=60, le=86400)


class LiveSessionResponse(BaseModel):
    """Details returned after initializing a Live Interaction session."""

    interaction_id: str
    status: str | None = None
    model: str | None = None
    websocket_path: str
    auth_token: str | None = None
    auth_token_expires_at: datetime | None = None


class CreateAuthTokenRequest(BaseModel):
    """Payload to mint an ephemeral auth token for an existing live interaction."""

    ttl_seconds: int | None = Field(default=None, ge=60, le=86400)


class AuthTokenResponse(BaseModel):
    """Ephemeral auth token scoped to a live interaction."""

    interaction_id: str
    auth_token: str
    expires_at: datetime | None = None


class LiveTextClientMessage(BaseModel):
    """Send a text turn over the live WebSocket."""

    type: Literal["text"]
    text: str = Field(min_length=1)


class LiveAudioInputClientMessage(BaseModel):
    """Send an atomic audio input content event."""

    type: Literal["audio"]
    data: str = Field(min_length=1, description="Base64-encoded audio payload.")
    mime_type: str = "audio/pcm"


class LiveAudioStreamClientMessage(BaseModel):
    """Append a base64-encoded PCM chunk to the live input audio stream."""

    type: Literal["audio_stream"]
    data: str = Field(min_length=1, description="Base64-encoded PCM audio chunk.")


class LiveAudioStreamStopClientMessage(BaseModel):
    """Signal a temporary microphone mute/pause."""

    type: Literal["audio_stream_stop"]


class LiveAudioActivityStartClientMessage(BaseModel):
    """Mark start of user speech in manual-VAD mode."""

    type: Literal["audio_activity_start"]


class LiveAudioActivityEndClientMessage(BaseModel):
    """Mark end of user speech in manual-VAD mode."""

    type: Literal["audio_activity_end"]


class LiveVideoStreamClientMessage(BaseModel):
    """Append a base64-encoded video/image frame (e.g. 1 FPS JPEG)."""

    type: Literal["video"]
    data: str = Field(min_length=1, description="Base64-encoded frame data.")
    mime_type: str = "image/jpeg"
    stream_id: str | None = None


class LiveFunctionResultClientMessage(BaseModel):
    """Return the result of a client-side function invocation."""

    type: Literal["function_result"]
    call_id: str = Field(min_length=1)
    name: str | None = None
    result: Any = None
    is_error: bool = False


class LiveConfigUpdateClientMessage(BaseModel):
    """Dynamically update live interaction tools or instructions mid-session."""

    type: Literal["config_update"]
    tools: list[dict[str, Any]] | None = None
    system_instruction: str | None = None


class LiveCompleteClientMessage(BaseModel):
    """Request graceful completion of the live interaction."""

    type: Literal["complete"]


class LiveCancelClientMessage(BaseModel):
    """Abort/cancel the live interaction on the server."""

    type: Literal["cancel"]


class LiveRawClientMessage(BaseModel):
    """Pass through a raw Live Interactions ClientEvent JSON object."""

    type: Literal["raw"]
    payload: dict[str, Any]


LiveClientMessage = Annotated[
    LiveTextClientMessage
    | LiveAudioInputClientMessage
    | LiveAudioStreamClientMessage
    | LiveAudioStreamStopClientMessage
    | LiveAudioActivityStartClientMessage
    | LiveAudioActivityEndClientMessage
    | LiveVideoStreamClientMessage
    | LiveFunctionResultClientMessage
    | LiveConfigUpdateClientMessage
    | LiveCompleteClientMessage
    | LiveCancelClientMessage
    | LiveRawClientMessage,
    Field(discriminator="type"),
]

LiveClientMessageAdapter: TypeAdapter[LiveClientMessage] = TypeAdapter(LiveClientMessage)
