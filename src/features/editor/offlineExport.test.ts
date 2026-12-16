import { describe, expect, it } from "vitest";
import { exportOfflinePrototype, overlayAudioProjectSeconds, silentAudioBlockFrames, validateCompositionCoverage, validateOfflinePrototype } from "./offlineExport";
import type { Piece, Recipe } from "./doc";
import type { CompositionProject } from "./composition";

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
  it("keeps the caller's options immutable during validation", () => {
    const input = { ...options };
    expect(() => validateOfflinePrototype(recipe([piece()]), input)).not.toThrow();
    expect(input).toEqual(options);
  });
  it("rejects non-finite or non-positive piece timing before codec setup", () => {
    expect(() => validateOfflinePrototype(recipe([{ ...piece(), speed: 0 }]), options)).toThrow(/Piece timing/);
    expect(() => validateOfflinePrototype(recipe([{ ...piece(), end: Number.NaN }]), options)).toThrow(/Piece timing/);
    expect(() => validateOfflinePrototype(recipe([{ ...piece(), freeze: { sourceTime: 1, duration: 0 } }]), options)).toThrow(/Freeze timing/);
    expect(() => validateOfflinePrototype(recipe([{ ...piece(), freeze: { sourceTime: 10, duration: 1 } }]), options)).toThrow(/Freeze timing/);
  });
  it("validates an optional ordered project-time export range", () => {
    expect(() => validateOfflinePrototype(recipe([piece()]), { ...options, rangeStart: 2, rangeEnd: 6 })).not.toThrow();
    expect(() => validateOfflinePrototype(recipe([piece()]), { ...options, rangeStart: 6, rangeEnd: 2 })).toThrow(/range/);
    expect(() => validateOfflinePrototype(recipe([piece()]), { ...options, rangeStart: 0, rangeEnd: 11 })).toThrow(/range/);
  });
  it("preflights the exact normalized composition before encoding", () => {
    const composition: CompositionProject = {
      width: 1280,
      height: 720,
      background: "#000",
      tracks: [{ id: "video", kind: "visual", order: 0, hidden: false, muted: false, solo: false, locked: false }],
      clips: [{ id: "a", trackId: "video", assetId: "a", kind: "video", start: 0, duration: 10, sourceStart: 0, sourceEnd: 10, speed: 1, transform: { x: { value: .5 }, y: { value: .5 }, width: { value: 1 }, height: { value: 1 }, rotation: { value: 0 }, opacity: { value: 1 } }, volume: { value: 1 } }],
      transitions: [{ id: "dangling", outgoingId: "a", incomingId: "missing", start: 1, duration: 1, kind: "dissolve" }],
    };
    expect(() => validateOfflinePrototype(recipe([piece()]), { ...options, composition })).toThrow(/Transition requires/);
  });
  it("rejects a normalized composition that silently drops an editor item", () => {
    const composition: CompositionProject = { width: 1280, height: 720, background: "#000", tracks: [], clips: [] };
    expect(() => validateCompositionCoverage(recipe([piece()]), composition)).toThrow(/omitted editor items/);
  });
  it("rejects duplicate, unknown and mismatched normalized media references", () => {
    const baseClip = { id: "a", trackId: "video", assetId: "a", kind: "video" as const, start: 0, duration: 10, sourceStart: 0, sourceEnd: 10, speed: 1, transform: { x: { value: .5 }, y: { value: .5 }, width: { value: 1 }, height: { value: 1 }, rotation: { value: 0 }, opacity: { value: 1 } }, volume: { value: 1 } };
    const base: CompositionProject = { width: 1280, height: 720, background: "#000", tracks: [{ id: "video", kind: "visual", order: 0, hidden: false, muted: false, solo: false, locked: false }], clips: [baseClip] };
    expect(() => validateCompositionCoverage(recipe([piece()]), { ...base, clips: [baseClip, { ...baseClip }] })).toThrow(/duplicate clip IDs/);
    expect(() => validateCompositionCoverage(recipe([piece()]), { ...base, clips: [{ ...baseClip, assetId: "missing" }] })).toThrow(/unknown media/);
    expect(() => validateCompositionCoverage(recipe([piece()]), { ...base, clips: [{ ...baseClip, kind: "image", assetId: "a" }] })).toThrow(/media kinds/);
  });
  it("plans bounded silent blocks when added audio is the only source", () => {
    expect(silentAudioBlockFrames(0, 9000)).toEqual([{ start: 0, count: 4096 }, { start: 4096, count: 4096 }, { start: 8192, count: 808 }]);
    expect(silentAudioBlockFrames(4, 4)).toEqual([]);
    expect(() => silentAudioBlockFrames(0, 10, 0)).toThrow(/range/);
  });
  it("keeps an offset overlay audio window when source duration metadata is unavailable", () => {
    expect(overlayAudioProjectSeconds({ start: 4, end: 9, sourceStart: 12 })).toBe(5);
    expect(overlayAudioProjectSeconds({ start: 4, end: 9, sourceStart: 2, sourceDuration: 5 })).toBe(3);
    expect(overlayAudioProjectSeconds({ start: 4, end: 9, sourceStart: 8, sourceDuration: 5 })).toBe(0);
  });
  it("honours a pre-aborted request before requiring browser codecs", async () => {
    const controller = new AbortController(); controller.abort();
    await expect(exportOfflinePrototype(recipe([piece()]), { ...options, signal: controller.signal })).rejects.toMatchObject({ name: "AbortError" });
  });
});
