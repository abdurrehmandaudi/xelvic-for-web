import { useEffect, useMemo, useRef } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useInfiniteQuery } from "@tanstack/react-query";
import { ArrowLeft, Hash } from "lucide-react";
import { Blank } from "@/components/ui/Blank";
import { ErrorState } from "@/components/ui/States";
import { Square } from "@/features/profile/ProfileShelf";
import { apiPathFrom } from "@/config/urls";
import { dropsService } from "@/services/drops.service";
import { tr } from "@/i18n/live";

const GRID =
  "grid grid-cols-3 gap-1.5 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 xl:grid-cols-8";

function MosaicSkeleton({ tiles = 12 }: { tiles?: number }) {
  return (
    <div className={GRID} aria-hidden>
      {Array.from({ length: tiles }, (_, at) => (
        <div key={at} className="aspect-square rounded-[12px] bg-line-58" />
      ))}
    </div>
  );
}

/**
 * Everything filed under one word, as a grid.
 *
 * Ported from `TagFeedScreen` in `screens/tag_feed.dart`. A tag is a shelf the
 * whole app shares — a word many people put on many posts — and this is the way
 * onto it: tap a `#word` anywhere a caption is drawn and this opens, newest
 * first. It is a grid rather than a feed for the same reason a profile's Drops
 * are: a shelf is a place to find a thing, and the feed is the thing found's own
 * screen. A tile is the profile grid's own square, so a word's shelf and a
 * person's shelf cannot read as two different kinds of page.
 *
 * `GET /tags/{tag}/` answers `{tag, count, results, next}` and has already been
 * through the same gate the feed is — a private account's post, a blocked one's,
 * a sensitive one's are not handed to this reader at all — so nothing here
 * decides who may see what. `count` is the word's all-time tally and is
 * deliberately *not* what is on this page: it is the same number the trending
 * rail draws, so the word's page and its chip can never disagree.
 *
 * An unknown word answers an empty list rather than a 404 — a word nobody has
 * used is a page with nothing on it yet, and it says so.
 */
export function TagPage() {
  const navigate = useNavigate();
  const { tag = "" } = useParams();
  // The server normalises the word itself (`/Sunset` and `/sunset` are one
  // shelf), so what is read is what was typed; what is *drawn* is the server's
  // own spelling once it answers.
  const word = decodeURIComponent(tag);

  const feed = useInfiniteQuery({
    queryKey: ["tag", word.toLowerCase()],
    queryFn: ({ pageParam }) =>
      dropsService.tags(word, String(pageParam)),
    initialPageParam: `/tags/${encodeURIComponent(word)}/`,
    getNextPageParam: (last) => apiPathFrom(last.next),
    enabled: Boolean(word),
  });

  const posts = useMemo(() => {
    // A tie can only name one row once, but the pages are read in order and a
    // repeat would be two identical tiles almost touching — the feed dedupes for
    // the same reason.
    const seen = new Set<string>();
    return (feed.data?.pages ?? []).flatMap((page) => page.results ?? []).filter((drop) => {
      if (seen.has(String(drop.id))) return false;
      seen.add(String(drop.id));
      return true;
    });
  }, [feed.data]);

  const shown = feed.data?.pages?.[0]?.tag || word;
  const total = feed.data?.pages?.[0]?.count ?? 0;

  // The next page, asked for as the foot comes into view. The app listens to
  // the scroll of its own list and fetches at 400 points from the bottom; a
  // sentinel with the same margin says the same thing in a browser.
  const foot = useRef<HTMLDivElement>(null);
  const { hasNextPage, isFetchingNextPage, fetchNextPage } = feed;
  useEffect(() => {
    const node = foot.current;
    if (!node || !hasNextPage || isFetchingNextPage) return;
    const watcher = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        void fetchNextPage();
      },
      // Farther out than the phone's 400 points — see `DropsPage`: the request's
      // latency is paid before the reader reaches the foot, not after.
      { rootMargin: "1400px 0px" },
    );
    watcher.observe(node);
    return () => watcher.disconnect();
  }, [hasNextPage, isFetchingNextPage, fetchNextPage, posts.length]);

  return (
    <div className="min-h-dvh pb-[calc(92px+env(safe-area-inset-bottom,0px))] md:pb-16">
      <header className="sticky top-0 z-20 border-b border-line bg-[color-mix(in_srgb,var(--page)_92%,transparent)] backdrop-blur-xl">
        <div className="flex w-full items-center gap-2 px-3 py-2 md:px-6 lg:px-8">
          <button
            type="button"
            onClick={() =>
              window.history.length > 1 ? navigate(-1) : navigate("/drops")
            }
            aria-label={tr("Back")}
            className="grid size-10 shrink-0 place-items-center rounded-full text-ink transition-colors hover:bg-[color-mix(in_srgb,var(--ink)_5%,transparent)]"
          >
            <ArrowLeft className="size-5" />
          </button>
          <h1 className="min-w-0 flex-1 truncate text-[16px] font-semibold">
            <span className="text-dim">#</span>
            {shown}
          </h1>
          {total ? (
            <span className="shrink-0 text-[12.5px] tabular-nums text-dim">
              {total.toLocaleString()} {total === 1 ? "post" : "posts"}
            </span>
          ) : null}
        </div>
      </header>

      <main className="w-full px-3 pt-3 md:px-6 lg:px-8">
        {feed.isLoading ? (
          <MosaicSkeleton />
        ) : feed.isError ? (
          <ErrorState error={feed.error} onRetry={() => void feed.refetch()} />
        ) : !posts.length ? (
          <Blank
            icon={<Hash className="size-[46px]" />}
            title={`Nothing under #${shown} yet`}
            line="A tag begins where somebody writes # on a caption."
          />
        ) : (
          <>
            <div className={GRID}>
              {posts.map((drop) => (
                <Square
                  key={String(drop.id)}
                  drop={drop}
                  className="aspect-square rounded-[12px]"
                />
              ))}
            </div>
            {feed.isFetchingNextPage ? (
              <div className="flex justify-center py-4">
                <span className="size-4 animate-spin rounded-full border-2 border-accent border-t-transparent" />
              </div>
            ) : null}
          </>
        )}
        <div ref={foot} className="h-px" />
      </main>
    </div>
  );
}