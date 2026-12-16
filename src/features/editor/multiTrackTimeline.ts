import { moveProjectClip, type StudioProject } from "./projectState";
import type { CompositionClip, CompositionTrack } from "./composition";

export interface TimelineRow {
  track: CompositionTrack;
  clips: readonly CompositionClip[];
}

export interface TimelineGap {
  trackId: string;
  start: number;
  end: number;
  duration: number;
}

export interface MultiTrackTimelineState {
  project: StudioProject;
  selectedClipIds: readonly string[];
  selectedTrackId: string | null;
  playhead: number;
  zoom: number;
  snapping: boolean;
}

export type RippleDeletePolicy = "same-track" | "linked-group";

export interface TimelineRange {
  inPoint?: number;
  outPoint?: number;
}

/** Add a sorted, clamped marker without creating near-duplicate markers. */
export function addTimelineMarker(markers: readonly number[], time: number, duration: number, tolerance = 0.05): number[] {
  if (!Number.isFinite(time) || !Number.isFinite(duration) || duration < 0 || !Number.isFinite(tolerance) || tolerance < 0) throw new RangeError("Timeline marker values must be finite.");
  const clamped = Math.max(0, Math.min(duration, time));
  if (markers.some(marker => Number.isFinite(marker) && Math.abs(marker - clamped) <= tolerance)) return [...markers].filter(Number.isFinite).sort((a, b) => a - b);
  return [...markers, clamped].filter(Number.isFinite).sort((a, b) => a - b);
}

/** Remove a marker by the same tolerance used for insertion. */
export function removeTimelineMarker(markers: readonly number[], time: number, tolerance = 0.05): number[] {
  if (!Number.isFinite(time) || !Number.isFinite(tolerance) || tolerance < 0) throw new RangeError("Timeline marker values must be finite.");
  return markers.filter(marker => Number.isFinite(marker) && Math.abs(marker - time) > tolerance).sort((a, b) => a - b);
}

/** Set an in/out point while preserving a valid ordered export range. */
export function setTimelineRange(range: TimelineRange, point: "in" | "out", time: number, duration: number): TimelineRange {
  if (!Number.isFinite(time) || !Number.isFinite(duration) || duration < 0) throw new RangeError("Timeline range values must be finite.");
  const clamped = Math.max(0, Math.min(duration, time));
  const existingIn = range.inPoint == null ? undefined : Math.max(0, Math.min(duration, range.inPoint));
  const existingOut = range.outPoint == null ? undefined : Math.max(0, Math.min(duration, range.outPoint));
  if (point === "in") return { inPoint: Math.min(clamped, existingOut ?? duration), ...(existingOut == null ? {} : { outPoint: existingOut }) };
  return { ...(existingIn == null ? {} : { inPoint: existingIn }), outPoint: Math.max(clamped, existingIn ?? 0) };
}

export function createMultiTrackTimeline(project: StudioProject, state: Partial<Omit<MultiTrackTimelineState, "project">> = {}): MultiTrackTimelineState {
  const first = project.composition.tracks.slice().sort((a, b) => a.order - b.order)[0];
  const trackIds = new Set(project.composition.tracks.map(track => track.id));
  const clipIds = new Set(project.composition.clips.map(clip => clip.id));
  const duration = project.composition.clips.reduce((end, clip) => Math.max(end, clip.start + clip.duration), 0);
  const requestedPlayhead = Number(state.playhead);
  const requestedZoom = Number(state.zoom);
  return {
    project,
    selectedClipIds: [...new Set((state.selectedClipIds ?? []).filter(id => clipIds.has(id)))],
    selectedTrackId: state.selectedTrackId && trackIds.has(state.selectedTrackId) ? state.selectedTrackId : first?.id ?? null,
    playhead: Number.isFinite(requestedPlayhead) ? Math.max(0, Math.min(duration, requestedPlayhead)) : 0,
    zoom: Number.isFinite(requestedZoom) ? Math.max(0.1, requestedZoom) : 1,
    snapping: state.snapping ?? true,
  };
}

export function timelineRows(project: StudioProject): TimelineRow[] {
  return project.composition.tracks.slice().sort((a, b) => a.order - b.order).map(track => ({
    track,
    clips: project.composition.clips.filter(clip => clip.trackId === track.id).sort((a, b) => a.start - b.start || a.id.localeCompare(b.id)),
  }));
}

/** Return meaningful empty intervals between clips on one normalized track. */
export function timelineGaps(project: StudioProject, trackId: string, tolerance = 0.08): TimelineGap[] {
  if (!Number.isFinite(tolerance) || tolerance < 0) throw new RangeError("Gap tolerance must be finite.");
  const clips = project.composition.clips
    .filter(clip => clip.trackId === trackId)
    .sort((left, right) => left.start - right.start || left.id.localeCompare(right.id));
  const gaps: TimelineGap[] = [];
  if (clips.length && clips[0].start > tolerance) {
    gaps.push({ trackId, start: 0, end: clips[0].start, duration: clips[0].start });
  }
  for (let index = 1; index < clips.length; index += 1) {
    const previous = clips[index - 1];
    const current = clips[index];
    const start = previous.start + previous.duration;
    const end = current.start;
    if (end - start > tolerance) gaps.push({ trackId, start, end, duration: end - start });
  }
  return gaps;
}

/** Find the closest clip edge, preserving intentional overlaps unless within tolerance. */
export function snapTimelineTime(project: StudioProject, time: number, tolerance: number): number {
  if (!Number.isFinite(time) || !Number.isFinite(tolerance) || tolerance < 0) throw new RangeError("Snap values must be finite.");
  const edges = project.composition.clips.flatMap(clip => [clip.start, clip.start + clip.duration]);
  let closest = time;
  let distance = tolerance + Number.EPSILON;
  for (const edge of edges) if (Math.abs(edge - time) < distance) { closest = edge; distance = Math.abs(edge - time); }
  return closest;
}

export function moveTimelineSelection(state: MultiTrackTimelineState, trackId: string, delta: number, tolerance = 0.08): MultiTrackTimelineState {
  if (!Number.isFinite(delta)) throw new RangeError("Timeline movement must be finite.");
  const ids = new Set(state.selectedClipIds);
  if (!ids.size) return state;
  const project = state.project;
  const target = project.composition.tracks.find(track => track.id === trackId);
  if (!target) throw new Error("Track does not exist.");
  const selected = project.composition.clips.filter(clip => ids.has(clip.id));
  if (selected.length !== ids.size) {
    const missing = [...ids].find(id => !selected.some(clip => clip.id === id));
    throw new Error(`Clip does not exist: ${missing}`);
  }
  // Snap the group once from a stable anchor. Snapping each clip independently
  // changes the relative spacing of a multi-selection when its edges are near
  // different targets, which makes a grouped drag feel like several edits.
  const anchor = selected.slice().sort((a, b) => a.start - b.start || a.id.localeCompare(b.id))[0];
  const rawAnchor = Math.max(0, anchor.start + delta);
  const snappedAnchor = state.snapping ? snapTimelineTime(project, rawAnchor, tolerance) : rawAnchor;
  const appliedDelta = snappedAnchor - anchor.start;
  let next = project;
  for (const clip of selected) {
    const source = next.composition.tracks.find(track => track.id === clip.trackId);
    const expectedKind = clip.kind === "audio" ? "audio" : "visual";
    if (target.kind !== expectedKind) throw new Error("Clip cannot move to an incompatible track.");
    if (source?.locked || target.locked) throw new Error("Unlock both tracks first.");
    next = moveProjectClip(next, clip.id, trackId, Math.max(0, clip.start + appliedDelta));
  }
  return { ...state, project: next, selectedTrackId: trackId, playhead: state.playhead };
}

/** Move the selection and, when enabled by the caller, push later clips on the target lane by the same delta. */
export function rippleTimelineSelection(state: MultiTrackTimelineState, trackId: string, delta: number, tolerance = 0.08): MultiTrackTimelineState {
  if (!Number.isFinite(delta)) throw new RangeError("Timeline movement must be finite.");
  const selected = new Set(state.selectedClipIds);
  const selectedBefore = state.project.composition.clips.filter(clip => selected.has(clip.id));
  const boundary = selectedBefore
    .filter(clip => selected.has(clip.id) && clip.trackId === trackId)
    .reduce((end, clip) => Math.max(end, clip.start + clip.duration), 0);
  const moved = moveTimelineSelection(state, trackId, delta, tolerance);
  if (!selected.size || !boundary || !delta) return moved;
  const anchorBefore = selectedBefore.slice().sort((a, b) => a.start - b.start || a.id.localeCompare(b.id))[0];
  const anchorAfter = moved.project.composition.clips.find(clip => clip.id === anchorBefore?.id);
  const appliedDelta = anchorBefore && anchorAfter ? anchorAfter.start - anchorBefore.start : delta;
  const clips = moved.project.composition.clips.map(clip => clip.trackId === trackId && !selected.has(clip.id) && clip.start >= boundary
    ? { ...clip, start: Math.max(0, clip.start + appliedDelta) }
    : clip);
  return { ...moved, project: { ...moved.project, composition: { ...moved.project.composition, clips }, modifiedAt: Date.now() } };
}

/**
 * Delete selected clips and close the resulting gaps per track.  The default
 * policy only affects the selected clips; `linked-group` also removes clips
 * sharing a selected clip's explicit group id, making the linked-layer choice
 * intentional instead of silently deleting unrelated audio or captions.
 */
export function rippleDeleteTimelineSelection(state: MultiTrackTimelineState, policy: RippleDeletePolicy = "same-track"): MultiTrackTimelineState {
  const selected = new Set(state.selectedClipIds);
  if (!selected.size) return state;
  const all = state.project.composition.clips;
  const selectedClips = all.filter(clip => selected.has(clip.id));
  if (selectedClips.length !== selected.size) throw new Error("A selected clip does not exist.");
  if (selectedClips.some(clip => state.project.composition.tracks.find(track => track.id === clip.trackId)?.locked)) {
    throw new Error("Unlock the selected tracks first.");
  }
  const ids = new Set(selected);
  if (policy === "linked-group") {
    const groups = new Set(selectedClips.map(clip => clip.groupId).filter((group): group is string => Boolean(group)));
    for (const clip of all) if (clip.groupId && groups.has(clip.groupId)) ids.add(clip.id);
  }
  const removed = all.filter(clip => ids.has(clip.id));
  const intervals = new Map<string, { start: number; end: number }[]>();
  for (const clip of removed) intervals.set(clip.trackId, [...(intervals.get(clip.trackId) ?? []), { start: clip.start, end: clip.start + clip.duration }]);
  for (const [trackId, ranges] of intervals) {
    ranges.sort((a, b) => a.start - b.start || a.end - b.end);
    const merged: { start: number; end: number }[] = [];
    for (const range of ranges) {
      const previous = merged.at(-1);
      if (previous && range.start <= previous.end) previous.end = Math.max(previous.end, range.end);
      else merged.push({ ...range });
    }
    intervals.set(trackId, merged);
  }
  const clips = all.filter(clip => !ids.has(clip.id)).map(clip => {
    const shift = (intervals.get(clip.trackId) ?? []).filter(range => range.end <= clip.start + 1e-9)
      .reduce((total, range) => total + range.end - range.start, 0);
    return shift ? { ...clip, start: Math.max(0, clip.start - shift) } : clip;
  });
  const byId = new Map(clips.map(item => [item.id, item]));
  const transitions = state.project.composition.transitions?.filter(item => {
    if (ids.has(item.outgoingId) || ids.has(item.incomingId)) return false;
    const outgoing = byId.get(item.outgoingId);
    const incoming = byId.get(item.incomingId);
    if (!outgoing || !incoming || outgoing.trackId !== incoming.trackId || outgoing.kind === "audio" || incoming.kind === "audio") return false;
    const overlapStart = Math.max(outgoing.start, incoming.start);
    const overlapEnd = Math.min(outgoing.start + outgoing.duration, incoming.start + incoming.duration);
    return item.start >= overlapStart - 1e-7 && item.start + item.duration <= overlapEnd + 1e-7;
  });
  const project = { ...state.project, composition: { ...state.project.composition, clips, transitions }, modifiedAt: Date.now() };
  return { ...state, project, selectedClipIds: [], playhead: Math.max(0, state.playhead) };
}

export function selectTimelineClips(state: MultiTrackTimelineState, ids: readonly string[], additive = false): MultiTrackTimelineState {
  const valid = new Set(state.project.composition.clips.map(clip => clip.id));
  const next = ids.filter(id => valid.has(id));
  const merged = additive ? [...new Set([...state.selectedClipIds, ...next])] : next;
  return { ...state, selectedClipIds: merged };
}
