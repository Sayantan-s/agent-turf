// The studio's body carries the editor (ProseMirror + TipTap); load it only once someone opens it.
export const loadStudioBody = () => import("./studio-body");

/** Warm the chunk on hover or focus, so the editor is there when the drawer lands. */
export const preloadPromptStudio = () => void loadStudioBody();
