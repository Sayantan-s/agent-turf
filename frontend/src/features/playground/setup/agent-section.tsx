import { toast } from "@/components/motion/animated-toast-stack";
import { Tabs, TabsList, TabsTrigger } from "@/components/motion/tabs";
import { Field, SetupSection } from "@/components/field";
import { AgentNameField } from "@/features/agent/agent-name-field";
import { useConfig } from "@/features/config/config-context";
import { type AgentGender, DEFAULT_VOICE, voiceGender } from "@/features/config/options";

const GENDER_HINT: Record<AgentGender, string> = {
  female: "Hindi verbs in the feminine: “मैं बोल रही हूँ”.",
  male: "Hindi verbs in the masculine: “मैं बोल रहा हूँ”.",
};

/** Who picks up: a name, and the grammatical gender Hindi needs for every first-person verb. */
export function AgentSection({ disabled }: { disabled: boolean }) {
  const { state, actions } = useConfig();

  const changeGender = (gender: AgentGender) => {
    if (gender === state.agentGender) return;
    const current = voiceGender(state.voice);
    if (current && current !== gender) {
      const voice = DEFAULT_VOICE[gender];
      actions.patch({ agentGender: gender, voice });
      toast(`Voice switched to ${voice}`, { description: `${state.voice} is a ${current} voice. Pick another under Voice & model.` });
    } else {
      actions.update("agentGender", gender);
    }
  };

  return (
    <SetupSection title="Agent">
      <AgentNameField disabled={disabled} />
      <Field label="Speaks as" hint={GENDER_HINT[state.agentGender]}>
        <Tabs<AgentGender> variant="segment" value={state.agentGender} onValueChange={changeGender} className="w-full">
          <TabsList className="w-full [&>*]:flex-1">
            <TabsTrigger value="female">Female</TabsTrigger>
            <TabsTrigger value="male">Male</TabsTrigger>
          </TabsList>
        </Tabs>
      </Field>
    </SetupSection>
  );
}
