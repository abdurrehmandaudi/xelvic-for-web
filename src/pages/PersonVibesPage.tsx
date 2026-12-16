import { useMemo } from "react";
import {
  useLocation,
  useNavigate,
  useParams,
  useSearchParams,
} from "react-router-dom";
import { useInfiniteQuery } from "@tanstack/react-query";
import { X } from "lucide-react";
import { apiPathFrom } from "@/config/urls";
import { VibeViewer } from "@/features/drops/VibeViewer";
import { dropsService } from "@/services/drops.service";
import { usePreferences } from "@/hooks/usePreferences";
import type { Drop, Page } from "@/types/api";

interface ShelfPage extends Page<Drop> {
  gate?: { view?: boolean; mode?: string; title?: string; text?: string };
}

export function PersonVibesPage() {
  const { username = "" } = useParams();
  const [params] = useSearchParams();
  const location = useLocation();
  const { t } = usePreferences();
  const navigate = useNavigate();
  const at = params.get("at") ?? "";

  const carried = (location.state as { vibe?: Drop } | null)?.vibe ?? null;

  const vibes = useInfiniteQuery<ShelfPage>({
    queryKey: ["profile-vibes", username],
    queryFn: ({ pageParam }) => dropsService.userVibes(username, String(pageParam)),
    initialPageParam: `/drops/users/${encodeURIComponent(username)}/vibes/`,
    getNextPageParam: (last) => apiPathFrom(last.next),
    enabled: Boolean(username),
  });

  const rows = useMemo(() => {
    const base = (
      vibes.data?.pages.flatMap((page) => page.results) ?? []
    ).filter(
      (row) => !carried || String(row.id) !== String(carried.id),
    );
    return carried ? [carried, ...base] : base;
  }, [vibes.data, carried]);

  const start = useMemo(() => {
    const found = rows.findIndex((row) => String(row.id) === at);
    return found >= 0 ? found : 0;
  }, [rows, at]);

  const close = () =>
    window.history.length > 1
      ? navigate(-1)
      : navigate(`/profile/${encodeURIComponent(username)}`);

  if (vibes.isLoading && !rows.length) {
    return (
      <div className="fixed inset-x-0 top-0 z-[95] flex h-[100dvh] flex-col items-center justify-center gap-4 bg-black text-white">
        <button
          type="button"
          onClick={close}
          aria-label={t("Close")} title={t("Close")}
          className="absolute left-3 top-[calc(env(safe-area-inset-top,0px)_+_10px)] flex size-12 items-center justify-center rounded-full hover:bg-white/10"
        >
          <X className="size-6" strokeWidth={2.2} aria-hidden />
        </button>
        <span className="size-6 animate-spin rounded-full border-2 border-white/80 border-t-transparent" />
      </div>
    );
  }

  if (!rows.length) {
    return (
      <div className="fixed inset-x-0 top-0 z-[95] flex h-[100dvh] flex-col items-center justify-center gap-4 bg-black px-6 text-center text-white">
        <button
          type="button"
          onClick={close}
          aria-label={t("Close")} title={t("Close")}
          className="absolute left-3 top-[calc(env(safe-area-inset-top,0px)_+_10px)] flex size-12 items-center justify-center rounded-full hover:bg-white/10"
        >
          <X className="size-6" strokeWidth={2.2} aria-hidden />
        </button>
        <p className="text-[14px] text-white/80">
          {vibes.data?.pages?.[0]?.gate?.text || t("No vibes yet")}
        </p>
      </div>
    );
  }

  return (
    <VibeViewer
      key={`walk-${at}`}
      vibes={rows}
      index={start}
      onIndex={() => undefined}
      onClose={close}
      // A grid's tiles run newest first and somebody who taps one is walking
      // the account's Vibes rather than a rail they were served: the walk keeps
      // that order and merely opens on the tile that was tapped, so a swipe
      // either way is the tile either side of it in the grid. See [keepOrder].
      keepOrder
      onNeedMore={() => {
        if (vibes.hasNextPage && !vibes.isFetchingNextPage) {
          void vibes.fetchNextPage();
        }
      }}
    />
  );
}

export default PersonVibesPage;