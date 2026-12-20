import { Braces, ChevronRight, Plus, Search } from "lucide-react";
import { memo, useDeferredValue, useEffect, useMemo, useState } from "react";
import { useContextData } from "@/features/context/context-data-context";
import { cn } from "@/lib/utils";
import { usePrompt, type VariableEntry } from "./prompt-context";
import { type DataNode, matchScore } from "./template";

type Insert = (path: string) => void;

const SEARCH_LIMIT = 120;

const COPIED_MS = 1600;

/** Copies `{{path}}` and reports the outcome for a moment. Shown in the panel: a toast would cover the studio's tabs. */
function useCopyVariable() {
  const [copied, setCopied] = useState<{ path: string; ok: boolean } | null>(null);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(null), COPIED_MS);
    return () => clearTimeout(timer);
  }, [copied]);
  const copy = async (path: string) => {
    try {
      await navigator.clipboard.writeText(`{{${path}}}`);
      setCopied({ path, ok: true });
    } catch {
      setCopied({ path, ok: false });
    }
  };
  return { copied, copy };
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
  const { copied, copy } = useCopyVariable();
  const insert: Insert = onInsert ?? ((path) => void copy(path));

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
      <div className="flex h-16 shrink-0 items-center border-b border-border px-4">
        <label className="relative block w-full">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Filter variables"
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

      <p className="flex h-15 shrink-0 items-center border-t border-border px-4 text-xs text-muted-foreground" aria-live="polite">
        <span className="truncate">
          {onInsert ? (
            "Click to insert, or type {{ in the text"
          ) : copied && !copied.ok ? (
            <span className="text-hangup">Couldn&apos;t copy to the clipboard</span>
          ) : copied ? (
            <>
              Copied <code className="font-mono text-foreground/90">{`{{${copied.path}}}`}</code>
            </>
          ) : (
            "Click to copy"
          )}
        </span>
      </p>
    </div>
  );
}

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mb-4 flex flex-col">
      <h4 className="px-2 pb-1 text-xs font-medium text-muted-foreground">{title}</h4>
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

/** Top-level branches start open, deeper ones closed. Expanding is instant: it's frequent. */
function Tree({ nodes, onInsert }: { nodes: DataNode[]; onInsert: Insert }) {
  // Paths flipped from their default, so a tree that loads late still starts open.
  const [toggled, setToggled] = useState<ReadonlySet<string>>(() => new Set());
  const toggle = (path: string) =>
    setToggled((prev) => {
      const next = new Set(prev);
      if (next.has(path)) next.delete(path);
      else next.add(path);
      return next;
    });
  return (
    <ul role="tree" aria-label="Context fields">
      {nodes.map((node) => (
        <TreeItem key={node.path} node={node} depth={0} toggled={toggled} toggle={toggle} onInsert={onInsert} />
      ))}
    </ul>
  );
}

const TreeItem = memo(function TreeItem({
  node,
  depth,
  toggled,
  toggle,
  onInsert,
}: {
  node: DataNode;
  depth: number;
  toggled: ReadonlySet<string>;
  toggle: (path: string) => void;
  onInsert: Insert;
}) {
  const branch = Boolean(node.children);
  const expanded = branch && toggled.has(node.path) !== (depth === 0);
  const indent = { paddingLeft: 8 + depth * 14 };

  return (
    <li role="treeitem" aria-expanded={branch ? expanded : undefined} aria-selected={false}>
      <div className="group/row relative flex items-center">
        <button
          type="button"
          onClick={() => (branch ? toggle(node.path) : onInsert(node.path))}
          title={branch ? undefined : `Insert {{${node.path}}}`}
          style={indent}
          className={ROW}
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
          {/* On a branch the count gives way to the insert button in the same spot. */}
          <span
            className={cn(
              "max-w-[45%] shrink-0 truncate text-[11px] text-muted-foreground tabular-nums",
              branch && "group-focus-within/row:opacity-0 group-hover/row:opacity-0",
            )}
          >
            {node.preview}
          </span>
        </button>
        {branch ? (
          <button
            type="button"
            onClick={() => onInsert(node.path)}
            aria-label={`Insert {{${node.path}}} as JSON`}
            title="Insert the whole object as JSON"
            className="absolute right-1 grid size-6 place-items-center rounded-md text-muted-foreground opacity-0 transition-colors duration-[120ms] group-focus-within/row:opacity-100 group-hover/row:opacity-100 hover:text-foreground"
          >
            {node.kind === "array" ? <Plus className="size-3.5" aria-hidden /> : <Braces className="size-3.5" aria-hidden />}
          </button>
        ) : null}
      </div>
      {expanded ? (
        <ul role="group">
          {node.children?.map((child) => (
            <TreeItem key={child.path} node={child} depth={depth + 1} toggled={toggled} toggle={toggle} onInsert={onInsert} />
          ))}
          {node.hidden ? (
            <li className="py-1 text-[11px] text-muted-foreground" style={{ paddingLeft: 30 + (depth + 1) * 14 }}>
              {node.hidden} more, reachable by index
            </li>
          ) : null}
        </ul>
      ) : null}
    </li>
  );
});
