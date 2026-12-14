/**
 * The profile Reposts tab's pure rules: its query key, cursor and flattening.
 *
 * Kept out of the component so pagination and duplicate handling can be tested
 * without a DOM, and so own/other shelves share one place that knows which
 * endpoint each asks.
 */

import { apiPathFrom } from "@/config/urls";
import type { RepostEntry, RepostPage } from "@/types/api";

/** The query key for one profile's reposts; own profile reads `/reposts/mine/`. */
export function repostShelfKey(username: string, mine: boolean) {
  return ["profile-reposts", username, mine ? "mine" : "user"] as const;
}

/** The next-page path from a cursor page, or null at the end. */
export function repostShelfNext(last: Pick<RepostPage, "next">): string | null {
  return apiPathFrom(last.next);
}

/** Every repost entry across the pages in hand, one copy of each. */
export function repostShelfRows(
  pages: (RepostPage | undefined)[] | undefined,
): RepostEntry[] {
  const seen = new Set<string>();
  const out: RepostEntry[] = [];
  for (const page of pages ?? []) {
    for (const entry of page?.results ?? []) {
      const key = String(entry.repost_id);
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(entry);
    }
  }
  return out;
}
