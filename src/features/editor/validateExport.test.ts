import { afterEach, describe, expect, it, vi } from "vitest";
import { checkExportMetadata, inspectExport } from "./validateExport";

describe("export validation", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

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
  it("rejects invalid inspection timeouts before creating browser resources", async () => {
    await expect(inspectExport(new Blob(), undefined, 0)).rejects.toThrow("timeout must be positive");
    await expect(inspectExport(new Blob(), undefined, Number.NaN)).rejects.toThrow("timeout must be positive");
  });

  it("reads encoded metadata and revokes the temporary object URL", async () => {
    const revokeObjectURL = vi.fn();
    const load = vi.fn();
    class FakeVideo {
      duration = 12.5;
      videoWidth = 1280;
      videoHeight = 720;
      preload = "";
      onloadedmetadata: (() => void) | null = null;
      onerror: (() => void) | null = null;
      removeAttribute = vi.fn();
      load = load;
      set src(value: string) {
        expect(value).toBe("blob:encoded-export");
        queueMicrotask(() => this.onloadedmetadata?.());
      }
    }
    vi.stubGlobal("URL", { createObjectURL: vi.fn(() => "blob:encoded-export"), revokeObjectURL });
    vi.stubGlobal("document", { createElement: vi.fn(() => new FakeVideo()) });

    await expect(inspectExport(new Blob())).resolves.toEqual({ duration: 12.5, width: 1280, height: 720 });
    expect(revokeObjectURL).toHaveBeenCalledWith("blob:encoded-export");
    expect(load).toHaveBeenCalledTimes(1);
  });

  it("rejects decoder errors and still releases the temporary URL", async () => {
    const revokeObjectURL = vi.fn();
    class FakeVideo {
      duration = NaN;
      videoWidth = 0;
      videoHeight = 0;
      preload = "";
      onloadedmetadata: (() => void) | null = null;
      onerror: (() => void) | null = null;
      removeAttribute = vi.fn();
      load = vi.fn();
      set src(_value: string) {
        queueMicrotask(() => this.onerror?.());
      }
    }
    vi.stubGlobal("URL", { createObjectURL: vi.fn(() => "blob:broken-export"), revokeObjectURL });
    vi.stubGlobal("document", { createElement: vi.fn(() => new FakeVideo()) });

    await expect(inspectExport(new Blob())).rejects.toThrow("could not be read");
    expect(revokeObjectURL).toHaveBeenCalledWith("blob:broken-export");
  });
});
