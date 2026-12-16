import { useCallback, useMemo } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { videosService } from "@/services/videos.service";
import type { ID } from "@/types/api";

export const LATER_KEY = ["videos", "later"] as const;

export function useLater() {
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: LATER_KEY,
    queryFn: () => videosService.later(),
    staleTime: 30_000,
    retry: false,
  });

  const ids = useMemo(() => {
    const out = new Set<string>();
    for (const item of query.data?.items ?? []) {
      const id = item.drop?.id ?? item.vibe?.id;
      if (id !== undefined && id !== null) out.add(String(id));
    }
    return out;
  }, [query.data]);

  const has = useCallback((id: ID) => ids.has(String(id)), [ids]);

  const toggle = useCallback(
    async (id: ID, on: boolean) => {
      await videosService.setLater({ kind: "drop", id, on });
      await queryClient.invalidateQueries({ queryKey: LATER_KEY });
    },
    [queryClient],
  );

  return { has, toggle };
}