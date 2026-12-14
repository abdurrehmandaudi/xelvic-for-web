import { describe, expect, it } from "vitest";
import type { CompositionClip, CompositionTrack } from "./composition";
import { addProjectTrack, duplicateProjectClip, moveProjectClip, removeEmptyProjectTrack, removeProjectClip, renameProjectTrack, reorderProjectTrack, setProjectTrackFlags, validateProject, type StudioProject } from "./projectState";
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
  it("adds, moves and removes empty tracks immutably", () => {
    const initial = project();
    const added = addProjectTrack(initial, track("overlay"));
    const moved = moveProjectClip(added, "clip", "overlay", 3);
    expect(moved.composition.clips[0]).toMatchObject({ trackId: "overlay", start: 3 });
    expect(initial.composition.clips[0]).toMatchObject({ trackId: "video", start: 0 });
    expect(removeEmptyProjectTrack(moved, "video").composition.tracks.map(item => item.id)).toEqual(["overlay"]);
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
});
