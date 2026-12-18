import { Lock, RotateCcw } from "lucide-react";
import { useTransition } from "react";
import { toast } from "@/components/motion/animated-toast-stack";
import { Button } from "@/components/motion/button/base";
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
import { useConfig } from "@/features/config/config-context";
import {
  type ContextSource,
  LANGUAGE_OPTIONS,
  MODEL_OPTIONS,
  THINKING_OPTIONS,
  type ThinkingLevel,
  VOICE_OPTIONS,
} from "@/features/config/options";
import { fetchSampleCreditContext } from "@/lib/api";
import { Field, SetupSection, Textarea, ToggleRow } from "./field";

const DEFAULT_GREETING =
  "नमस्ते! मैं आयुषी बोल रही हूँ, आपकी क्रेडिट एक्सपर्ट। … क्या मैं {{user_name}} जी से बात कर रही हूँ?";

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
        ) : (
          <ResetButton />
        )}
      </header>
      <fieldset disabled={locked} className="min-h-0 flex-1 overflow-y-auto transition-opacity duration-200 disabled:opacity-60">
        <CallerSection />
        <VoiceSection disabled={locked} />
        <LineSection disabled={locked} />
        <OpeningSection />
        <ContextSection />
      </fieldset>
    </div>
  );
}

function ResetButton() {
  const { actions } = useConfig();
  return (
    <Button
      variant="ghost"
      size="sm"
      onClick={() => {
        actions.reset();
        toast("Setup reset to defaults");
      }}
    >
      <RotateCcw className="size-3" aria-hidden />
      Reset
    </Button>
  );
}

function CallerSection() {
  const { state, actions, meta } = useConfig();
  return (
    <SetupSection title="Caller">
      <Input
        label="Name the agent verifies"
        value={state.callerName}
        onChange={(value) => actions.update("callerName", value)}
        error={meta.callerNameError ?? undefined}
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

const VOICE_SELECT = VOICE_OPTIONS.map((voice) => ({ value: voice, label: voice }));
const THINKING_SELECT = THINKING_OPTIONS.map((level) => ({ value: level, label: level }));

function VoiceSection({ disabled }: { disabled: boolean }) {
  const { state, actions } = useConfig();
  return (
    <SetupSection title="Voice & model">
      <SettingSelect
        label="Model"
        value={state.model}
        onChange={(value) => actions.update("model", value)}
        options={MODEL_OPTIONS}
        disabled={disabled}
      />
      <div className="grid grid-cols-2 gap-3">
        <SettingSelect
          label="Voice"
          value={state.voice}
          onChange={(value) => actions.update("voice", value)}
          options={VOICE_SELECT}
          disabled={disabled}
        />
        <SettingSelect
          label="Language"
          value={state.language}
          onChange={(value) => actions.update("language", value)}
          options={LANGUAGE_OPTIONS}
          disabled={disabled}
        />
      </div>
      <SettingSelect<ThinkingLevel>
        label="Thinking level"
        value={state.thinkingLevel}
        onChange={(value) => actions.update("thinkingLevel", value)}
        options={THINKING_SELECT}
        disabled={disabled}
      />
    </SetupSection>
  );
}

function LineSection({ disabled }: { disabled: boolean }) {
  const { state, actions } = useConfig();
  return (
    <SetupSection title="Line">
      <Field label="Transport" hint={TRANSPORT_HINT[state.transport]}>
        <Tabs<TransportKind>
          variant="segment"
          value={state.transport}
          onValueChange={(value) => actions.update("transport", value)}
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
          checked={state.proactiveAudio}
          onCheckedChange={(checked) => actions.update("proactiveAudio", checked)}
          disabled={disabled}
        />
      </ToggleRow>
      <ToggleRow title="Ringback tone" description="Play a ringing tone while the line connects.">
        <Switch
          ariaLabel="Ringback tone"
          checked={state.ringback}
          onCheckedChange={(checked) => actions.update("ringback", checked)}
          disabled={disabled}
        />
      </ToggleRow>
    </SetupSection>
  );
}

function OpeningSection() {
  const { state, actions } = useConfig();
  return (
    <SetupSection title="Opening line">
      <Field
        label="What the agent says first"
        htmlFor="opening-line"
        hint={
          <>
            Leave empty for the default greeting. Use <code className="font-mono text-foreground/80">{"{{user_name}}"}</code> for
            the caller&apos;s name.
          </>
        }
      >
        <Textarea
          id="opening-line"
          rows={3}
          value={state.openingLine}
          placeholder={DEFAULT_GREETING}
          onChange={(event) => actions.update("openingLine", event.target.value)}
        />
      </Field>
    </SetupSection>
  );
}

function ContextSection() {
  const { state, actions, meta } = useConfig();
  const [loading, startLoading] = useTransition();

  const loadSample = () => {
    startLoading(async () => {
      try {
        const { credit_context } = await fetchSampleCreditContext();
        actions.update("customContext", JSON.stringify(credit_context, null, 2));
      } catch (error) {
        toast.error("Couldn't load the sample", {
          description: error instanceof Error ? error.message : undefined,
        });
      }
    });
  };

  const custom = state.contextSource === "custom";
  const error = meta.context.ok ? null : meta.context.error;

  return (
    <SetupSection
      title="Credit context"
      aside={
        custom ? (
          <Button variant="ghost" size="sm" onClick={loadSample} disabled={loading}>
            {loading ? "Loading…" : "Load sample"}
          </Button>
        ) : null
      }
    >
      <Tabs<ContextSource>
        variant="segment"
        value={state.contextSource}
        onValueChange={(value) => actions.update("contextSource", value)}
        className="w-full"
      >
        <TabsList className="w-full [&>*]:flex-1">
          <TabsTrigger value="sample">Built-in sample</TabsTrigger>
          <TabsTrigger value="custom">Custom JSON</TabsTrigger>
        </TabsList>
      </Tabs>
      {custom ? (
        <Field label="credit_context" htmlFor="credit-context" error={error}>
          <Textarea
            id="credit-context"
            rows={12}
            spellCheck={false}
            invalid={Boolean(error)}
            value={state.customContext}
            placeholder='{ "data": { "credit_report_v3": { … } } }'
            onChange={(event) => actions.update("customContext", event.target.value)}
            className="font-mono text-xs"
          />
        </Field>
      ) : (
        <p className="text-xs leading-relaxed text-muted-foreground">
          Uses the demo bureau report bundled with the backend. Switch to Custom JSON to test your own
          payload.
        </p>
      )}
    </SetupSection>
  );
}
