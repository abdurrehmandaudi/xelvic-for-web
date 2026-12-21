import { describe, expect, it } from "vitest";
import { addTimelineMarker, createMultiTrackTimeline, deleteTimelineTrack, moveTimelineSelection, removeTimelineMarker, rippleDeleteTimelineSelection, rippleTimelineSelection, selectTimelineClips, setTimelineRange, snapTimelineTime, timelineGaps, timelineRows } from "./multiTrackTimeline";
import type { StudioProject } from "./projectState";

const project = (): StudioProject => {
  const file = new File(["x"], "clip.mp4", { type: "video/mp4" });
  const visual = { id: "v", kind: "visual" as const, order: 0, hidden: false, muted: false, solo: false, locked: false };
  const audio = { id: "a", kind: "audio" as const, order: 1, hidden: false, muted: false, solo: false, locked: false };
  const transform = { x: { value: .5 }, y: { value: .5 }, width: { value: 1 }, height: { value: 1 }, rotation: { value: 0 }, opacity: { value: 1 } };
  return { id: "p", name: "P", createdAt: 1, modifiedAt: 1, assets: [{ id: "asset", kind: "video", file }], composition: { width: 640, height: 360, background: "black", tracks: [visual, audio], clips: [{ id: "one", trackId: "v", assetId: "asset", kind: "video", start: 0, duration: 2, sourceStart: 0, sourceEnd: 2, speed: 1, transform, volume: { value: 1 }}] } };
};

describe("active multi-track timeline state", () => {
  it("keeps markers sorted, clamped and deduplicated", () => {
    expect(addTimelineMarker([2, 0], 4, 3)).toEqual([0, 2, 3]);
    expect(addTimelineMarker([0, 2], 2.02, 3)).toEqual([0, 2]);
    expect(removeTimelineMarker([0, 2, 3], 2.02)).toEqual([0, 3]);
    expect(addTimelineMarker([1], 1, 2, 0)).toEqual([1]);
    expect(removeTimelineMarker([1, 2], 1, 0)).toEqual([2]);
  });
  it("keeps in and out points ordered within the project", () => {
    const range = setTimelineRange({}, "out", 8, 10);
    expect(setTimelineRange(range, "in", 12, 10)).toEqual({ inPoint: 8, outPoint: 8 });
    expect(setTimelineRange({}, "in", 4, 10)).toEqual({ inPoint: 4 });
    expect(setTimelineRange({ inPoint: 4 }, "out", 2, 10)).toEqual({ inPoint: 4, outPoint: 4 });
  });
  it("clamps restored range endpoints when project duration shrinks", () => {
    expect(setTimelineRange({ inPoint: 2, outPoint: 20 }, "in", 1, 5)).toEqual({ inPoint: 1, outPoint: 5 });
    expect(setTimelineRange({ inPoint: 20, outPoint: 30 }, "out", 1, 5)).toEqual({ inPoint: 5, outPoint: 5 });
  });
  it("groups rows by ordered tracks and selects valid clips", () => {
    const state = createMultiTrackTimeline(project());
    expect(timelineRows(state.project).map(row => row.track.id)).toEqual(["v", "a"]);
    expect(selectTimelineClips(state, ["one", "missing"]).selectedClipIds).toEqual(["one"]);
    expect(selectTimelineClips(state, ["one"], true).selectedClipIds).toEqual(["one"]);
  });
  it("deletes only empty tracks and compacts remaining order", () => {
    const base = project();
    const custom = { id: "custom-empty", kind: "visual" as const, order: 2, hidden: false, muted: false, solo: false, locked: false };
    const next = deleteTimelineTrack({ ...base, composition: { ...base.composition, tracks: [...base.composition.tracks, custom] } }, custom.id);
    expect(next.composition.tracks.map(track => [track.id, track.order])).toEqual([["v", 0], ["a", 1]]);
    expect(() => deleteTimelineTrack(base, "v")).toThrow("Built-in tracks");
    expect(() => deleteTimelineTrack({ ...base, composition: { ...base.composition, tracks: [...base.composition.tracks, { ...custom, locked: true }] } }, custom.id)).toThrow("Unlock");
  });
  it("normalizes restored selection, track and playhead state", () => {
    const state = createMultiTrackTimeline(project(), { selectedClipIds: ["one", "one", "missing"], selectedTrackId: "missing", playhead: 99, zoom: Number.NaN });
    expect(state.selectedClipIds).toEqual(["one"]);
    expect(state.selectedTrackId).toBe("v");
    expect(state.playhead).toBe(2);
    expect(state.zoom).toBe(1);
  });
  it("detects only meaningful gaps on the requested track", () => {
    const base = project();
    const template = base.composition.clips[0];
    const next = { ...base, composition: { ...base.composition, clips: [
      { ...template, id: "first", start: 0, duration: 1 },
      { ...template, id: "tiny", start: 1.04, duration: 1 },
      { ...template, id: "later", start: 2.5, duration: 1 },
      { ...template, id: "other", trackId: "a", start: 8, duration: 1, kind: "audio" as const },
    ] } };
    expect(timelineGaps(next, "v")).toMatchObject([{ trackId: "v", start: 2.04, end: 2.5 }]);
    expect(timelineGaps(next, "v")[0].duration).toBeCloseTo(0.46);
    expect(timelineGaps(next, "missing")).toEqual([]);
  });
  it("reports a leading gap before the first clip", () => {
    const base = project();
    const shifted = { ...base, composition: { ...base.composition, clips: [{ ...base.composition.clips[0], start: 1.25 }] } };
    expect(timelineGaps(shifted, "v")).toEqual([{ trackId: "v", start: 0, end: 1.25, duration: 1.25 }]);
  });
  it("snaps selected clips to nearby edges while preserving immutable state", () => {
    const base = project();
    const target = { ...base.composition.clips[0], id: "target", start: 2 };
    const initial = createMultiTrackTimeline({ ...base, composition: { ...base.composition, clips: [base.composition.clips[0], target] } }, { selectedClipIds: ["one"] });
    const moved = moveTimelineSelection(initial, "v", 1.96);
    expect(moved.project.composition.clips[0].start).toBe(2);
    expect(initial.project.composition.clips[0].start).toBe(0);
    expect(snapTimelineTime(initial.project, 1.96, .1)).toBe(2);
  });
  it("does not snap a moving clip to its own edges", () => {
    const initial = createMultiTrackTimeline(project(), { selectedClipIds: ["one"] });
    const moved = moveTimelineSelection(initial, "v", 2.04, .08);
    expect(moved.project.composition.clips[0].start).toBeCloseTo(2.04);
    expect(snapTimelineTime(initial.project, 2.04, .08, new Set(["one"]))).toBeCloseTo(2.04);
  });
  it("supports intentional unsnapped cross-track movement", () => {
    const initial = createMultiTrackTimeline(project(), { selectedClipIds: ["one"], snapping: false });
    const moved = moveTimelineSelection(initial, "v", 1.04);
    expect(moved.project.composition.clips[0].start).toBeCloseTo(1.04);
  });
  it("rejects movement into a locked track", () => {
    const base = project();
    const lockedVisual = { ...base.composition.tracks[0], locked: true };
    const initial = createMultiTrackTimeline({
      ...base,
      composition: { ...base.composition, tracks: [lockedVisual, base.composition.tracks[1]] },
    }, { selectedClipIds: ["one"] });
    expect(() => moveTimelineSelection(initial, "v", 1)).toThrow("Unlock both tracks first.");
  });
  it("rejects movement into an incompatible track kind", () => {
    const initial = createMultiTrackTimeline(project(), { selectedClipIds: ["one"] });
    expect(() => moveTimelineSelection(initial, "a", 1)).toThrow("incompatible track");
  });
  it("snaps a multi-selection once and preserves relative spacing", () => {
    const base = project();
    const second = { ...base.composition.clips[0], id: "two", start: 1.95 };
    const initial = createMultiTrackTimeline({ ...base, composition: { ...base.composition, clips: [base.composition.clips[0], second] } }, { selectedClipIds: ["one", "two"], snapping: true });
    const moved = moveTimelineSelection(initial, "v", .12, .1);
    expect(moved.project.composition.clips.map(clip => [clip.id, clip.start])).toEqual([["one", .12], ["two", 2.07]]);
  });
  it("ripples later clips on the same lane without mutating the original", () => {
    const initial = createMultiTrackTimeline({ ...project(), composition: { ...project().composition, clips: [
      project().composition.clips[0],
      { ...project().composition.clips[0], id: "later", start: 2, sourceStart: 0, sourceEnd: 2 },
    ] } }, { selectedClipIds: ["one"], snapping: false });
    const moved = rippleTimelineSelection(initial, "v", 1);
    expect(moved.project.composition.clips.map(clip => [clip.id, clip.start])).toEqual([["one", 1], ["later", 3]]);
    expect(initial.project.composition.clips.map(clip => clip.start)).toEqual([0, 2]);
  });
  it("uses the snapped group delta when ripple is enabled", () => {
    const base = project();
    const later = { ...base.composition.clips[0], id: "later", start: 2, sourceStart: 0, sourceEnd: 2 };
    const initial = createMultiTrackTimeline({ ...base, composition: { ...base.composition, clips: [base.composition.clips[0], later] } }, { selectedClipIds: ["one"], snapping: true });
    const moved = rippleTimelineSelection(initial, "v", 1.96, .1);
    expect(moved.project.composition.clips.map(clip => [clip.id, clip.start])).toEqual([["one", 2], ["later", 4]]);
  });

  it("ripple-deletes later clips on each affected track and removes transitions", () => {
    const base = project();
    const template = base.composition.clips[0];
    const initial = createMultiTrackTimeline({
      ...base,
      composition: {
        ...base.composition,
        clips: [
          { ...template, id: "one", duration: 2 },
          { ...template, id: "remove", start: 2, duration: 1 },
          { ...template, id: "later", start: 3, duration: 2 },
        ],
        transitions: [{ id: "t", outgoingId: "remove", incomingId: "later", start: 3, duration: .2, kind: "dissolve" }],
      },
    });
    const next = rippleDeleteTimelineSelection({ ...initial, selectedClipIds: ["remove"] });
    expect(next.project.composition.clips.map(item => [item.id, item.start])).toEqual([["one", 0], ["later", 2]]);
    expect(next.project.composition.transitions).toEqual([]);
    expect(next.selectedClipIds).toEqual([]);
  });
  it("removes transitions invalidated when ripple deletion shifts an endpoint", () => {
    const base = project();
    const template = base.composition.clips[0];
    const initial = createMultiTrackTimeline({
      ...base,
      composition: {
        ...base.composition,
        clips: [
          { ...template, id: "before", duration: 5 },
          { ...template, id: "remove", start: 2, duration: 1 },
          { ...template, id: "after", start: 3.5, duration: 1 },
        ],
        transitions: [{ id: "t", outgoingId: "before", incomingId: "after", start: 3.5, duration: 1, kind: "dissolve" }],
      },
    });
    const next = rippleDeleteTimelineSelection({ ...initial, selectedClipIds: ["remove"] });
    expect(next.project.composition.clips.find(item => item.id === "after")?.start).toBe(2.5);
    expect(next.project.composition.transitions).toEqual([]);
  });

  it("shifts a surviving transition with both ripple-shifted endpoints", () => {
    const base = project();
    const template = base.composition.clips[0];
    const initial = createMultiTrackTimeline({
      ...base,
      composition: {
        ...base.composition,
        clips: [
          { ...template, id: "remove", duration: 1 },
          { ...template, id: "out", start: 2, duration: 2 },
          { ...template, id: "in", start: 3, duration: 2 },
        ],
        transitions: [{ id: "t", outgoingId: "out", incomingId: "in", start: 3, duration: .5, kind: "dissolve" }],
      },
    });
    const next = rippleDeleteTimelineSelection({ ...initial, selectedClipIds: ["remove"] });
    expect(next.project.composition.transitions).toEqual([{ id: "t", outgoingId: "out", incomingId: "in", start: 2, duration: .5, kind: "dissolve" }]);
  });

  it("applies linked-group policy only to explicit group members", () => {
    const base = project();
    const template = base.composition.clips[0];
    const initial = createMultiTrackTimeline({
      ...base,
      composition: { ...base.composition, clips: [
        { ...template, id: "video", groupId: "g", duration: 1 },
        { ...template, id: "audio", groupId: "g", trackId: "a", start: 0, kind: "audio", duration: 1 },
        { ...template, id: "unlinked", trackId: "a", start: 1, kind: "audio", duration: 1 },
      ] },
    });
    const next = rippleDeleteTimelineSelection({ ...initial, selectedClipIds: ["video"] }, "linked-group");
    expect(next.project.composition.clips.map(item => item.id)).toEqual(["unlinked"]);
  });
  it("rejects ripple deletion from a locked track", () => {
    const base = project();
    const locked = { ...base.composition.tracks[0], locked: true };
    const initial = createMultiTrackTimeline({
      ...base,
      composition: { ...base.composition, tracks: [locked, base.composition.tracks[1]] },
    }, { selectedClipIds: ["one"] });
    expect(() => rippleDeleteTimelineSelection(initial)).toThrow("Unlock the selected tracks first.");
    expect(initial.project.composition.clips).toHaveLength(1);
  });
});
