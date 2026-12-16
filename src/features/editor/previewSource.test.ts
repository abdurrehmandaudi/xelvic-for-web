import { describe, expect, it } from "vitest";
import { previewMediaUrl, shouldFallbackPreview } from "./previewSource";

describe("preview source strategy", () => {
  it("prefers an ingest-provided proxy while keeping the original as fallback", () => {
    const item = { url: "blob:original", previewUrl: "https://proxy/360p.mp4" };
    expect(previewMediaUrl(item)).toBe(item.previewUrl);
    expect(shouldFallbackPreview(item, item.previewUrl)).toBe(true);
  });

  it("uses the original source when no proxy is available", () => {
    const item = { url: "blob:original", previewUrl: " " };
    expect(previewMediaUrl(item)).toBe(item.url);
    expect(shouldFallbackPreview(item, item.url)).toBe(false);
  });
});
