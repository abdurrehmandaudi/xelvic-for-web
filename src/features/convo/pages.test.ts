import { describe, expect, it } from "vitest";
import { isLocalMessage, newestPageIn, type MessageData } from "./pages";
import type { Message, Page } from "@/types/api";

function said(id: string, ordinal = 1, extra: Partial<Message> = {}): Message {
  return {
    id,
    thread: "t1",
    ordinal,
    kind: "text",
    body: id,
    sender: { id: "them", username: "aanya", name: "Aanya", avatar: "", initials: "AR" },
    mine: false,
    created_at: "2026-12-09T10:00:00Z",
    ...extra,
  };
}

function pageOf(results: Message[], next: string | null = null): Page<Message> {
  return { results, next, previous: null };
}

describe("newestPageIn", () => {
  it("replaces the page a convo opens on and keeps the history behind it", () => {
    const held: MessageData = {
      pages: [pageOf([said("m2", 2)]), pageOf([said("m1", 1)], "/older/")],
      pageParams: ["/newest/", "/older/"],
    };
    const next = newestPageIn(held, pageOf([said("m3", 3), said("m2", 2)], "/older/"));
    expect(next.pages.map((page) => page.results.map((row) => row.id))).toEqual([
      ["m3", "m2"],
      ["m1"],
    ]);
    expect(next.pageParams).toEqual(["/newest/", "/older/"]);
  });

  it("keeps a line that is still on its way out", () => {
    const held: MessageData = {
      pages: [pageOf([said("local-1", 9, { pending: true, mine: true }), said("m2", 2)])],
      pageParams: [null],
    };
    const next = newestPageIn(held, pageOf([said("m3", 3)]));
    expect(next.pages[0].results.map((row) => row.id)).toEqual(["local-1", "m3"]);
  });

  it("seeds the page when this convo holds nothing yet", () => {
    const next = newestPageIn(undefined, pageOf([said("m1", 1)], "/older/"));
    expect(next.pages).toHaveLength(1);
    expect(next.pages[0].next).toBe("/older/");
    expect(next.pageParams).toEqual([null]);
  });
});

describe("isLocalMessage", () => {
  it("counts a line this browser drew, and not one the server answered", () => {
    expect(isLocalMessage(said("local-1"))).toBe(true);
    expect(isLocalMessage(said("m1", 1, { pending: true }))).toBe(true);
    expect(isLocalMessage(said("m1", 1, { failed: true }))).toBe(true);
    expect(isLocalMessage(said("m1", 1))).toBe(false);
  });
});
