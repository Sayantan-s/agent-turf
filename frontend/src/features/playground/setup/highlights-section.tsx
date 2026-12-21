import { Plus, X } from "lucide-react";
import { useId, useMemo } from "react";
import { Button } from "@/components/motion/button/base";
import { Input } from "@/components/motion/input";
import { SetupSection } from "@/components/field";
import { useDraftStore } from "@/features/agent/draft-store";
import { useDraftField } from "@/features/agent/use-agent-draft";
import { useContextData } from "@/features/context/context-data-context";
import { buildDataTree, flattenTree } from "@/features/prompt/template";
import type { Highlight } from "@/types/agents";

const MAX_HIGHLIGHTS = 12;
const EMPTY: Highlight[] = [];
const FIELD = { field: "h-9", input: "text-[12.5px]" };

/** Values from the context to show in the inspector while a call runs. */
export function HighlightsSection({ disabled }: { disabled: boolean }) {
  const highlights = useDraftField("highlights") ?? EMPTY;
  const update = useDraftStore((state) => state.update);
  const listId = useId();

  const set = (next: Highlight[]) => update("highlights", next);
  const full = highlights.length >= MAX_HIGHLIGHTS;

  return (
    <SetupSection
      title="Highlights"
      aside={
        <Button
          variant="ghost"
          size="sm"
          disabled={disabled || full}
          title={full ? `Up to ${MAX_HIGHLIGHTS} highlights` : undefined}
          onClick={() => set([...highlights, { label: "", path: "" }])}
        >
          <Plus className="size-3" aria-hidden />
          Add
        </Button>
      }
    >
      {highlights.length === 0 ? (
        <p className="text-xs leading-relaxed text-muted-foreground">
          Pick values from the context to show in the inspector during a call.
        </p>
      ) : (
        <ul className="flex flex-col gap-2">
          {highlights.map((highlight, index) => (
            <HighlightRowEditor
              // Rows have no ids of their own; position is stable while editing in place.
              key={index}
              highlight={highlight}
              listId={listId}
              disabled={disabled}
              onChange={(next) => set(highlights.map((item, i) => (i === index ? next : item)))}
              onRemove={() => set(highlights.filter((_, i) => i !== index))}
            />
          ))}
        </ul>
      )}
      <PathSuggestions id={listId} />
    </SetupSection>
  );
}

function HighlightRowEditor({
  highlight,
  listId,
  disabled,
  onChange,
  onRemove,
}: {
  highlight: Highlight;
  listId: string;
  disabled: boolean;
  onChange: (highlight: Highlight) => void;
  onRemove: () => void;
}) {
  return (
    <li className="flex items-center gap-2">
      <Input
        value={highlight.label}
        onChange={(label) => onChange({ ...highlight, label })}
        placeholder="Label"
        aria-label="Highlight label"
        maxLength={40}
        disabled={disabled}
        autoComplete="off"
        className="w-[38%] shrink-0"
        classNames={FIELD}
      />
      <Input
        value={highlight.path}
        onChange={(path) => onChange({ ...highlight, path })}
        placeholder="data.path"
        aria-label={`${highlight.label || "Highlight"} path`}
        list={listId}
        disabled={disabled}
        spellCheck={false}
        autoComplete="off"
        className="min-w-0 flex-1"
        classNames={{ ...FIELD, input: "font-mono text-[12px]" }}
      />
      <button
        type="button"
        onClick={onRemove}
        disabled={disabled}
        aria-label={`Remove ${highlight.label || "highlight"}`}
        className="grid size-8 shrink-0 place-items-center rounded-full text-muted-foreground transition-colors duration-[120ms] hover:bg-foreground/[0.06] hover:text-foreground disabled:pointer-events-none"
      >
        <X className="size-3.5" aria-hidden />
      </button>
    </li>
  );
}

/** Every path in the current context, leaves and containers, offered by the path inputs. */
function PathSuggestions({ id }: { id: string }) {
  const { meta } = useContextData();
  const paths = useMemo(() => flattenTree(buildDataTree(meta.data)).map((node) => node.path), [meta.data]);
  return (
    <datalist id={id}>
      {paths.map((path) => (
        <option key={path} value={path} />
      ))}
    </datalist>
  );
}
