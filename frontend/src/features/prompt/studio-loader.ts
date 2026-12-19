// The studio carries the editor (ProseMirror + TipTap); load it only once someone opens it.
export const loadPromptStudio = () => import("./prompt-studio");

/** Warm the chunk on hover or focus, so the first open slides in without a wait. */
export const preloadPromptStudio = () => void loadPromptStudio();
