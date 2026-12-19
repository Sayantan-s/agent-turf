import { lazy, Suspense, useState } from "react";
import { usePrompt } from "./prompt-context";
import { loadPromptStudio } from "./studio-loader";

const PromptStudio = lazy(() => loadPromptStudio().then((module) => ({ default: module.PromptStudio })));

/** Mounts the studio on first open and keeps it mounted, so its exit can animate. */
export function LazyPromptStudio() {
  const { state } = usePrompt();
  const [mounted, setMounted] = useState(false);
  if (state.studioOpen && !mounted) setMounted(true);
  return mounted ? (
    <Suspense fallback={null}>
      <PromptStudio />
    </Suspense>
  ) : null;
}
