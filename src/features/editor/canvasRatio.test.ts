import { describe, expect, it } from "vitest";
import { normalizeCanvasRatio } from "./canvasRatio";

describe("normalizeCanvasRatio", () => {
  it("keeps finite ratios within the editor range", () => {
    expect(normalizeCanvasRatio(16 / 9)).toBeCloseTo(16 / 9);
    expect(normalizeCanvasRatio(0.1)).toBe(0.1);
    expect(normalizeCanvasRatio(10)).toBe(10);
  });

  it("rejects malformed or extreme persisted values", () => {
    expect(normalizeCanvasRatio(undefined)).toBeUndefined();
    expect(normalizeCanvasRatio("16:9")).toBeUndefined();
    expect(normalizeCanvasRatio(Number.NaN)).toBeUndefined();
    expect(normalizeCanvasRatio(Number.POSITIVE_INFINITY)).toBeUndefined();
    expect(normalizeCanvasRatio(0.09)).toBeUndefined();
    expect(normalizeCanvasRatio(10.01)).toBeUndefined();
  });
});
