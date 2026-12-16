/**
 * The drops feed's two infinite queries, stated in one place.
 *
 * They were stated twice — once by the page that reads them and once by the
 * prefetcher that warms them — and the two copies were one property apart: the
 * prefetcher left out `getNextPageParam`. That is not a harmless omission,
 * because of how this library keeps a query's options:
 *
 * - `Query.fetch(options)` calls `setOptions(options)` when it is given any,
 *   and `setOptions` does not merge — it *replaces*
 *   (`query-core/query.js`: `this.options = { ...this.#defaultOptions,
 *   ...options }`).
 * - A refetch driven from the cache rather than from a mounted observer —
 *   `invalidateQueries({ queryKey: ["drops"] })` → `refetchQueries` →
 *   `query.fetch(void 0, …)`, which is what liking, keeping, commenting or
 *   hiding a drop does — fetches with *the query's* options, not the page's.
 * - `InfiniteQueryBehavior` re-fetches as many pages as are already in hand
 *   and asks `options.getNextPageParam(...)` for every page after the first,
 *   unguarded (`infiniteQueryBehavior.js`).
 *
 * So: a prefetch that lands while the cached feed is stale enough to re-read
 * (past its `staleTime`) and *already more than one page long* handed the query
 * an options object with no `getNextPageParam` in it, and the next invalidate
 * threw `options.getNextPageParam is not a function` — intermittently, because
 * it takes both halves of that sentence to be true, and neither is true on a
 * feed that was just opened.
 *
 * One object, read by both, is what makes the two copies unable to drift. The
 * prefetcher also inherits this `staleTime` (it used to warm on a shorter one):
 * the page treats an answer under a minute old as the answer, so warming a
 * query the page will read as fresh is the whole point and re-asking behind the
 * page's back is the waste this avoids.
 */

import { apiPathFrom } from "@/config/urls";
import {
  DROPS_FEED_FIRST,
  dropsService,
  VIBES_FEED_FIRST,
} from "@/services/drops.service";
import type { FeedEntry, Page } from "@/types/api";
import { isRepostEntry } from "./model";

/**
 * How long a page of the feed is the answer.
 *
 * Coming back to the feed inside a minute is coming back to the page that was
 * already read. Every navigation used to re-ask for the first page and draw
 * skeletons over a feed the tab still had in hand.
 */
export const DROPS_FEED_STALE_MS = 60_000;

/** How many ids a fresh deal is told to put behind everything else. */
const FEED_EXCLUDE_MAX = 80;

/**
 * The page after this one, or the start of another walk.
 *
 * A cursor page is one walk through the corpus, and the app has never treated
 * the end of one as the end of the feed: `Drops.more` in `lib/drops.dart`, on
 * the owner's report of 2026-12-07 — *"drops me kuch der swipe karne ke baad
 * khatam ho jati hai drop khatam na ho aata rahe"* — asks again with **no
 * cursor** once the walk's own next is spent, and the server deals a fresh
 * order: a new seed, this reader's least-seen tail first, the ranker behind it.
 * The cards already on the screen ride along in `exclude`, so the fresh deal
 * puts the things this reader has not met in front of the ones they have.
 *
 * The web stopped at the end of the first walk, which is why the feed ran out
 * after a few screens and said it had been read to the end while the phone was
 * still dealing. Like the phone, this never calls a spent walk the end of the
 * feed: only an empty page does — a fresh deal that hands back nothing at all.
 */
function wasWalkPage(asked: string | undefined): boolean {
  return Boolean(asked && asked.includes("cursor="));
}

function nextFeedPage(
  last: Page<FeedEntry>,
  pages: Page<FeedEntry>[] = [],
  asked?: string,
): string | null {
  const cursor = apiPathFrom(last.next);
  if (cursor) return cursor;
  if (!last.results.length && !wasWalkPage(asked)) return null;
  const exclude = [...new Set(pages
    .flatMap((page) => page.results.map((row) =>
      String(isRepostEntry(row) ? row.original.id : row.id))))]
    .slice(0, FEED_EXCLUDE_MAX);
  if (!exclude.length) return null;
  return `${DROPS_FEED_FIRST}&exclude=${encodeURIComponent(exclude.join(","))}`;
}

/**
 * The feed itself. `seen=strict` and the reason for it are in
 * `drops.service.ts`, beside the first ask.
 */
export const dropsFeedQuery = {
  queryKey: ["drops", "feed"] as const,
  queryFn: ({ pageParam }: { pageParam: string | undefined }) =>
    dropsService.feed(pageParam),
  initialPageParam: DROPS_FEED_FIRST as string | undefined,
  getNextPageParam: nextFeedPage,
  staleTime: DROPS_FEED_STALE_MS,
};

/**
 * The Vibes shelf. The shelf is dealt a page at a time and the walk keeps
 * asking while it is being read — `Drops.vibeBatch` ahead, in the app. The
 * first hand is the eight `VIBES_FEED_FIRST` asks for and the walk is not
 * supposed to end there: a thumb with nothing after it is the app's own
 * complaint about a shelf that stopped.
 */
export const dropsVibesQuery = {
  queryKey: ["drops", "vibes"] as const,
  queryFn: ({ pageParam }: { pageParam: string | undefined }) =>
    dropsService.vibesFeed(pageParam),
  initialPageParam: VIBES_FEED_FIRST as string | undefined,
  getNextPageParam: (last: Page<FeedEntry>) => apiPathFrom(last.next),
  staleTime: DROPS_FEED_STALE_MS,
};
