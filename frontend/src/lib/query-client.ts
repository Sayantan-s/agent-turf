import { QueryClient } from "@tanstack/react-query";

export const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: 1, refetchOnWindowFocus: false } },
});

export const queryKeys = {
  templates: ["templates"] as const,
  template: (id: string) => ["templates", id] as const,
  health: ["health"] as const,
};
