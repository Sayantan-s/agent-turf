/** What the `{{` autocomplete needs from the editor while it is open. */
export interface SuggestionSession {
  query: string;
  clientRect: (() => DOMRect | null) | null;
  /** Replaces the typed `{{query` with a variable. */
  insert: (path: string) => void;
}

type KeyHandler = (event: KeyboardEvent) => boolean;

/**
 * Bridges the ProseMirror suggestion plugin and the React menu: the plugin writes the
 * session here, the menu reads it with `useSyncExternalStore` and answers its key presses.
 */
export function createSuggestionStore() {
  let session: SuggestionSession | null = null;
  let keyHandler: KeyHandler | null = null;
  const listeners = new Set<() => void>();

  return {
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    get: () => session,
    set(next: SuggestionSession | null) {
      session = next;
      listeners.forEach((listener) => listener());
    },
    setKeyHandler(handler: KeyHandler | null) {
      keyHandler = handler;
    },
    keyDown: (event: KeyboardEvent) => keyHandler?.(event) ?? false,
  };
}

export type SuggestionStore = ReturnType<typeof createSuggestionStore>;
