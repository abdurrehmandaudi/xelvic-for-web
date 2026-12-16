import { afterEach, describe, expect, it, vi } from "vitest";
import { recorderType } from "./doc";

afterEach(() => vi.unstubAllGlobals());

describe("editor export format detection", () => {
  it("returns no format when MediaRecorder is unavailable", () => {
    vi.stubGlobal("MediaRecorder", undefined);
    expect(recorderType()).toBeNull();
  });

  it("does not offer WebM when only WebM is supported", () => {
    const supports = vi.fn((mime: string) => mime.startsWith("video/webm"));
    vi.stubGlobal("MediaRecorder", { isTypeSupported: supports });
    expect(recorderType()).toBeNull();
    expect(supports.mock.calls.every(([mime]) => mime.startsWith("video/mp4"))).toBe(true);
  });

  it("prefers explicitly supported H.264 and AAC", () => {
    vi.stubGlobal("MediaRecorder", { isTypeSupported: () => true });
    expect(recorderType()).toBe("video/mp4;codecs=avc1.42E01E,mp4a.40.2");
  });

  it("falls back to generic MP4 when explicit codecs are unavailable", () => {
    vi.stubGlobal("MediaRecorder", { isTypeSupported: (mime: string) => mime === "video/mp4" });
    expect(recorderType()).toBe("video/mp4");
  });

  it("handles an exception from browser capability detection", () => {
    vi.stubGlobal("MediaRecorder", { isTypeSupported: () => { throw new Error("not supported"); } });
    expect(recorderType()).toBeNull();
  });
});
