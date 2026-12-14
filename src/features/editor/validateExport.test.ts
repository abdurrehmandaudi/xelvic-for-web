import { describe, expect, it } from "vitest";
import { checkExportMetadata, inspectExport } from "./validateExport";

describe("export validation", () => {
  it("does not allow seconds of drift in deterministic long exports", () => {
    expect(() => checkExportMetadata({ duration: 1800.02, width: 1080, height: 608 }, 1800, true)).not.toThrow();
    expect(() => checkExportMetadata({ duration: 1801, width: 1080, height: 608 }, 1800, true)).toThrow(/duration/);
  });
  it("accepts a readable export with a small timing difference", () => {
    expect(() => checkExportMetadata({ duration: 10.2, width: 1080, height: 1920 }, 10)).not.toThrow();
  });
  it("rejects malformed, non-video and substantially shortened output", () => {
    expect(() => checkExportMetadata({ duration: Infinity, width: 1080, height: 1920 }, 10)).toThrow();
    expect(() => checkExportMetadata({ duration: 10, width: 0, height: 1920 }, 10)).toThrow();
    expect(() => checkExportMetadata({ duration: 10, width: NaN, height: 1920 }, 10)).toThrow();
    expect(() => checkExportMetadata({ duration: 7, width: 1080, height: 1920 }, 10)).toThrow(/duration/);
  });
  it("rejects output whose encoded canvas dimensions differ from the requested export", () => {
    expect(() => checkExportMetadata(
      { duration: 10, width: 1080, height: 1920 },
      10,
      false,
      { width: 1080, height: 1920 },
    )).not.toThrow();
    expect(() => checkExportMetadata(
      { duration: 10, width: 1080, height: 1920 },
      10,
      false,
      { width: 1920, height: 1080 },
    )).toThrow(/dimensions/);
  });
  it("rejects cancellation before creating browser resources", async () => {
    const controller = new AbortController();
    controller.abort();
    await expect(inspectExport(new Blob(), controller.signal)).rejects.toMatchObject({ name: "AbortError" });
  });
});
