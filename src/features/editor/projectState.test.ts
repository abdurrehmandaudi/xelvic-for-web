import { describe, expect, it } from "vitest";
import type { CompositionClip, CompositionTrack } from "./composition";
import { addProjectTrack, duplicateProjectClip, moveProjectClip, pruneInvalidProjectTransitions, relinkProjectAsset, removeEmptyProjectTrack, removeProjectClip, removeUnusedProjectAssets, renameProjectTrack, reorderProjectTrack, setProjectTrackFlags, validateProject, type StudioProject } from "./projectState";
import { packProject, unpackProject } from "./projectStorage";

const track = (id: string, kind: CompositionTrack["kind"] = "visual"): CompositionTrack => ({ id, kind, order: 0, hidden: false, muted: false, solo: false, locked: false });
const clip: CompositionClip = {
  id: "clip", trackId: "video", assetId: "source", kind: "video", start: 0, duration: 5, sourceStart: 0, sourceEnd: 5, speed: 1,
  transform: { x: { value: .5 }, y: { value: .5 }, width: { value: 1 }, height: { value: 1 }, rotation: { value: 0 }, opacity: { value: 1 } }, volume: { value: 1 },
};
function project(): StudioProject {
  return { id: "project", name: "Project", createdAt: 1, modifiedAt: 2, assets: [{ id: "source", kind: "video", file: new File(["hello"], "source.mp4", { type: "video/mp4", lastModified: 17 }) }],
    composition: { width: 1280, height: 720, background: "black", tracks: [track("video")], clips: [clip] } };
}

describe("multi-track project state", () => {
  it("relinks an unavailable asset while preserving the composition", () => {
    const initial = project();
    const replacement = new File(["new"], "replacement.mp4", { type: "video/mp4" });
    const restored = relinkProjectAsset(initial, "source", replacement);
    expect(restored.composition).toEqual(initial.composition);
    expect(restored.assets[0].file.name).toBe("replacement.mp4");
  });

  it("rejects a relink with an incompatible media kind", () => {
    expect(() => relinkProjectAsset(project(), "source", new File(["audio"], "replacement.mp3", { type: "audio/mpeg" }))).toThrow("Incompatible media");
  });
  it("accepts a valid extension when the browser reports a generic MIME", () => {
    const restored = relinkProjectAsset(project(), "source", new File(["new"], "replacement.mp4", { type: "application/octet-stream" }));
    expect(restored.assets[0].file.name).toBe("replacement.mp4");
  });

  it("prunes unreferenced assets while retaining all referenced sources", () => {
    const initial = { ...project(), assets: [...project().assets, { id: "unused", kind: "video" as const, file: new File(["unused"], "unused.mp4", { type: "video/mp4" }) }] };
    const compacted = removeUnusedProjectAssets(initial);
    expect(compacted.assets.map(asset => asset.id)).toEqual(["source"]);
    expect(compacted.composition.clips).toEqual(initial.composition.clips);
  });

  it("adds, moves and removes empty tracks immutably", () => {
    const initial = project();
    const added = addProjectTrack(initial, track("overlay"));
    const moved = moveProjectClip(added, "clip", "overlay", 3);
    expect(moved.composition.clips[0]).toMatchObject({ trackId: "overlay", start: 3 });
    expect(initial.composition.clips[0]).toMatchObject({ trackId: "video", start: 0 });
    expect(removeEmptyProjectTrack(moved, "video").composition.tracks.map(item => item.id)).toEqual(["overlay"]);
  });
  it("compacts persisted track order after removing an empty middle lane", () => {
    const initial = addProjectTrack(addProjectTrack(project(), { ...track("middle"), order: 0 }), { ...track("last"), order: 0 });
    const compacted = removeEmptyProjectTrack(initial, "middle");
    expect(compacted.composition.tracks.map(item => [item.id, item.order])).toEqual([["video", 0], ["last", 1]]);
  });
  it("protects locked and populated tracks and rejects incompatible moves", () => {
    const initial = project();
    expect(() => removeEmptyProjectTrack(initial, "video")).toThrow("clips first");
    const locked = addProjectTrack(initial, { ...track("locked"), locked: true });
    expect(() => moveProjectClip(locked, "clip", "locked", 0)).toThrow("Unlock");
    expect(() => removeEmptyProjectTrack(locked, "locked")).toThrow("Unlock");
    const audio = addProjectTrack(initial, track("audio", "audio"));
    expect(() => moveProjectClip(audio, "clip", "audio", 0)).toThrow("incompatible");
    expect(() => moveProjectClip(audio, "clip", "video", -1)).toThrow("timing");
  });
  it("does not allow blank track names", () => {
    expect(() => renameProjectTrack(project(), "video", "   ")).toThrow("needs a name");
  });
  it("validates references and kinds rather than accepting missing media", () => {
    const initial = project();
    expect(() => validateProject({ ...initial, assets: [] })).toThrow("Missing media");
    expect(() => validateProject({ ...initial, assets: [{ ...initial.assets[0], kind: "audio" }] })).toThrow("Incompatible media");
  });
  it("assigns a stable order when adding a track from a reused template", () => {
    const initial = project();
    const added = addProjectTrack(initial, { ...track("overlay"), order: 0 });
    expect(added.composition.tracks.map(item => item.order)).toEqual([0, 1]);
    expect(() => validateProject({ ...initial, composition: { ...initial.composition, tracks: [{ ...track("a"), order: 0 }, { ...track("b"), order: 0 }] } })).toThrow("Track orders");
  });
  it("rejects transition IDs that are blank or reused during migration", () => {
    const initial = project();
    const second = { ...clip, id: "clip-2", start: 5 };
    const base = { ...initial, composition: { ...initial.composition, clips: [clip, second] } };
    expect(() => validateProject({ ...base, composition: { ...base.composition, transitions: [{ id: " ", outgoingId: "clip", incomingId: "clip-2", start: 4, duration: 1, kind: "dissolve" as const }] } })).toThrow("Transition IDs");
    expect(() => validateProject({ ...base, composition: { ...base.composition, transitions: [
      { id: "fade", outgoingId: "clip", incomingId: "clip-2", start: 4, duration: 1, kind: "dissolve" as const },
      { id: "fade", outgoingId: "clip", incomingId: "clip-2", start: 4, duration: 1, kind: "dissolve" as const },
    ] } })).toThrow("Transition IDs");
    expect(() => validateProject({ ...base, composition: { ...base.composition, transitions: [null] } } as never)).toThrow("Transition IDs");
    expect(() => validateProject({ ...base, composition: { ...base.composition, transitions: [{ id: "fade", outgoingId: 42, incomingId: "clip-2", start: 4, duration: 1, kind: "dissolve" as const }] } } as never)).toThrow("Transition IDs");
  });
  it("supports immutable track controls and clip duplication/removal", () => {
    const initial = addProjectTrack(project(), track("overlay"));
    const renamed = renameProjectTrack(initial, "overlay", "Foreground");
    const reordered = reorderProjectTrack(renamed, "overlay", 0);
    const duplicated = duplicateProjectClip(reordered, "clip", "overlay", 2, "clip-copy");
    const flagged = setProjectTrackFlags(duplicated, "overlay", { hidden: true, locked: true });
    expect(flagged.composition.tracks[0]).toMatchObject({ id: "overlay", name: "Foreground", hidden: true, locked: true, order: 0 });
    expect(duplicated.composition.clips.map(item => item.id)).toEqual(["clip", "clip-copy"]);
    expect(() => duplicateProjectClip(flagged, "clip", "overlay", 4, "clip-copy-2")).toThrow("Unlock");
    expect(() => removeProjectClip(flagged, "clip-copy")).toThrow("Unlock");
    expect(removeProjectClip(duplicated, "clip-copy").composition.clips.map(item => item.id)).toEqual(["clip"]);
    expect(initial.composition.tracks).toHaveLength(2);
  });
  it("reorders by persisted track order rather than storage-array order", () => {
    const initial = project();
    const extra = { ...track("overlay"), order: 1 };
    const unsorted = { ...initial, composition: { ...initial.composition, tracks: [extra, { ...initial.composition.tracks[0], order: 0 }] } };
    const moved = reorderProjectTrack(unsorted, "video", 1);
    expect(moved.composition.tracks.map(item => [item.id, item.order])).toEqual([["overlay", 0], ["video", 1]]);
  });
  it("removes transitions that reference a removed clip", () => {
    const second = { ...clip, id: "clip-2", start: 5 };
    const withTransition = { ...project(), composition: {
      ...project().composition,
      clips: [clip, second],
      transitions: [{ id: "fade", outgoingId: "clip", incomingId: "clip-2", start: 4, duration: 1, kind: "dissolve" as const }],
    } };
    const next = removeProjectClip(withTransition, "clip");
    expect(next.composition.clips.map(item => item.id)).toEqual(["clip-2"]);
    expect(next.composition.transitions).toEqual([]);
  });
  it("drops only transitions invalidated by a clip move", () => {
    const second = { ...clip, id: "clip-2", start: 4.5 };
    const initial = { ...project(), composition: {
      ...project().composition,
      clips: [clip, second],
      transitions: [{ id: "fade", outgoingId: "clip", incomingId: "clip-2", start: 4.5, duration: .5, kind: "dissolve" as const }],
    } };
    const moved = moveProjectClip(initial, "clip", "video", 8);
    expect(moved.composition.clips.find(item => item.id === "clip")?.start).toBe(8);
    expect(moved.composition.transitions).toEqual([]);
  });
  it("drops malformed or reversed transitions during normalization", () => {
    const second = { ...clip, id: "clip-2", start: 4.5 };
    const initial = { ...project(), composition: {
      ...project().composition,
      clips: [clip, second],
      transitions: [
        { id: "nan", outgoingId: "clip", incomingId: "clip-2", start: Number.NaN, duration: .5, kind: "dissolve" as const },
        { id: "reversed", outgoingId: "clip-2", incomingId: "clip", start: 4.5, duration: .5, kind: "dissolve" as const },
      ],
    } };
    expect(pruneInvalidProjectTransitions(initial).composition.transitions).toEqual([]);
    const malformed = { ...project(), composition: { ...project().composition, transitions: [null, { id: "bad", outgoingId: 42, incomingId: "clip", start: 0, duration: 1, kind: "dissolve" as const }] } };
    expect(pruneInvalidProjectTransitions(malformed as never).composition.transitions).toEqual([]);
  });
});

describe("multi-track project serialization", () => {
  it("round trips timing, tracks and source blobs without object URLs", async () => {
    const initial = addProjectTrack(project(), track("overlay"));
    const packed = packProject("owner", moveProjectClip(initial, "clip", "overlay", 2));
    const restored = unpackProject(packed);
    expect(restored.composition).toEqual(packed.composition);
    expect(restored.assets[0].file.name).toBe("source.mp4");
    expect(restored.assets[0].file.lastModified).toBe(17);
    expect(await restored.assets[0].file.text()).toBe("hello");
    expect(JSON.stringify(packed)).not.toContain("blob:");
  });
  it("rejects unsupported versions and unauthenticated saves", () => {
    const packed = packProject("owner", project());
    expect(() => unpackProject({ ...packed, version: 2 as 1 })).toThrow("Unsupported");
    expect(() => packProject("", project())).toThrow("account");
  });
  it("fails clearly for malformed persisted identity and collections", () => {
    const base = project();
    expect(() => validateProject({ ...base, id: 42 } as never)).toThrow("A project needs an ID and name");
    expect(() => validateProject({ ...base, assets: null } as never)).toThrow("Project media or timeline is invalid");
    expect(() => validateProject({ ...base, assets: [{ ...base.assets[0], id: 42 }] } as never)).toThrow("Asset IDs must be unique");
    expect(() => validateProject({ ...base, assets: [{ ...base.assets[0], id: "  " }] } as never)).toThrow("Asset IDs must be unique");
    expect(() => validateProject({ ...base, composition: { ...base.composition, clips: null } } as never)).toThrow("Project media or timeline is invalid");
    expect(() => validateProject({ ...base, composition: { ...base.composition, tracks: [{ ...base.composition.tracks[0], id: 42 }] } } as never)).toThrow("Track IDs");
    expect(() => validateProject({ ...base, composition: { ...base.composition, clips: [{ ...base.composition.clips[0], trackId: "missing-track" }] } } as never)).toThrow("Unknown track");
  });
  it("rejects unsupported persisted asset, clip and track kinds", () => {
    const base = project();
    expect(() => validateProject({ ...base, assets: [{ ...base.assets[0], kind: "document" }] } as never)).toThrow("Unsupported media kind");
    expect(() => validateProject({ ...base, composition: { ...base.composition, clips: [{ ...base.composition.clips[0], kind: "document" }] } } as never)).toThrow("Project media or timeline");
    expect(() => validateProject({ ...base, composition: { ...base.composition, tracks: [{ ...base.composition.tracks[0], kind: "document" }] } } as never)).toThrow("Track IDs and kinds");
  });
});
