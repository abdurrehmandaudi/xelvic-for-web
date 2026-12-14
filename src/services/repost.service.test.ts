import { beforeEach, describe, expect, it, vi } from "vitest";

const { api } = vi.hoisted(() => ({
  api: { get: vi.fn(), post: vi.fn(), delete: vi.fn() },
}));

vi.mock("@/config/axios", () => ({ default: api }));

import {
  DROPS_FEED_FIRST,
  dropsService,
  VIBES_FEED_FIRST,
} from "./drops.service";

describe("repost routes", () => {
  beforeEach(() => {
    api.get.mockReset();
    api.post.mockReset();
    api.delete.mockReset();
  });

  it("posts thoughts to the drop and vibe repost routes", async () => {
    api.post.mockResolvedValue({
      data: { reposted: true, reposts: 3, thoughts: "nice" },
    });
    const answer = await dropsService.repost("drops", "d-1", "nice");
    expect(api.post).toHaveBeenCalledWith("/drops/d-1/repost/", { thoughts: "nice" });
    expect(answer).toEqual({ reposted: true, reposts: 3, thoughts: "nice" });

    await dropsService.repost("drops/vibes", "v-1");
    expect(api.post).toHaveBeenLastCalledWith("/drops/vibes/v-1/repost/", {
      thoughts: "",
    });
  });

  it("clears thoughts with an empty POST body and undoes with DELETE", async () => {
    api.post.mockResolvedValue({
      data: { reposted: true, reposts: 1, thoughts: "" },
    });
    await dropsService.repost("drops", "d-1", "");
    expect(api.post).toHaveBeenCalledWith("/drops/d-1/repost/", { thoughts: "" });

    api.delete.mockResolvedValue({ data: { reposted: false, reposts: 0 } });
    const gone = await dropsService.undoRepost("drops/vibes", "v-1");
    expect(api.delete).toHaveBeenCalledWith("/drops/vibes/v-1/repost/");
    expect(gone.reposted).toBe(false);
    expect(gone.reposts).toBe(0);
  });

  it("reads the repost status of a post", async () => {
    api.get.mockResolvedValue({
      data: { reposted: true, reposts: 2, thoughts: "mine" },
    });
    const status = await dropsService.repostStatus("drops", "d-1");
    expect(api.get).toHaveBeenCalledWith("/drops/d-1/repost/");
    expect(status).toEqual({ reposted: true, reposts: 2, thoughts: "mine" });
  });
});

describe("repost shelves and feeds", () => {
  beforeEach(() => {
    api.get.mockReset();
    api.get.mockResolvedValue({ data: { results: [], next: null } });
  });

  it("asks a profile's repost shelf and follows the server cursor", async () => {
    await dropsService.userReposts("alice");
    expect(api.get).toHaveBeenLastCalledWith("/reposts/users/alice/");

    await dropsService.userReposts("alice b", "/reposts/users/alice/?cursor=abc");
    expect(api.get).toHaveBeenLastCalledWith("/reposts/users/alice/?cursor=abc");

    await dropsService.myReposts();
    expect(api.get).toHaveBeenLastCalledWith("/reposts/mine/");

    await dropsService.myReposts("/reposts/mine/?cursor=next");
    expect(api.get).toHaveBeenLastCalledWith("/reposts/mine/?cursor=next");
  });

  it("opts into repost entries on both feeds while keeping the existing asks", () => {
    expect(DROPS_FEED_FIRST).toBe("/drops/?seen=strict&reposts=1");
    expect(VIBES_FEED_FIRST).toBe("/drops/vibes/?limit=8&reposts=1");
  });

  it("calls the opted-in feed paths by default", async () => {
    await dropsService.feed();
    expect(api.get).toHaveBeenLastCalledWith("/drops/?seen=strict&reposts=1");
    await dropsService.vibesFeed();
    expect(api.get).toHaveBeenLastCalledWith("/drops/vibes/?limit=8&reposts=1");
  });
});
