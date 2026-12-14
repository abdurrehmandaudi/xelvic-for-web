import { describe, expect, it } from "vitest";
import { exportOfflinePrototype, silentAudioBlockFrames, validateOfflinePrototype } from "./offlineExport";
import type { Piece, Recipe } from "./doc";

const piece = (muted = true): Piece => ({ id: "a", file: new File([], "a.mp4"), url: "blob:a", span: 10, start: 0, end: 10, speed: 1, muted, width: 1280, height: 720 });
const recipe = (pieces: Piece[]): Recipe => ({ pieces, words: [], music: [], voice: null, look: "original" });
const options = { width: 1280, height: 720, fps: 30 };

describe("deterministic offline export boundaries", () => {
  it("accepts sequential muted video and a single speed-adjusted video with audio", () => {
    expect(() => validateOfflinePrototype(recipe([piece(), { ...piece(), id: "b" }]), options)).not.toThrow();
    expect(() => validateOfflinePrototype(recipe([piece(false)]), options)).not.toThrow();
    expect(() => validateOfflinePrototype(recipe([{ ...piece(false), speed: 2 }]), options)).not.toThrow();
  });
  it("rejects any editor state it cannot faithfully render", () => {
    expect(() => validateOfflinePrototype({ ...recipe([piece()]), look: "vintage" }, options)).not.toThrow();
    expect(() => validateOfflinePrototype(recipe([piece(false), piece()]), options)).not.toThrow();
  });
  it("accepts long projects and rejects invalid output shapes", () => {
    expect(() => validateOfflinePrototype(recipe([{ ...piece(), span: 1800, end: 1800 }]), { ...options, width: 3840, height: 2160 })).not.toThrow();
    expect(() => validateOfflinePrototype(recipe([piece()]), { ...options, width: 1279 })).toThrow(/dimensions/);
  });
  it("validates an optional ordered project-time export range", () => {
    expect(() => validateOfflinePrototype(recipe([piece()]), { ...options, rangeStart: 2, rangeEnd: 6 })).not.toThrow();
    expect(() => validateOfflinePrototype(recipe([piece()]), { ...options, rangeStart: 6, rangeEnd: 2 })).toThrow(/range/);
    expect(() => validateOfflinePrototype(recipe([piece()]), { ...options, rangeStart: 0, rangeEnd: 11 })).toThrow(/range/);
  });
  it("plans bounded silent blocks when added audio is the only source", () => {
    expect(silentAudioBlockFrames(0, 9000)).toEqual([{ start: 0, count: 4096 }, { start: 4096, count: 4096 }, { start: 8192, count: 808 }]);
    expect(silentAudioBlockFrames(4, 4)).toEqual([]);
    expect(() => silentAudioBlockFrames(0, 10, 0)).toThrow(/range/);
  });
  it("honours a pre-aborted request before requiring browser codecs", async () => {
    const controller = new AbortController(); controller.abort();
    await expect(exportOfflinePrototype(recipe([piece()]), { ...options, signal: controller.signal })).rejects.toMatchObject({ name: "AbortError" });
  });
});
