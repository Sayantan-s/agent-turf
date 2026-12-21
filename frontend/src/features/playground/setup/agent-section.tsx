import { toast } from "@/components/motion/animated-toast-stack";
import { Input } from "@/components/motion/input";
import { Tabs, TabsList, TabsTrigger } from "@/components/motion/tabs";
import { Field, SetupSection } from "@/components/field";
import { useDraftStore } from "@/features/agent/draft-store";
import { type AgentGender, DEFAULT_VOICE, voiceGender } from "@/features/agent/options";
import { useAgentNameError, useDraftActions, useDraftField } from "@/features/agent/use-agent-draft";

const DESCRIPTION_MAX = 140;

const GENDER_HINT: Record<AgentGender, string> = {
  female: "Hindi verbs in the feminine: “मैं बोल रही हूँ”.",
  male: "Hindi verbs in the masculine: “मैं बोल रहा हूँ”.",
};

const FIELD_LABEL = { label: "px-0 text-[13px] font-normal text-foreground/85" };

/** Who picks up: a name, a one-line role, and the grammatical gender Hindi needs. */
export function AgentSection({ disabled }: { disabled: boolean }) {
  const name = useDraftField("name") ?? "";
  const description = useDraftField("description") ?? "";
  const gender = useDraftField("gender") ?? "female";
  const nameError = useAgentNameError();
  const update = useDraftStore((state) => state.update);
  const { setGender } = useDraftActions();

  const changeGender = (next: AgentGender) => {
    if (next === gender) return;
    const voice = useDraftStore.getState().draft?.voice ?? "";
    const current = voiceGender(voice);
    setGender(next);
    if (current && current !== next) {
      toast(`Voice switched to ${DEFAULT_VOICE[next]}`, {
        description: `${voice} is a ${current} voice. Pick another under Voice & model.`,
      });
    }
  };

  return (
    <SetupSection title="Agent">
      <Input
        label="Name"
        value={name}
        onChange={(value) => update("name", value)}
        error={nameError ?? undefined}
        disabled={disabled}
        classNames={FIELD_LABEL}
        autoComplete="off"
        spellCheck={false}
      />
      <Input
        label="Role"
        value={description}
        onChange={(value) => update("description", value)}
        error={description.length > DESCRIPTION_MAX ? `Keep it under ${DESCRIPTION_MAX} characters.` : undefined}
        disabled={disabled}
        classNames={FIELD_LABEL}
        autoComplete="off"
      />
      <Field label="Speaks as" hint={GENDER_HINT[gender]}>
        <Tabs<AgentGender> variant="segment" value={gender} onValueChange={changeGender} className="w-full">
          <TabsList className="w-full [&>*]:flex-1">
            <TabsTrigger value="female">Female</TabsTrigger>
            <TabsTrigger value="male">Male</TabsTrigger>
          </TabsList>
        </Tabs>
      </Field>
    </SetupSection>
  );
}
