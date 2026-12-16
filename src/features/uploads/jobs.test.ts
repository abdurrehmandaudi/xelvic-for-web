import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ upload: vi.fn(), create: vi.fn() }));
vi.mock("@/utils/upload", () => ({ uploadAsset: mocks.upload }));
vi.mock("@/services/drops.service", () => ({ dropsService: { create: mocks.create } }));
vi.mock("@/services/collabs.service", () => ({ collabsService: { create: vi.fn() } }));

import { runVideoPost } from "./jobs";

describe("video cover publishing", () => {
  beforeEach(() => { mocks.upload.mockReset(); mocks.create.mockReset(); });
  const input = () => ({ clip: new File(["video"], "video.mp4", { type: "video/mp4" }), cover: new File(["cover"], "cover.jpg", { type: "image/jpeg" }), title: "Title", place: "", shape: { words: "", mentions: [], sensitive: false, forKids: false, showcase: null, crew: [] } });
  it("does not publish if the selected cover fails to upload", async () => {
    mocks.upload.mockImplementation((_file, options) => options.kind === "image" ? Promise.reject(new Error("Cover upload failed")) : Promise.resolve({ id: "video" }));
    await expect(runVideoPost(input(), vi.fn(), new AbortController().signal)).rejects.toThrow("Cover upload failed");
    expect(mocks.create).not.toHaveBeenCalled();
  });
  it("includes the selected cover after both uploads succeed", async () => {
    mocks.upload.mockImplementation((_file, options) => Promise.resolve({ id: options.kind === "image" ? "cover" : "video" }));
    mocks.create.mockResolvedValue({ drop: { id: "post" } });
    await runVideoPost(input(), vi.fn(), new AbortController().signal);
    expect(mocks.create).toHaveBeenCalledWith("drops", expect.objectContaining({ asset: "video", cover: "cover" }));
  });
});
