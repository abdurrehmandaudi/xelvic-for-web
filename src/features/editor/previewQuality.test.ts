import { describe, expect, it } from "vitest";
import { previewDimensions } from "./previewQuality";

describe("preview quality dimensions", () => {
  it("keeps draft preview at half resolution and even dimensions", () => {
    expect(previewDimensions(1080, 607, "draft")).toEqual({ width: 540, height: 304 });
  });
  it("uses balanced resolution without changing aspect policy", () => {
    expect(previewDimensions(1080, 608, "balanced")).toEqual({ width: 810, height: 456 });
  });
  it("leaves full preview at the requested internal canvas size", () => {
    expect(previewDimensions(1080, 608, "full")).toEqual({ width: 1080, height: 608 });
  });
});
