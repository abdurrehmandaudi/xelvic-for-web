/**
 * Reposts: the rules and the words, with no view in them.
 *
 * Kept apart from the dialog and buttons so the error sentences, the character
 * bound and the feed-entry reading can be tested as plain functions.
 */

import type { FeedEntry, Page, RepostEntry, UserCard } from "@/types/api";
import { ApiError, errorMessage } from "@/utils/errors";
import { isRepostEntry } from "./model";

/** The server's own ceiling (`apps/drops/reposts.py`, `MAX_THOUGHTS`). */
export const MAX_REPOST_THOUGHTS = 500;

/** Whether somebody's thoughts fit under the server's limit. */
export function thoughtsWithinLimit(text: string): boolean {
  return text.length <= MAX_REPOST_THOUGHTS;
}

/**
 * What the server's refusal means, in words a person can act on.
 *
 * The backend closes four specific doors — own post, private account, marked
 * post and the write throttle — with machine codes; this is where each becomes
 * a sentence. Anything else keeps the server's own message.
 */
export function repostErrorText(error: unknown): string {
  if (error instanceof ApiError) {
    switch (error.code) {
      case "own_post":
        return "You cannot repost your own post.";
      case "private_post":
        return "Private posts cannot be reposted.";
      case "sensitive_post":
        return "Marked posts cannot be reposted.";
      case "too_long":
        return `Thoughts can be up to ${MAX_REPOST_THOUGHTS} characters.`;
      case "not_found":
        return "That post is not here any more.";
      case "throttled":
      case "too_many_reposts":
        return error.retryAfter && error.retryAfter > 0
          ? `Too many reposts. Try again in ${error.retryAfter} seconds.`
          : "Too many reposts. Give it a moment and try again.";
      default:
        break;
    }
    if (error.status === 429) {
      return error.retryAfter && error.retryAfter > 0
        ? `Too many reposts. Try again in ${error.retryAfter} seconds.`
        : "Too many reposts. Give it a moment and try again.";
    }
    if (error.status === 404) return "That post is not here any more.";
    if (error.status === 403) return error.message || "That post cannot be reposted.";
  }
  return errorMessage(error);
}

/** Whether this reader may see the repost action on a post. */
export function canRepost(drop: { mine?: boolean; author?: { id?: unknown } }, meId?: string): boolean {
  if (drop.mine === true) return false;
  if (meId && drop.author?.id !== undefined && String(drop.author.id) === String(meId)) {
    return false;
  }
  return true;
}

/** The header line a repost card draws above the thoughts and original. */
export function reposterName(reposter: Pick<UserCard, "name" | "username">): string {
  return reposter.name || reposter.username || "Someone";
}

export function repostHeaderText(reposter: Pick<UserCard, "name" | "username">): string {
  return `${reposterName(reposter)} reposted`;
}

/** Whether a repost carries words of its own. */
export function hasThoughts(entry: Pick<RepostEntry, "thoughts">): boolean {
  return entry.thoughts.trim().length > 0;
}

/**
 * The feed entries across a stack of cursor pages, one copy of each.
 *
 * An ordinary card is deduplicated by its id; a repost entry by its own
 * `repost_id` (so a repost of a card already in the feed is kept as its own
 * row, and a repost dealt twice is drawn once).
 */
export function collectFeedEntries(pages: (Page<FeedEntry> | undefined)[]): FeedEntry[] {
  const seen = new Set<string>();
  const out: FeedEntry[] = [];
  for (const page of pages) {
    for (const row of page?.results ?? []) {
      const key = isRepostEntry(row) ? `repost:${row.repost_id}` : `drop:${row.id}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(row);
    }
  }
  return out;
}
