import { Lock } from "lucide-react";
import { Input } from "@/components/motion/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/motion/select";
import { Switch } from "@/components/motion/switch";
import { Tabs, TabsList, TabsTrigger } from "@/components/motion/tabs";
import { isInCall } from "@/features/call/call-reducer";
import { useCall } from "@/features/call/call-context";
import type { TransportKind } from "@/features/call/transports/types";
import { Field, SetupSection, ToggleRow } from "@/components/field";
import { useDraftStore } from "@/features/agent/draft-store";
import { useDraftField } from "@/features/agent/use-agent-draft";
import { useCallerNameError, usePrefsStore } from "@/features/playground/prefs-store";
import {
  LANGUAGE_OPTIONS,
  MODEL_OPTIONS,
  THINKING_OPTIONS,
  type ThinkingLevel,
  VOICE_GENDER,
  VOICE_OPTIONS,
} from "@/features/agent/options";
import { AgentSection } from "./agent-section";
import { HighlightsSection } from "./highlights-section";
import { PromptsSection } from "./prompts-section";
import { TemplatePicker } from "./template-picker";

const TRANSPORT_HINT: Record<TransportKind, string> = {
  webrtc: "Browser talks to Gemini directly with a short-lived token. Lowest latency.",
  websocket: "Audio is relayed through the FastAPI bridge as raw PCM. Useful for debugging.",
};

export function SetupPanel() {
  const { status } = useCall();
  const locked = isInCall(status);

  return (
    <div className="flex h-full flex-col">
      <header className="flex h-14 shrink-0 items-center justify-between gap-3 border-b border-border px-5">
        <h2 className="text-sm font-medium">Agent setup</h2>
        {locked ? (
          <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
            <Lock className="size-3" aria-hidden />
            Locked during the call
          </span>
        ) : null}
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto">
        <fieldset disabled={locked} className="transition-opacity duration-200 disabled:opacity-60 [&>section]:border-t-0">
          <TemplatePicker disabled={locked} />
          <AgentSection disabled={locked} />
        </fieldset>
        {/* Prompts stay openable during a call, read-only, so you can check what the agent was told. */}
        <PromptsSection />
        <fieldset disabled={locked} className="transition-opacity duration-200 disabled:opacity-60">
          <HighlightsSection disabled={locked} />
          <CallerSection />
          <VoiceSection disabled={locked} />
          <LineSection disabled={locked} />
        </fieldset>
      </div>
      <footer className="group shrink-0 border-t border-border px-5 py-3 text-[11px] tracking-wide text-muted-foreground/75">
        made with{" "}
        <span
          aria-label="love"
          className="inline-block text-accent transition-transform duration-[160ms] ease-out [@media(hover:hover)_and_(pointer:fine)]:group-hover:scale-115 motion-reduce:transition-none"
        >
          ❤︎
        </span>{" "}
        by sayantan.
      </footer>
    </div>
  );
}

function CallerSection() {
  const callerName = usePrefsStore((state) => state.callerName);
  const setPref = usePrefsStore((state) => state.set);
  const error = useCallerNameError();
  return (
    <SetupSection title="Caller">
      <Input
        label="Name the agent verifies"
        value={callerName}
        onChange={(value) => setPref("callerName", value)}
        error={error ?? undefined}
        classNames={{ label: "px-0 text-[13px] font-normal text-foreground/85" }}
        autoComplete="off"
        spellCheck={false}
      />
    </SetupSection>
  );
}

function SettingSelect<T extends string>({
  label,
  value,
  onChange,
  options,
  disabled,
}: {
  label: string;
  value: T;
  onChange: (value: T) => void;
  options: readonly { value: T; label: string }[];
  disabled: boolean;
}) {
  return (
    <Field label={label}>
      <Select value={value} onValueChange={(next) => onChange(next as T)} disabled={disabled}>
        <SelectTrigger>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {options.map((option) => (
            <SelectItem key={option.value} value={option.value}>
              {option.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </Field>
  );
}

const VOICE_SELECT = VOICE_OPTIONS.map((voice) => ({ value: voice, label: `${voice} · ${VOICE_GENDER[voice]}` }));
const THINKING_SELECT = THINKING_OPTIONS.map((level) => ({ value: level, label: level }));

function VoiceSection({ disabled }: { disabled: boolean }) {
  const model = useDraftField("model") ?? "";
  const voice = useDraftField("voice") ?? "";
  const language = useDraftField("language") ?? "";
  const thinking = useDraftField("thinking_level") ?? "minimal";
  const update = useDraftStore((state) => state.update);
  return (
    <SetupSection title="Voice & model">
      <SettingSelect
        label="Model"
        value={model}
        onChange={(value) => update("model", value)}
        options={MODEL_OPTIONS}
        disabled={disabled}
      />
      <div className="grid grid-cols-2 gap-3">
        <SettingSelect
          label="Voice"
          value={voice}
          onChange={(value) => update("voice", value)}
          options={VOICE_SELECT}
          disabled={disabled}
        />
        <SettingSelect
          label="Language"
          value={language}
          onChange={(value) => update("language", value)}
          options={LANGUAGE_OPTIONS}
          disabled={disabled}
        />
      </div>
      <SettingSelect<ThinkingLevel>
        label="Thinking level"
        value={thinking}
        onChange={(value) => update("thinking_level", value)}
        options={THINKING_SELECT}
        disabled={disabled}
      />
    </SetupSection>
  );
}

function LineSection({ disabled }: { disabled: boolean }) {
  const transport = usePrefsStore((state) => state.transport);
  const ringback = usePrefsStore((state) => state.ringback);
  const setPref = usePrefsStore((state) => state.set);
  const proactive = useDraftField("proactive_audio") ?? false;
  const autoEnd = useDraftField("auto_end_call") ?? true;
  const update = useDraftStore((state) => state.update);
  return (
    <SetupSection title="Line">
      <Field label="Transport" hint={TRANSPORT_HINT[transport]}>
        <Tabs<TransportKind>
          variant="segment"
          value={transport}
          onValueChange={(value) => setPref("transport", value)}
          className="w-full"
        >
          <TabsList className="w-full [&>*]:flex-1">
            <TabsTrigger value="webrtc">WebRTC</TabsTrigger>
            <TabsTrigger value="websocket">WebSocket relay</TabsTrigger>
          </TabsList>
        </Tabs>
      </Field>
      <ToggleRow
        title="Proactive audio"
        description="Let the model decide when to speak instead of replying to every sound."
      >
        <Switch
          ariaLabel="Proactive audio"
          checked={proactive}
          onCheckedChange={(checked) => update("proactive_audio", checked)}
          disabled={disabled}
        />
      </ToggleRow>
      <ToggleRow title="Ringback tone" description="Play a ringing tone while the line connects.">
        <Switch
          ariaLabel="Ringback tone"
          checked={ringback}
          onCheckedChange={(checked) => setPref("ringback", checked)}
          disabled={disabled}
        />
      </ToggleRow>
      <ToggleRow
        title="End call automatically"
        description="The agent hangs up after saying goodbye. Works with any prompt."
      >
        <Switch
          ariaLabel="End call automatically"
          checked={autoEnd}
          onCheckedChange={(checked) => update("auto_end_call", checked)}
          disabled={disabled}
        />
      </ToggleRow>
    </SetupSection>
  );
}
