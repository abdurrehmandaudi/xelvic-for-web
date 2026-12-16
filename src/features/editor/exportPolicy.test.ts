import { describe, expect, it } from "vitest";
import { applyExportTimelinePolicy, applyExportTrackPolicy, isVisualClipVisible, visibleOverlaysInTrackOrder, visibleWordsInTrackOrder } from "./exportPolicy";
import type { Recipe } from "./doc";
import type { CompositionProject } from "./composition";

const file = (name: string, type: string) => new File([name], name, { type });
const recipe: Recipe = {
  pieces: [{ id: "piece", file: file("piece.mp4", "video/mp4"), url: "blob:piece", span: 4, start: 0, end: 4, speed: 1, muted: false, width: 640, height: 360 }],
  overlays: [
    { id: "hidden", file: file("hidden.png", "image/png"), url: "blob:hidden", kind: "image", start: 0, end: 2, x: 0, y: 0, width: .2, height: .2 },
    { id: "visible", file: file("visible.mp4", "video/mp4"), url: "blob:visible", kind: "video", audio: true, sourceDuration: 2, start: 0, end: 2, x: 0, y: 0, width: .2, height: .2 },
  ],
  words: [{ id: "word", text: "caption", x: .5, y: .5, size: 40, color: "white" }], look: "original",
  music: [{ id: "music", file: file("music.wav", "audio/wav"), url: "blob:music", gain: 1, at: 0, seconds: 2 }],
  voice: null,
};
const base = (tracks: CompositionProject["tracks"]): CompositionProject => ({ width: 640, height: 360, background: "black", tracks, clips: [
  { id: "piece", trackId: "primary-video", assetId: "piece", kind: "video", start: 0, duration: 4, sourceStart: 0, sourceEnd: 4, speed: 1, transform: { x: { value: .5 }, y: { value: .5 }, width: { value: 1 }, height: { value: 1 }, rotation: { value: 0 }, opacity: { value: 1 } }, volume: { value: 1 } },
  { id: "hidden", trackId: "hidden-track", assetId: "hidden", kind: "image", start: 0, duration: 2, sourceStart: 0, sourceEnd: 2, speed: 1, transform: { x: { value: .1 }, y: { value: .1 }, width: { value: .2 }, height: { value: .2 }, rotation: { value: 0 }, opacity: { value: 1 } }, volume: { value: 0 } },
  { id: "visible", trackId: "visible-track", assetId: "visible", kind: "video", start: 0, duration: 2, sourceStart: 0, sourceEnd: 2, speed: 1, transform: { x: { value: .1 }, y: { value: .1 }, width: { value: .2 }, height: { value: .2 }, rotation: { value: 0 }, opacity: { value: 1 } }, volume: { value: 1 } },
  { id: "music", trackId: "music-track", assetId: "music", kind: "audio", start: 0, duration: 2, sourceStart: 0, sourceEnd: 2, speed: 1, transform: { x: { value: .5 }, y: { value: .5 }, width: { value: 1 }, height: { value: 1 }, rotation: { value: 0 }, opacity: { value: 1 } }, volume: { value: 1 } },
] });

describe("export track policy", () => {
  it("hides only the primary image while leaving its audio policy independent", () => {
    const composition = base([{ id: "primary-video", kind: "visual", order: 0, hidden: true, muted: false, solo: false, locked: false }]);
    expect(isVisualClipVisible("piece", composition)).toBe(false);
    expect(applyExportTrackPolicy(recipe, composition).pieces[0].muted).toBe(false);
    expect(isVisualClipVisible("piece")).toBe(true);
  });
  it("uses each caption's actual assigned track for visibility", () => {
    const composition = base([
      { id: "primary-video", kind: "visual", order: 0, hidden: false, muted: false, solo: false, locked: false },
      { id: "text-overlay", kind: "visual", order: 1, hidden: true, muted: false, solo: false, locked: false },
      { id: "captions", kind: "visual", order: 2, hidden: false, muted: false, solo: false, locked: false },
    ]);
    const template = composition.clips[0];
    composition.clips = [...composition.clips, { ...template, id: "word", assetId: "word", kind: "text", trackId: "captions" }];
    expect(visibleWordsInTrackOrder(recipe.words, composition)).toHaveLength(1);
    expect(applyExportTrackPolicy(recipe, composition).words).toHaveLength(1);
    composition.tracks = composition.tracks.map(track => track.id === "captions" ? { ...track, hidden: true } : track);
    expect(visibleWordsInTrackOrder(recipe.words, composition)).toHaveLength(0);
    expect(applyExportTrackPolicy(recipe, composition).words).toHaveLength(0);
  });
  it("uses the same visible stacking order for preview and export", () => {
    const composition = base([
      { id: "primary-video", kind: "visual", order: 0, hidden: false, muted: false, solo: false, locked: false },
      { id: "hidden-track", kind: "visual", order: 3, hidden: false, muted: false, solo: false, locked: false },
      { id: "visible-track", kind: "visual", order: 1, hidden: false, muted: false, solo: false, locked: false },
      { id: "music-track", kind: "audio", order: 4, hidden: false, muted: false, solo: false, locked: false },
    ]);
    const preview = visibleOverlaysInTrackOrder(recipe.overlays!, composition).map(item => item.id);
    expect(preview).toEqual(["visible", "hidden"]);
    expect(applyExportTrackPolicy(recipe, composition).overlays?.map(item => item.id)).toEqual(preview);
    expect(recipe.overlays?.map(item => item.id)).toEqual(["hidden", "visible"]);
  });
  it("filters hidden visuals and muted audio without mutating the recipe", () => {
    const composition = base([
      { id: "primary-video", kind: "visual", order: 0, hidden: false, muted: true, solo: false, locked: false },
      { id: "hidden-track", kind: "visual", order: 1, hidden: true, muted: false, solo: false, locked: false },
      { id: "visible-track", kind: "visual", order: 2, hidden: false, muted: false, solo: false, locked: false },
      { id: "music-track", kind: "audio", order: 3, hidden: false, muted: true, solo: false, locked: false },
    ]);
    const next = applyExportTrackPolicy(recipe, composition);
    expect(next.pieces[0].muted).toBe(true);
    expect(next.overlays?.map(item => item.id)).toEqual(["visible"]);
    expect(next.music).toHaveLength(0);
    expect(recipe.overlays).toHaveLength(2);
  });
  it("fails closed for stale clips or tracks during normalized recovery", () => {
    const composition = base([{ id: "primary-video", kind: "visual", order: 0, hidden: false, muted: false, solo: false, locked: false }]);
    expect(isVisualClipVisible("missing", composition)).toBe(false);
    expect(visibleOverlaysInTrackOrder(recipe.overlays!, composition)).toEqual([]);
    expect(visibleWordsInTrackOrder(recipe.words, composition)).toEqual([]);
  });
  it("does not render visual IDs assigned to audio tracks", () => {
    const composition = base([
      { id: "primary-video", kind: "visual", order: 0, hidden: false, muted: false, solo: false, locked: false },
      { id: "audio-track", kind: "audio", order: 1, hidden: false, muted: false, solo: false, locked: false },
    ]);
    composition.clips = composition.clips.map(clip => clip.id === "visible" ? { ...clip, trackId: "audio-track" } : clip);
    expect(isVisualClipVisible("visible", composition)).toBe(false);
    expect(visibleOverlaysInTrackOrder(recipe.overlays!, composition)).toEqual([]);
  });
  it("does not render non-visual clip kinds even on a visual track", () => {
    const composition = base([
      { id: "primary-video", kind: "visual", order: 0, hidden: false, muted: false, solo: false, locked: false },
      { id: "visible-track", kind: "visual", order: 1, hidden: false, muted: false, solo: false, locked: false },
    ]);
    composition.clips = composition.clips.map(clip => clip.id === "visible" ? { ...clip, kind: "audio" as const } : clip);
    expect(isVisualClipVisible("visible", composition)).toBe(false);
    expect(visibleOverlaysInTrackOrder(recipe.overlays!, composition)).toEqual([]);
  });
  it("retains hidden video audio while keeping the video invisible, and respects mute", () => {
    const composition = base([
      { id: "primary-video", kind: "visual", order: 0, hidden: false, muted: false, solo: false, locked: false },
      { id: "visible-track", kind: "visual", order: 1, hidden: true, muted: false, solo: false, locked: false },
    ]);
    const hidden = applyExportTrackPolicy(recipe, composition).overlays!.find(overlay => overlay.id === "visible");
    expect(hidden?.audio).toBe(true);
    expect(isVisualClipVisible("visible", composition)).toBe(false);
    composition.tracks[1].muted = true;
    expect(applyExportTrackPolicy(recipe, composition).overlays?.some(overlay => overlay.id === "visible")).toBe(false);
  });
  it("applies the assigned track's mute state to a moved primary clip", () => {
    const composition = base([
      { id: "primary-video", kind: "visual", order: 0, hidden: false, muted: false, solo: false, locked: false },
      { id: "other-video", kind: "visual", order: 1, hidden: false, muted: true, solo: false, locked: false },
    ]);
    composition.clips[0].trackId = "other-video";
    expect(applyExportTrackPolicy(recipe, composition).pieces[0].muted).toBe(true);
  });
  it("projects normalized layer moves into the encoder snapshot", () => {
    const composition = base([
      { id: "primary-video", kind: "visual", order: 0, hidden: false, muted: false, solo: false, locked: false },
      { id: "hidden-track", kind: "visual", order: 1, hidden: false, muted: false, solo: false, locked: false },
      { id: "visible-track", kind: "visual", order: 2, hidden: false, muted: false, solo: false, locked: false },
      { id: "music-track", kind: "audio", order: 3, hidden: false, muted: false, solo: false, locked: false },
    ]);
    composition.clips.find(clip => clip.id === "visible")!.start = 3;
    composition.clips.find(clip => clip.id === "visible")!.duration = 1.25;
    composition.clips.find(clip => clip.id === "visible")!.sourceStart = 0.5;
    composition.clips.find(clip => clip.id === "music")!.start = 1.5;
    composition.clips.find(clip => clip.id === "music")!.duration = 0.75;
    const word = { id: "word", assetId: "word", trackId: "text-overlay", kind: "text" as const, start: 2, duration: 0.5, sourceStart: 0, sourceEnd: 0.5, speed: 1, transform: { x: { value: .5 }, y: { value: .5 }, width: { value: 1 }, height: { value: 1 }, rotation: { value: 0 }, opacity: { value: 1 } }, volume: { value: 0 } };
    const mutableTracks = [...composition.tracks];
    const mutableClips = [...composition.clips];
    mutableTracks.push({ id: "text-overlay", kind: "visual", order: 4, hidden: false, muted: false, solo: false, locked: false });
    mutableClips.push(word);
    const next = applyExportTimelinePolicy(recipe, { ...composition, tracks: mutableTracks, clips: mutableClips });
    expect(next.overlays?.find(item => item.id === "visible")).toMatchObject({ start: 3, end: 4.25, sourceStart: .5 });
    expect(next.music[0]).toMatchObject({ at: 1.5, seconds: .75 });
    expect(next.words[0]).toMatchObject({ start: 2, end: 2.5 });
    expect(recipe.overlays?.find(item => item.id === "visible")?.start).toBe(0);
  });
  it("keeps automation aligned when normalized timing moves a layer", () => {
    const timedRecipe: Recipe = {
      ...recipe,
      overlays: recipe.overlays?.map(item => item.id === "visible" ? {
        ...item,
        keyframes: { x: [{ time: 0.5, value: 0.1, interpolation: "linear" as const }] },
        effectKeyframes: [{ time: 0.5, value: 0.2, interpolation: "linear" as const }],
      } : item),
      music: recipe.music.map(layer => ({ ...layer, keyframes: [{ time: 0.5, value: 0.4, interpolation: "linear" as const }], panKeyframes: [{ time: 0.5, value: 0, interpolation: "linear" as const }] })),
    };
    const composition = base([
      { id: "primary-video", kind: "visual", order: 0, hidden: false, muted: false, solo: false, locked: false },
      { id: "visible-track", kind: "visual", order: 1, hidden: false, muted: false, solo: false, locked: false },
      { id: "music-track", kind: "audio", order: 2, hidden: false, muted: false, solo: false, locked: false },
    ]);
    composition.clips.find(clip => clip.id === "visible")!.start = 2;
    composition.clips.find(clip => clip.id === "music")!.start = 1.5;
    const next = applyExportTimelinePolicy(timedRecipe, composition);
    expect(next.overlays?.find(item => item.id === "visible")?.keyframes?.x?.[0].time).toBe(2.5);
    expect(next.overlays?.find(item => item.id === "visible")?.effectKeyframes?.[0].time).toBe(2.5);
    expect(next.music[0].keyframes?.[0].time).toBe(2);
    expect(next.music[0].panKeyframes?.[0].time).toBe(2);
    expect(timedRecipe.music[0].keyframes?.[0].time).toBe(0.5);
  });
});
