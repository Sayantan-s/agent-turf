import { queryOptions, useQuery } from "@tanstack/react-query";
import { getTemplate, listTemplates } from "@/lib/api";
import { queryKeys } from "@/lib/query-client";

/** Seeds don't change while the server runs, so both stay fresh for the session. */
export const templatesQuery = queryOptions({
  queryKey: queryKeys.templates,
  queryFn: listTemplates,
  staleTime: Infinity,
});

export const templateQuery = (id: string) =>
  queryOptions({
    queryKey: queryKeys.template(id),
    queryFn: () => getTemplate(id),
    staleTime: Infinity,
  });

export const useTemplates = () => useQuery(templatesQuery);

export function useTemplate(id: string | null) {
  return useQuery({ ...templateQuery(id ?? ""), enabled: id !== null });
}
