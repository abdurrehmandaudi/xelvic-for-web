import { describe, expect, it } from "vitest";
import type { Drop, FeedEntry, RepostEntry } from "@/types/api";
import { ApiError } from "@/utils/errors";
import { feedEntryKey, isRepostEntry } from "./model";
import { mixedFeed } from "./mix";
import {
  canRepost,
  collectFeedEntries,
  hasThoughts,
  MAX_REPOST_THOUGHTS,
  repostErrorText,
  reposterName,
  repostHeaderText,
  thoughtsWithinLimit,
} from "./repost";

function drop(id: string, overrides: Partial<Drop> = {}): Drop {
  return {
    id,
    kind: "image",
    author: { id: "a-" + id, username: "u-" + id, name: "User " + id, avatar: null, initials: "U" },
    body: "body " + id,
    asset: null,
    created_at: "2026-12-14T00:00:00Z",
    likes: 0,
    comments: 0,
    shares: 0,
    saves: 0,
    liked: false,
    saved: false,
    mine: false,
    ...overrides,
  } as Drop;
}

function repost(repostId: string, original: Drop, thoughts = ""): RepostEntry {
  return {
    type: "repost",
    repost_id: repostId,
    reposter: { id: "r1", username: "reposter", name: "Reposter", avatar: null, initials: "R" },
    thoughts,
    created_at: "2026-12-14T01:00:00Z",
    original_kind: original.kind === "vibe" ? "vibe" : "drop",
    original,
  };
}

describe("repost entries in a feed", () => {
  it("recognises the additive entry and gives it a key of its own", () => {
    const entry = repost("r-1", drop("d-1"));
    expect(isRepostEntry(entry)).toBe(true);
    expect(isRepostEntry(drop("d-1"))).toBe(false);
    expect(feedEntryKey(entry)).toBe("repost:r-1");
    expect(feedEntryKey(drop("d-1"))).toBe("drop:d-1");
  });

  it("keeps reposts alongside ordinary cards and drops repeated rows", () => {
    const entry = repost("r-1", drop("d-1"));
    const pages = [
      { results: [drop("d-1"), entry], next: null },
      { results: [drop("d-1"), entry, drop("d-2")], next: null },
    ];
    const items = collectFeedEntries(pages);
    expect(items.map(feedEntryKey)).toEqual([
      "drop:d-1",
      "repost:r-1",
      "drop:d-2",
    ]);
  });

  it("weaves Vibes without moving or counting a repost entry as a slot", () => {
    const entry = repost("r-1", drop("d-9"), "worth a look");
    const plain = mixedFeed({
      drops: [drop("d-1"), drop("d-2"), drop("d-3")],
      vibes: [drop("v-1", { kind: "vibe" })],
      share: 0.2,
      salt: 7,
    });
    const withRepost = mixedFeed<FeedEntry>({
      drops: [drop("d-1"), drop("d-2"), entry, drop("d-3")],
      vibes: [drop("v-1", { kind: "vibe" })],
      share: 0.2,
      salt: 7,
    });
    expect(withRepost).toHaveLength(plain.length + 1);
    expect(
      withRepost
        .filter((row): row is Drop => !isRepostEntry(row))
        .map((row) => row.id),
    ).toEqual(plain.map((row) => row.id));
    const at = withRepost.findIndex((row) => isRepostEntry(row));
    expect(at).toBe(2);
    expect((withRepost[at] as RepostEntry).thoughts).toBe("worth a look");
  });
});

describe("repost errors, limits and attribution", () => {
  it("maps the backend's refusal codes to readable sentences", () => {
    expect(
      repostErrorText(new ApiError("x", { code: "own_post", status: 400 })),
    ).toBe("You cannot repost your own post.");
    expect(
      repostErrorText(new ApiError("x", { code: "private_post", status: 403 })),
    ).toBe("Private posts cannot be reposted.");
    expect(
      repostErrorText(new ApiError("x", { code: "sensitive_post", status: 403 })),
    ).toBe("Marked posts cannot be reposted.");
    expect(
      repostErrorText(new ApiError("x", { code: "too_long", status: 400 })),
    ).toContain("500 characters");
    expect(
      repostErrorText(new ApiError("x", { code: "not_found", status: 404 })),
    ).toBe("That post is not here any more.");
    expect(
      repostErrorText(
        new ApiError("Too many requests.", { code: "throttled", status: 429, retryAfter: 42 }),
      ),
    ).toBe("Too many reposts. Try again in 42 seconds.");
    expect(
      repostErrorText(new ApiError("Slow down", { status: 429, retryAfter: 5 })),
    ).toBe("Too many reposts. Try again in 5 seconds.");
    expect(
      repostErrorText(new ApiError("Nope", { status: 403 })),
    ).toBe("Nope");
    expect(repostErrorText(new Error("offline"))).toBe("offline");
  });

  it("keeps thoughts bounded and treats whitespace as no thoughts", () => {
    expect(MAX_REPOST_THOUGHTS).toBe(500);
    expect(thoughtsWithinLimit("x".repeat(500))).toBe(true);
    expect(thoughtsWithinLimit("x".repeat(501))).toBe(false);
    expect(hasThoughts({ thoughts: "   \n " })).toBe(false);
    expect(hasThoughts({ thoughts: " hello " })).toBe(true);
  });

  it("hides self-repost and names the reposter for the header", () => {
    expect(canRepost({ mine: true })).toBe(false);
    expect(canRepost({ author: { id: "u1" } }, "u1")).toBe(false);
    expect(canRepost({ mine: false, author: { id: "u1" } }, "u2")).toBe(true);
    expect(hasThoughts({ thoughts: "hi" })).toBe(true);
    expect(
      repostHeaderText({ name: "Abdur Rehman", username: "abdur" }),
    ).toBe("Abdur Rehman reposted");
    expect(reposterName({ name: "", username: "abdur" })).toBe("abdur");
  });
});
