import { useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { cn } from "@/lib/utils";
import type { VariableEntry } from "../prompt-context";
import { matchScore } from "../template";
import type { SuggestionStore } from "./suggestion-store";

const MAX_ROWS = 40;
const MENU_WIDTH = 360;
const MENU_MAX_HEIGHT = 320;
const GAP = 6;

function rank(catalog: readonly VariableEntry[], query: string): VariableEntry[] {
  const scored: { entry: VariableEntry; score: number; order: number }[] = [];
  catalog.forEach((entry, order) => {
    const score = matchScore(entry.path, query);
    if (score > 0) scored.push({ entry, score: score + (entry.builtin ? 0.5 : 0), order });
  });
  return scored
    .sort((a, b) => b.score - a.score || a.order - b.order)
    .slice(0, MAX_ROWS)
    .map(({ entry }) => entry);
}

type Placement = { left: number; top?: number; bottom?: number; origin: string };

function place(rect: DOMRect | null): Placement | null {
  if (!rect) return null;
  const left = Math.max(8, Math.min(rect.left, window.innerWidth - MENU_WIDTH - 8));
  const below = window.innerHeight - rect.bottom;
  return below >= MENU_MAX_HEIGHT + GAP || below >= rect.top
    ? { left, top: rect.bottom + GAP, origin: "top left" }
    : { left, bottom: window.innerHeight - rect.top + GAP, origin: "bottom left" };
}

/**
 * The `{{` menu. It opens from typing, so it appears without animation, and it never
 * takes focus: the caret stays in the editor while arrows move the highlight here.
 */
export function SuggestionMenu({ store, catalog }: { store: SuggestionStore; catalog: readonly VariableEntry[] }) {
  const session = useSyncExternalStore(store.subscribe, store.get, store.get);
  const query = session?.query ?? "";
  const items = useMemo(() => (session ? rank(catalog, query) : []), [session, catalog, query]);

  const [cursor, setCursor] = useState({ query: "", index: 0 });
  // A new query starts at the best match.
  const activeIndex = cursor.query === query ? Math.min(cursor.index, Math.max(0, items.length - 1)) : 0;
  const listRef = useRef<HTMLUListElement>(null);

  const [placement, setPlacement] = useState<Placement | null>(null);
  useLayoutEffect(() => {
    if (!session) return;
    const update = () => setPlacement(place(session.clientRect?.() ?? null));
    update();
    window.addEventListener("scroll", update, true);
    window.addEventListener("resize", update);
    return () => {
      window.removeEventListener("scroll", update, true);
      window.removeEventListener("resize", update);
    };
  }, [session]);

  // Answer the editor's key presses with the latest list.
  const latest = useRef({ items, activeIndex, session, query });
  latest.current = { items, activeIndex, session, query };
  useLayoutEffect(() => {
    store.setKeyHandler((event) => {
      const { items: rows, activeIndex: index, session: current, query: q } = latest.current;
      if (!current) return false;
      if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        if (!rows.length) return true;
        const step = event.key === "ArrowDown" ? 1 : -1;
        setCursor({ query: q, index: (index + step + rows.length) % rows.length });
        return true;
      }
      if ((event.key === "Enter" || event.key === "Tab") && rows.length) {
        current.insert(rows[index].path);
        return true;
      }
      return false;
    });
    return () => store.setKeyHandler(null);
  }, [store]);

  useLayoutEffect(() => {
    listRef.current?.querySelector(`[data-index="${activeIndex}"]`)?.scrollIntoView({ block: "nearest" });
  }, [activeIndex]);

  if (!session || !placement) return null;

  return createPortal(
    <div
      role="listbox"
      aria-label="Insert variable"
      onMouseDown={(event) => event.preventDefault()}
      style={{ left: placement.left, top: placement.top, bottom: placement.bottom, width: MENU_WIDTH, transformOrigin: placement.origin }}
      className="fixed z-[70] flex max-h-[320px] flex-col overflow-hidden rounded-2xl border border-border bg-background shadow-[0_12px_32px_-12px_rgb(0_0_0/0.5)]"
    >
      <div className="flex items-center justify-between gap-3 border-b border-border px-3.5 py-2 text-[11px] text-muted-foreground">
        <span>Insert variable</span>
        <span className="truncate font-mono text-foreground/70">{`{{${query}`}</span>
      </div>
      {items.length === 0 ? (
        <p className="px-3.5 py-5 text-center text-xs text-muted-foreground">
          No field matches “{query}”. Keep typing to leave it as text.
        </p>
      ) : (
        <ul ref={listRef} className="min-h-0 flex-1 overflow-y-auto p-1.5">
          {items.map((entry, index) => (
            <li key={entry.path}>
              <div
                role="option"
                aria-selected={index === activeIndex}
                data-index={index}
                onPointerMove={() => index !== activeIndex && setCursor({ query, index })}
                onClick={() => session.insert(entry.path)}
                className={cn(
                  "flex cursor-default items-center gap-3 rounded-lg px-2.5 py-1.5",
                  index === activeIndex && "bg-foreground/[0.07]",
                )}
              >
                <span className="min-w-0 flex-1 truncate font-mono text-[12.5px] text-foreground/90">{entry.path}</span>
                <span className="max-w-[45%] shrink-0 truncate text-[11px] text-muted-foreground">
                  {entry.builtin ? "built-in" : entry.preview}
                </span>
              </div>
            </li>
          ))}
        </ul>
      )}
      <div className="flex gap-3 border-t border-border px-3.5 py-1.5 text-[10.5px] text-muted-foreground/80">
        <span>↑↓ move</span>
        <span>↵ insert</span>
        <span>esc dismiss</span>
      </div>
    </div>,
    document.body,
  );
}
