import { useEffect, useMemo, useRef } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { useInfiniteQuery, useQueryClient } from "@tanstack/react-query";
import { ImageOff } from "lucide-react";
import { EmptyState, ErrorState, PageSkeleton } from "@/components/ui/States";
import { apiPathFrom } from "@/config/urls";
import { DropCard } from "@/features/drops/DropCard";
import { dropIsClip } from "@/features/drops/model";
import { dropsService } from "@/services/drops.service";
import { usePreferences } from "@/hooks/usePreferences";
import type { Drop, Page } from "@/types/api";
import { PageHeader } from "@/components/layout/Page";

interface ShelfGate {
  view?: boolean;
  mode?: string;
  title?: string;
  text?: string;
}

interface ShelfPage extends Page<Drop> {
  gate?: ShelfGate;
  can_post?: boolean;
}

export function PersonPostsPage() {
  const { username = "" } = useParams();
  const [params] = useSearchParams();
  const { t } = usePreferences();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const at = params.get("at") ?? "";
  const audios = params.get("tab") === "audios";

  const shelf = useInfiniteQuery<ShelfPage>({
    queryKey: ["profile-shelf", username],
    queryFn: ({ pageParam }) =>
      dropsService.userShelf(username, String(pageParam)),
    initialPageParam: `/drops/users/${encodeURIComponent(username)}/`,
    getNextPageParam: (last) => apiPathFrom(last.next),
    enabled: Boolean(username),
  });

  const rows = useMemo(
    () => shelf.data?.pages.flatMap((page) => page.results) ?? [],
    [shelf.data],
  );
  const list = useMemo(
    () => rows.filter((drop) => (drop.kind === "audio") === audios),
    [rows, audios],
  );

  const landed = useRef(false);
  useEffect(() => {
    if (landed.current || !at || !list.length) return;
    const node = document.getElementById(`post-${at}`);
    if (!node) return;
    landed.current = true;
    node.scrollIntoView({ block: "start" });
  }, [at, list]);

  const foot = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const node = foot.current;
    if (!node) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        if (shelf.hasNextPage && !shelf.isFetchingNextPage) {
          void shelf.fetchNextPage();
        }
      },
      { rootMargin: "1200px 0px" },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [shelf]);

  const gate = shelf.data?.pages?.[0]?.gate;
  const locked = gate ? gate.view === false && Boolean(gate.mode) : false;

  const again = () => {
    void queryClient.invalidateQueries({
      queryKey: ["profile-shelf", username],
    });
  };

  function body() {
    if (shelf.isLoading) {
      return <PageSkeleton rows={3} />;
    }
    if (shelf.isError) {
      return (
        <div className="mx-4 rounded-control border border-line bg-card">
          <ErrorState
            error={shelf.error}
            onRetry={() => void shelf.refetch()}
          />
        </div>
      );
    }
    if (locked) {
      return (
        <div className="mx-4 rounded-control border border-line bg-card px-4 py-12 text-center">
          <p className="text-[14px] font-semibold">
            {gate?.title || t("This account is private")}
          </p>
          <p className="mx-auto mt-1 max-w-[320px] text-[12px] leading-5 text-dim">
            {gate?.text || t("Keep this account to see what they put up.")}
          </p>
        </div>
      );
    }
    if (!list.length) {
      return (
        <div className="mx-4 rounded-control border border-line bg-card">
          <EmptyState
            icon={<ImageOff className="size-6" />}
            title={audios ? t("No audios yet") : t("Nothing dropped yet")}
            body={t("What this account puts up shows here.")}
          />
        </div>
      );
    }
    return (
      <div>
        {list.map((drop) => (
          <div
            key={String(drop.id)}
            id={`post-${drop.id}`}
            className="feed-item scroll-mt-[72px]"
          >
            <DropCard
              drop={drop}
              asPost
              flat
              onRemoved={again}
              onSavedChange={again}
              onChanged={again}
              onOpen={
                dropIsClip(drop)
                  ? () =>
                      navigate(
                        `/app/drops?vibe=${encodeURIComponent(String(drop.id))}`,
                      )
                  : undefined
              }
            />
          </div>
        ))}
        {shelf.isFetchingNextPage ? (
          <div className="flex justify-center py-4">
            <span className="size-5 animate-spin rounded-full border-2 border-accent border-t-transparent" />
          </div>
        ) : null}
        <div ref={foot} className="h-px" />
      </div>
    );
  }

  return (
    <div className="min-h-dvh bg-page pb-24">
      <PageHeader title={`@${username}`} back />
      <div className="mx-auto w-full max-w-[680px]">{body()}</div>
    </div>
  );
}

export default PersonPostsPage;
