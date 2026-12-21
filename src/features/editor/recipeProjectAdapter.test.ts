import { describe, expect, it } from "vitest";
import { migrateLegacyDraft, recipeToStudioProject, studioProjectDuration, pieceProjectTime } from "./recipeProjectAdapter";
import type { Recipe } from "./doc";

const video = (id: string): File => new File(["video"], `${id}.mp4`, { type: "video/mp4" });
const recipe = (): Recipe => {
  const file = video("main");
  return { pieces: [{ id: "main", file, url: "blob:main", span: 4, start: 0, end: 4, speed: 1, muted: false, width: 1280, height: 720 }], overlays: [{ id: "ov", file: video("ov"), url: "blob:ov", kind: "video", sourceDuration: 2, start: 1, end: 3, x: .5, y: .5, width: .25, height: .25, opacity: .4, rotation: 18 }], words: [{ id: "caption", text: "Hello", x: .5, y: .8, size: 40, color: "#fff", start: 1, end: 2 }], look: "natural", background: "#14213d", music: [], voice: null };
};

describe("legacy Recipe migration", () => {
  it("creates one normalized project with assets, visual tracks, text and overlays", () => {
    const project = recipeToStudioProject(recipe(), { id: "p1", name: "Draft", width: 640, height: 360, now: 10 });
    expect(project.composition.tracks.filter(t => t.kind === "visual")).toHaveLength(3);
    expect(project.composition.clips.map(c => c.kind)).toEqual(["video", "video", "text"]);
    expect(project.assets.map(a => a.id)).toEqual(["main", "ov"]);
    expect(project.composition.clips.find(c => c.id === "ov")?.transform.opacity.value).toBe(.4);
    expect(project.composition.clips.find(c => c.id === "ov")?.transform.rotation.value).toBe(18);
    expect(project.composition.background).toBe("#14213d");
    expect(studioProjectDuration(project)).toBe(4);
  });
  it("preserves sequential piece start and uses explicit project timing for layers", () => {
    const source = recipe();
    source.pieces.push({ ...source.pieces[0], id: "second", file: video("second"), url: "blob:second", start: 1, end: 3, span: 3, speed: 2 });
    const project = recipeToStudioProject(source, { id: "p1", name: "Draft", width: 640, height: 360 });
    expect(project.composition.clips.find(c => c.id === "second")?.start).toBe(4);
    expect(project.composition.clips.find(c => c.id === "ov")?.start).toBe(1);
    expect(pieceProjectTime(source.pieces, "second")).toBe(4);
  });
  it("preserves trimmed audio source offsets in the normalized project", () => {
    const source = recipe();
    source.music = [{ id: "music", file: new File(["audio"], "music.wav", { type: "audio/wav" }), url: "blob:music", gain: .8, at: 2, seconds: 3, sourceStart: 1.25 }];
    const project = recipeToStudioProject(source, { id: "p1", name: "Draft", width: 640, height: 360 });
    const music = project.composition.clips.find(c => c.id === "music");
    expect(music?.start).toBe(2);
    expect(music?.sourceStart).toBe(1.25);
    expect(music?.sourceEnd).toBe(4.25);
  });
  it("preserves trimmed overlay source offsets in the normalized project", () => {
    const source = recipe();
    source.overlays![0].sourceStart = 1.25;
    source.overlays![0].sourceDuration = 2;
    const project = recipeToStudioProject(source, { id: "p1", name: "Draft", width: 640, height: 360 });
    const overlay = project.composition.clips.find(c => c.id === "ov");
    expect(overlay?.sourceStart).toBe(1.25);
    expect(overlay?.sourceEnd).toBe(3.25);
  });
  it("carries audio gain automation into normalized volume keyframes", () => {
    const source = recipe();
    source.music = [{ id: "music", file: new File(["audio"], "music.wav", { type: "audio/wav" }), url: "blob:music", gain: .8, at: 0, seconds: 3, keyframes: [{ time: 0, value: .2, interpolation: "linear" }, { time: 2, value: .9, interpolation: "ease-out" }] }];
    const project = recipeToStudioProject(source, { id: "p1", name: "Draft", width: 640, height: 360 });
    expect(project.composition.clips.find(c => c.id === "music")?.volume.keyframes?.[1].interpolation).toBe("ease-out");
  });
  it("carries audio pan into the normalized composition contract", () => {
    const source = recipe();
    source.music = [{ id: "pan", file: new File(["audio"], "pan.wav", { type: "audio/wav" }), url: "blob:pan", gain: .8, pan: -.75, panKeyframes: [{ time: 1, value: .5, interpolation: "ease-in" }], at: 0, seconds: 3 }];
    const project = recipeToStudioProject(source, { id: "p", name: "Pan", width: 1280, height: 720, now: 1 });
    expect(project.composition.clips.find(c => c.id === "pan")?.pan?.value).toBeCloseTo(-.75);
    expect(project.composition.clips.find(c => c.id === "pan")?.pan?.keyframes?.[0].interpolation).toBe("ease-in");
  });
  it("carries audio fade envelopes into the normalized composition contract", () => {
    const source = recipe();
    source.music = [{ id: "fade", file: new File(["audio"], "fade.wav", { type: "audio/wav" }), url: "blob:fade", gain: 1, at: 0, seconds: 3, fadeIn: .4, fadeOut: .6 }];
    const project = recipeToStudioProject(source, { id: "p1", name: "Draft", width: 640, height: 360 });
    expect(project.composition.clips.find(c => c.id === "fade")).toMatchObject({ fadeIn: .4, fadeOut: .6 });
  });
  it("carries primary canvas transforms into the normalized clip", () => {
    const source = recipe();
    source.pieces[0].transform = { x: .1, y: -.05, scale: 1.4, rotation: 12, flipX: true };
    const project = recipeToStudioProject(source, { id: "p1", name: "Draft", width: 640, height: 360 });
    const primary = project.composition.clips.find(c => c.id === "main");
    expect(primary?.transform.x.value).toBeCloseTo(.6);
    expect(primary?.transform.y.value).toBeCloseTo(.45);
    expect(primary?.transform.rotation.value).toBe(12);
    expect(primary?.transform.flipX).toBe(true);
  });
  it("carries overlay transform keyframes into normalized animated properties", () => {
    const source = recipe();
    source.overlays![0].keyframes = { x: [{ time: 1, value: .2, interpolation: "ease-in" }], opacity: [{ time: 1, value: .1, interpolation: "hold" }] };
    const project = recipeToStudioProject(source, { id: "p1", name: "Draft", width: 640, height: 360 });
    const overlay = project.composition.clips.find(c => c.id === "ov");
    expect(overlay?.transform.x.keyframes?.[0].value).toBeCloseTo(.2);
    expect(overlay?.transform.opacity.keyframes?.[0].interpolation).toBe("hold");
  });
  it("carries overlay mask metadata into normalized composition transforms", () => {
    const source = recipe();
    source.overlays![0].mask = "linear";
    source.overlays![0].blendMode = "screen";
    source.overlays![0].maskProgress = .35;
    source.overlays![0].maskInvert = true;
    source.overlays![0].maskFeather = 6;
    const project = recipeToStudioProject(source, { id: "p1", name: "Draft", width: 640, height: 360 });
    const transform = project.composition.clips.find(c => c.id === "ov")?.transform;
    expect(transform?.mask).toBe("linear");
    expect(transform?.maskProgress).toBe(.35);
    expect(transform?.maskInvert).toBe(true);
    expect(transform?.maskFeather).toBe(6);
    expect(transform?.blendMode).toBe("screen");
  });
  it("carries chroma-key metadata for moving video overlays into normalized clips", () => {
    const source = recipe();
    source.overlays![0].chromaKey = { color: "#00ff00", tolerance: .18, softness: .06 };
    const project = recipeToStudioProject(source, { id: "p1", name: "Draft", width: 640, height: 360 });
    expect(project.composition.clips.find(c => c.id === "ov")?.chromaKey).toEqual(source.overlays![0].chromaKey);
  });
  it("preserves per-clip color adjustments for primary and overlay media", () => {
    const source = recipe();
    source.pieces[0].adjustments = { exposure: .4, temperature: -.2, hue: 12 };
    source.overlays![0].adjustments = { highlights: .25, shadows: -.35, grain: .1 };
    source.pieces[0].adjustmentKeyframes = { exposure: [{ time: 0, value: 0, interpolation: "linear" }, { time: 2, value: .8, interpolation: "linear" }] };
    source.overlays![0].adjustmentKeyframes = { highlights: [{ time: 1, value: 0, interpolation: "linear" }, { time: 3, value: .5, interpolation: "linear" }] };
    const project = recipeToStudioProject(source, { id: "p1", name: "Draft", width: 640, height: 360 });
    expect(project.composition.clips.find(c => c.id === "main")?.adjustments).toEqual({ exposure: .4, temperature: -.2, hue: 12 });
    expect(project.composition.clips.find(c => c.id === "ov")?.adjustments).toEqual({ highlights: .25, shadows: -.35, grain: .1 });
    expect(project.composition.clips.find(c => c.id === "main")?.adjustmentKeyframes?.exposure).toHaveLength(2);
    expect(project.composition.clips.find(c => c.id === "ov")?.adjustmentKeyframes?.highlights).toHaveLength(2);
  });
  it("carries rich text styling into normalized text clips", () => {
    const source = recipe();
    source.words[0] = { ...source.words[0], size: 54, font: "Georgia", fontWeight: 500, italic: true, align: "left", background: "#111827", strokeColor: "#000000", strokeWidth: 2, shadowBlur: 9, rotation: 12 };
    const text = recipeToStudioProject(source, { id: "p1", name: "Draft", width: 640, height: 360 }).composition.clips.find(c => c.id === "caption");
    expect(text?.textStyle).toMatchObject({ size: 54, font: "Georgia", fontWeight: 500, italic: true, align: "left", background: "#111827", strokeWidth: 2, shadowBlur: 9 });
    expect(text?.transform.rotation.value).toBe(12);
  });
  it("preserves built-in graphic overlay metadata", () => {
    const source = recipe();
    source.overlays![0] = { ...source.overlays![0], kind: "shape", shape: "arrow", shapeColor: "#22d3ee" };
    const graphic = recipeToStudioProject(source, { id: "p1", name: "Draft", width: 640, height: 360 }).composition.clips.find(c => c.id === "ov");
    expect(graphic).toMatchObject({ shape: "arrow", shapeColor: "#22d3ee" });
  });
  it("migrates legacy layout metadata without dropping recipe assets or edits", () => {
    const source = recipe();
    source.music = [{ id: "music", file: new File(["audio"], "music.wav", { type: "audio/wav" }), url: "blob:music", gain: .7, at: 1, seconds: 2 }];
    const migrated = migrateLegacyDraft(source, {
      trackFlags: { "overlay-ov": { hidden: true }, "audio-music": { muted: true } },
      trackOrder: ["audio-music", "primary-video", "overlay-ov", "text-overlay"],
      trackHeights: {}, clipTrackOverrides: { ov: "overlay-ov" }, clipGroups: { ov: "group-1" },
      trackNames: { "audio-music": "Music" }, transitions: [],
    }, { id: "migrated", name: "Migrated", width: 640, height: 360, now: 20 });
    expect(migrated.assets.map(asset => asset.id)).toEqual(["main", "ov", "music"]);
    expect(migrated.composition.tracks.find(track => track.id === "audio-music")).toMatchObject({ name: "Music", muted: true, order: 0 });
    expect(migrated.composition.tracks.find(track => track.id === "overlay-ov")).toMatchObject({ hidden: true, order: 2 });
    expect(migrated.composition.clips.find(clip => clip.id === "ov")).toMatchObject({ groupId: "group-1", trackId: "overlay-ov" });
    expect(migrated.composition.transitions).toEqual([]);
  });
  it("recovers a legacy draft when optional layout maps are missing", () => {
    const migrated = migrateLegacyDraft(recipe(), { trackFlags: undefined, trackOrder: undefined, clipTrackOverrides: undefined, clipGroups: undefined } as never, { id: "legacy", name: "Legacy", width: 640, height: 360 });
    expect(migrated.composition.tracks.length).toBeGreaterThan(0);
    expect(migrated.composition.clips.map(clip => clip.id)).toContain("main");
  });
  it("ignores malformed legacy track names while recovering the draft", () => {
    const migrated = migrateLegacyDraft(recipe(), {
      trackFlags: {}, trackOrder: [], trackHeights: {}, clipTrackOverrides: {}, clipGroups: {},
      trackNames: { "primary-video": 42 } as never,
    }, { id: "legacy-malformed", name: "Legacy", width: 640, height: 360 });
    expect(migrated.composition.tracks.find(track => track.id === "primary-video")).not.toHaveProperty("name");
  });
  it("ignores malformed or duplicate legacy extra tracks while recovering the draft", () => {
    const migrated = migrateLegacyDraft(recipe(), {
      trackFlags: {}, trackOrder: [], trackHeights: {}, clipTrackOverrides: {}, clipGroups: {},
      extraTracks: [
        { id: "primary-video", kind: "visual", order: 99, hidden: false, muted: false, solo: false, locked: false },
        { id: "custom-audio", kind: "audio", order: 1, hidden: 0 as never, muted: false, solo: false, locked: false },
        { id: "bad-kind", kind: "text" as never, order: 2, hidden: false, muted: false, solo: false, locked: false },
        { id: "", kind: "visual", order: 3, hidden: false, muted: false, solo: false, locked: false },
      ] as never,
    }, { id: "legacy-extra-tracks", name: "Legacy", width: 640, height: 360 });
    expect(migrated.composition.tracks.map(track => track.id)).toContain("custom-audio");
    expect(migrated.composition.tracks.map(track => track.id)).not.toContain("bad-kind");
    expect(migrated.composition.tracks.filter(track => track.id === "primary-video")).toHaveLength(1);
    expect(migrated.composition.tracks.every(track => Number.isInteger(track.order))).toBe(true);
  });
  it("drops malformed, duplicate and stale legacy transitions while recovering", () => {
    const migrated = migrateLegacyDraft(recipe(), {
      trackFlags: {}, trackOrder: [], trackHeights: {}, clipTrackOverrides: {}, clipGroups: {},
      transitions: [
        null,
        { id: "bad", outgoingId: "main", incomingId: "missing", start: 0, duration: 1, kind: "dissolve" },
        { id: "same", outgoingId: "main", incomingId: "missing", start: 0, duration: 1, kind: "dissolve" },
        { id: "same", outgoingId: "main", incomingId: "missing", start: 0, duration: 1, kind: "dissolve" },
        { id: "nan", outgoingId: "main", incomingId: "ov", start: Number.NaN, duration: 1, kind: "dissolve" },
      ] as never,
    }, { id: "legacy-transitions", name: "Legacy", width: 640, height: 360 });
    expect(migrated.composition.transitions).toEqual([]);
  });
  it("rejects duplicate IDs across recipe media layers at the normalized boundary", () => {
    const source = recipe();
    source.overlays![0] = { ...source.overlays![0], id: "main" };
    expect(() => recipeToStudioProject(source, { id: "duplicate", name: "Duplicate", width: 640, height: 360 })).toThrow(/Asset IDs must be unique/);
  });
});
