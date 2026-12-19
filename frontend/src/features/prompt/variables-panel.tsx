import { Braces, ChevronRight, Plus, Search } from "lucide-react";
import { memo, useDeferredValue, useMemo, useState } from "react";
import { toast } from "@/components/motion/animated-toast-stack";
import { useContextData } from "@/features/context/context-data-context";
import { cn } from "@/lib/utils";
import { usePrompt, type VariableEntry } from "./prompt-context";
import { type DataNode, matchScore } from "./template";

type Insert = (path: string) => void;

const SEARCH_LIMIT = 120;

async function copyVariable(path: string) {
  try {
    await navigator.clipboard.writeText(`{{${path}}}`);
    toast(`Copied {{${path}}}`);
  } catch {
    toast.error("Couldn't copy to the clipboard");
  }
}

/**
 * Everything a template can reference: the built-ins, then the context JSON as a tree.
 * Clicking a field inserts it at the caret; with no editor open it copies `{{path}}`.
 */
export function VariablesPanel({ onInsert }: { onInsert: Insert | null }) {
  const { meta } = usePrompt();
  const context = useContextData();
  const [query, setQuery] = useState("");
  const deferredQuery = useDeferredValue(query);
  const insert: Insert = onInsert ?? ((path) => void copyVariable(path));

  const builtins = meta.catalog.filter((entry) => entry.builtin);
  const matches = useMemo(() => {
    if (!deferredQuery.trim()) return null;
    return meta.catalog
      .filter((entry) => !entry.builtin)
      .map((entry) => ({ entry, score: matchScore(entry.path, deferredQuery) }))
      .filter(({ score }) => score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, SEARCH_LIMIT)
      .map(({ entry }) => entry);
  }, [meta.catalog, deferredQuery]);

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex flex-col gap-3 border-b border-border px-4 py-3">
        <div className="flex items-baseline justify-between gap-3">
          <h3 className="text-[13px] font-medium">Variables</h3>
          <span className="text-[11px] text-muted-foreground">
            {onInsert ? "Click to insert · or type {{" : "Click to copy"}
          </span>
        </div>
        <label className="relative block">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Filter fields"
            aria-label="Filter variables"
            className="h-8 w-full rounded-full border border-border bg-card pr-3 pl-8 text-[13px] text-foreground outline-none transition-[border-color] duration-[120ms] placeholder:text-muted-foreground/70 hover:border-foreground/15 focus-visible:border-accent/60"
          />
        </label>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-2 py-3">
        <Group title="Built-in">
          {builtins.map((entry) => (
            <FlatRow key={entry.path} entry={entry} onInsert={insert} />
          ))}
        </Group>

        <Group title="Context">
          {meta.tree.length === 0 ? (
            <p className="px-2 py-2 text-xs leading-relaxed text-muted-foreground">
              {context.meta.error ??
                (context.state.sample.status === "loading" ? "Loading the sample…" : "No fields in this context.")}
            </p>
          ) : matches ? (
            matches.length ? (
              matches.map((entry) => <FlatRow key={entry.path} entry={entry} onInsert={insert} />)
            ) : (
              <p className="px-2 py-2 text-xs text-muted-foreground">No field matches “{deferredQuery}”.</p>
            )
          ) : (
            <Tree nodes={meta.tree} onInsert={insert} />
          )}
        </Group>
      </div>
    </div>
  );
}

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mb-4 flex flex-col">
      <h4 className="px-2 pb-1 text-[11px] font-medium tracking-[0.08em] text-muted-foreground uppercase">{title}</h4>
      {children}
    </section>
  );
}

const ROW = "group flex w-full min-w-0 items-center gap-2 rounded-lg px-2 py-1 text-left outline-none transition-colors duration-[120ms] hover:bg-foreground/[0.05] focus-visible:bg-foreground/[0.07]";

function FlatRow({ entry, onInsert }: { entry: VariableEntry; onInsert: Insert }) {
  return (
    <button type="button" onClick={() => onInsert(entry.path)} title={entry.description} className={ROW}>
      <span className="min-w-0 flex-1 truncate font-mono text-[12px] text-foreground/90">{entry.path}</span>
      <span className="max-w-[45%] shrink-0 truncate text-[11px] text-muted-foreground">{entry.preview}</span>
    </button>
  );
}

/** Top level opens by default; deeper levels open on demand. Expanding is instant: it's frequent. */
function Tree({ nodes, onInsert }: { nodes: DataNode[]; onInsert: Insert }) {
  const [open, setOpen] = useState<ReadonlySet<string>>(() => new Set());
  const toggle = (path: string) =>
    setOpen((prev) => {
      const next = new Set(prev);
      if (next.has(path)) next.delete(path);
      else next.add(path);
      return next;
    });
  return (
    <ul role="tree" aria-label="Context fields">
      {nodes.map((node) => (
        <TreeItem key={node.path} node={node} depth={0} open={open} toggle={toggle} onInsert={onInsert} />
      ))}
    </ul>
  );
}

const TreeItem = memo(function TreeItem({
  node,
  depth,
  open,
  toggle,
  onInsert,
}: {
  node: DataNode;
  depth: number;
  open: ReadonlySet<string>;
  toggle: (path: string) => void;
  onInsert: Insert;
}) {
  const branch = Boolean(node.children);
  const expanded = branch && open.has(node.path);
  const indent = { paddingLeft: 8 + depth * 14 };

  return (
    <li role="treeitem" aria-expanded={branch ? expanded : undefined} aria-selected={false}>
      <div className="relative flex items-center">
        <button
          type="button"
          onClick={() => (branch ? toggle(node.path) : onInsert(node.path))}
          title={branch ? undefined : `Insert {{${node.path}}}`}
          style={indent}
          className={cn(ROW, branch && "pr-9")}
        >
          {branch ? (
            <ChevronRight
              className={cn("size-3 shrink-0 text-muted-foreground transition-transform duration-[120ms]", expanded && "rotate-90")}
              aria-hidden
            />
          ) : (
            <span className="w-3 shrink-0" aria-hidden />
          )}
          <span className={cn("min-w-0 flex-1 truncate font-mono text-[12px]", branch ? "text-foreground/80" : "text-foreground/90")}>
            {node.key}
          </span>
          <span className="max-w-[45%] shrink-0 truncate text-[11px] text-muted-foreground">{node.preview}</span>
        </button>
        {branch ? (
          <button
            type="button"
            onClick={() => onInsert(node.path)}
            aria-label={`Insert {{${node.path}}} as JSON`}
            title="Insert the whole object as JSON"
            className="absolute right-1 grid size-6 place-items-center rounded-md text-muted-foreground opacity-0 transition-[opacity,color] duration-[120ms] group-hover:opacity-100 hover:text-foreground focus-visible:opacity-100 [div:hover>&]:opacity-100"
          >
            {node.kind === "array" ? <Plus className="size-3.5" aria-hidden /> : <Braces className="size-3.5" aria-hidden />}
          </button>
        ) : null}
      </div>
      {expanded ? (
        <ul role="group">
          {node.children?.map((child) => (
            <TreeItem key={child.path} node={child} depth={depth + 1} open={open} toggle={toggle} onInsert={onInsert} />
          ))}
          {node.hidden ? (
            <li className="py-1 text-[11px] text-muted-foreground" style={{ paddingLeft: 30 + (depth + 1) * 14 }}>
              +{node.hidden} more · reference them by index
            </li>
          ) : null}
        </ul>
      ) : null}
    </li>
  );
});
