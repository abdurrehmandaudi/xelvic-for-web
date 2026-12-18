import { describe, expect, it } from "vitest";
import { coverCropRect } from "./coverProcessing";

describe("cover crop geometry", () => {
  it("crops a wide source to a square around the center", () => {
    expect(coverCropRect(1600, 900, "1:1")).toEqual({ x: 350, y: 0, width: 900, height: 900 });
  });
  it("crops a tall source to landscape around the center", () => {
    expect(coverCropRect(900, 1600, "16:9")).toEqual({ x: 0, y: 546.875, width: 900, height: 506.25 });
  });
  it("preserves source dimensions when no aspect is selected", () => {
    expect(coverCropRect(900, 1600, "source")).toEqual({ x: 0, y: 0, width: 900, height: 1600 });
  });
  it("normalizes malformed legacy dimensions before cropping", () => {
    expect(coverCropRect(Number.NaN, Number.POSITIVE_INFINITY, "1:1")).toEqual({ x: 0, y: 0, width: 1, height: 1 });
    expect(coverCropRect(0, -4, "source")).toEqual({ x: 0, y: 0, width: 1, height: 1 });
  });
});
