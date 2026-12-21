import { describe, expect, it } from "vitest";
import { canEncodeExport, normalizeExportSettings } from "./exportSettings";

describe("export settings", () => {
  it("supplies publishing defaults for valid canvas dimensions", () => {
    expect(normalizeExportSettings({ width: 640, height: 358, fps: 30 })).toEqual({ format: "mp4", width: 640, height: 358, fps: 30, videoBitrate: 4_000_000, audioBitrate: 128_000 });
  });
  it("accepts common high-frame-rate delivery and rejects unsupported rates", () => {
    expect(normalizeExportSettings({ width: 640, height: 360, fps: 60 }).fps).toBe(60);
    expect(() => normalizeExportSettings({ width: 640, height: 360, fps: 61 })).toThrow(/frame rates/);
    expect(() => normalizeExportSettings({ width: 640, height: 360, fps: 30, videoBitrate: 1 })).toThrow(/bitrate/);
    expect(() => normalizeExportSettings({ width: 640, height: 360, fps: 30, videoBitrate: 4_000_000.5 })).toThrow(/bitrate/);
    expect(() => normalizeExportSettings({ width: 640, height: 360, fps: 30, audioBitrate: 128_000.5 })).toThrow(/bitrate/);
  });
  it("rejects unsupported deterministic formats instead of silently switching", () => {
    expect(() => normalizeExportSettings({ width: 640, height: 360, fps: 30, format: "webm" } as unknown as Parameters<typeof normalizeExportSettings>[0])).toThrow(/MP4 only/);
  });
  it("reports video and audio capabilities independently", async () => {
    const result = await canEncodeExport({ canEncodeVideo: async () => true, canEncodeAudio: async () => false }, normalizeExportSettings({ width: 640, height: 360, fps: 30 }));
    expect(result).toEqual({ video: true, audio: false });
  });
  it("fails closed when a browser capability probe throws", async () => {
    const result = await canEncodeExport({ canEncodeVideo: async () => { throw new TypeError("unsupported dimensions"); }, canEncodeAudio: async () => { throw new TypeError("unsupported codec"); } }, normalizeExportSettings({ width: 640, height: 360, fps: 30 }));
    expect(result).toEqual({ video: false, audio: false });
  });
});
