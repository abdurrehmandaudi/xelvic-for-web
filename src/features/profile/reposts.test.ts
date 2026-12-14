import { describe, expect, it } from "vitest";
import { API_BASE } from "@/config/env";
import type { Drop, RepostEntry, RepostPage } from "@/types/api";
import { repostShelfKey, repostShelfNext, repostShelfRows } from "./reposts";

function entry(id: string): RepostEntry {
  return {
    type: "repost",
    repost_id: id,
    reposter: { id: "u1", username: "u1", name: "U1", avatar: null, initials: "U" },
    thoughts: "",
    created_at: "2026-12-14T00:00:00Z",
    original_kind: "drop",
    original: { id: "d-" + id } as Drop,
  };
}

describe("profile reposts", () => {
  it("keys own and other shelves apart", () => {
    expect(repostShelfKey("shariq", true)).toEqual([
      "profile-reposts",
      "shariq",
      "mine",
    ]);
    expect(repostShelfKey("shariq", false)).toEqual([
      "profile-reposts",
      "shariq",
      "user",
    ]);
  });

  it("turns the server cursor into the next path and stops at the end", () => {
    expect(
      repostShelfNext({
        next: `${API_BASE}/reposts/users/shariq/?cursor=newest`,
      }),
    ).toBe("/reposts/users/shariq/?cursor=newest");
    expect(repostShelfNext({ next: null })).toBeNull();
    expect(repostShelfNext({ next: "" })).toBeNull();
  });

  it("flattens pages newest-first and drops a repeated entry", () => {
    const page1: RepostPage = {
      results: [entry("r1"), entry("r2")],
      next: null,
    };
    const page2: RepostPage = {
      results: [entry("r2"), entry("r3")],
      next: null,
    };
    expect(repostShelfRows([page1, page2]).map((row) => row.repost_id)).toEqual([
      "r1",
      "r2",
      "r3",
    ]);
    expect(repostShelfRows([])).toEqual([]);
    expect(repostShelfRows(undefined)).toEqual([]);
  });
});
