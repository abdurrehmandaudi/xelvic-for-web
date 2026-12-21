import { prepareComposition, type CompositionClip, type CompositionProject, type CompositionTrack } from "./composition";

const VIDEO_EXTENSIONS = /\.(mp4|webm|mov|m4v|mkv|avi)$/i;
const AUDIO_EXTENSIONS = /\.(mp3|wav|m4a|aac|ogg|oga|flac)$/i;
const IMAGE_EXTENSIONS = /\.(png|jpe?g|gif|webp|avif|bmp)$/i;

/** Browser file.type is often application/octet-stream for relinked files. */
function assetKind(file: Pick<File, "type" | "name">): ProjectAsset["kind"] | null {
  if (file.type.startsWith("audio/") || AUDIO_EXTENSIONS.test(file.name)) return "audio";
  if (file.type.startsWith("image/") || IMAGE_EXTENSIONS.test(file.name)) return "image";
  if (file.type.startsWith("video/") || VIDEO_EXTENSIONS.test(file.name)) return "video";
  return null;
}

/** Non-destructive project: source media is local, immutable and referenced by ID. */
export interface ProjectAsset {
  id: string;
  kind: "video" | "audio" | "image";
  file: File;
}
export interface StudioProject {
  id: string;
  name: string;
  createdAt: number;
  modifiedAt: number;
  composition: CompositionProject;
  assets: readonly ProjectAsset[];
}

/** Validates both timeline structure and every referenced local source. */
export function validateProject(project: StudioProject): void {
  // IndexedDB rows are untrusted persisted data. Keep malformed legacy rows
  // on the recovery/error path instead of leaking a TypeError from `.trim()`
  // or `.map()` when an old/corrupt field has the wrong runtime type.
  if (!project || typeof project.id !== "string" || typeof project.name !== "string" || !project.id.trim() || !project.name.trim()) throw new Error("A project needs an ID and name.");
  if (!Number.isFinite(project.createdAt) || !Number.isFinite(project.modifiedAt)) throw new Error("Project dates are invalid.");
  const assets = new Map<string, ProjectAsset>();
  if (!Array.isArray(project.assets) || !project.composition || typeof project.composition !== "object" || !Array.isArray(project.composition.tracks) || !Array.isArray(project.composition.clips) || (project.composition.transitions !== undefined && !Array.isArray(project.composition.transitions))) throw new Error("Project media or timeline is invalid.");
  const trackIds = new Set<string>();
  for (const track of project.composition.tracks) {
    if (!track || typeof track.id !== "string" || !track.id.trim() || (track.kind !== "visual" && track.kind !== "audio")) throw new Error("Track IDs and kinds are invalid.");
    if (trackIds.has(track.id)) throw new Error("Track IDs must be unique and non-empty.");
    trackIds.add(track.id);
  }
  for (const asset of project.assets) {
    if (!asset || typeof asset.id !== "string" || !asset.id.trim() || assets.has(asset.id)) throw new Error("Asset IDs must be unique and non-empty.");
    if (asset.kind !== "video" && asset.kind !== "audio" && asset.kind !== "image") throw new Error(`Unsupported media kind: ${asset.id}`);
    if (!(asset.file instanceof Blob)) throw new Error(`Missing media: ${asset.id}`);
    assets.set(asset.id, asset);
  }
  for (const clip of project.composition.clips) {
    if (!clip || typeof clip.id !== "string" || typeof clip.trackId !== "string" || (clip.kind !== "video" && clip.kind !== "image" && clip.kind !== "audio" && clip.kind !== "text")) throw new Error("Project media or timeline is invalid.");
    if (clip.kind === "text") continue;
    const asset = assets.get(clip.assetId);
    if (!asset) throw new Error(`Missing media: ${clip.assetId}`);
    if (asset.kind !== clip.kind) throw new Error(`Incompatible media: ${clip.assetId}`);
  }
  // Track order is part of the persisted composition contract.  A duplicate
  // or fractional order makes z-order/audio ordering depend on array insertion
  // order, which is not stable after draft serialization or cross-track moves.
  const trackOrders = new Set<number>();
  for (const track of project.composition.tracks) {
    if (!track || typeof track.id !== "string" || !track.id.trim() || (track.kind !== "visual" && track.kind !== "audio")) throw new Error("Track IDs and kinds are invalid.");
    if (!Number.isInteger(track.order) || track.order < 0 || trackOrders.has(track.order)) {
      throw new Error("Track orders must be unique non-negative integers.");
    }
    trackOrders.add(track.order);
  }
  // Transition controls and persistence address transitions by ID.  Reject
  // blank/duplicate IDs at the project boundary so a migrated draft cannot
  // silently update or remove the wrong transition.
  const transitionIds = new Set<string>();
  for (const transition of project.composition.transitions ?? []) {
    if (!transition || typeof transition.id !== "string" || typeof transition.outgoingId !== "string" || typeof transition.incomingId !== "string" || !transition.id.trim() || !transition.outgoingId.trim() || !transition.incomingId.trim() || transitionIds.has(transition.id)) {
      throw new Error("Transition IDs must be unique and non-empty.");
    }
    transitionIds.add(transition.id);
  }
  // Check clip-to-track references after the collection-level invariants so a
  // malformed persisted track list reports its most actionable error first.
  for (const clip of project.composition.clips) {
    if (!trackIds.has(clip.trackId)) throw new Error(`Unknown track: ${clip.trackId}`);
  }
  prepareComposition(project.composition);
}

/** Replace one unavailable local source without changing any clip timing or edits. */
export function relinkProjectAsset(project: StudioProject, assetId: string, file: File): StudioProject {
  const current = project.assets.find(asset => asset.id === assetId);
  if (!current) throw new Error(`Missing media: ${assetId}`);
  if (!(file instanceof Blob) || !file.size) throw new Error("Choose a non-empty media file.");
  const kind = assetKind(file);
  if (kind !== current.kind) throw new Error(`Incompatible media: ${assetId}`);
  const next: StudioProject = { ...project, assets: project.assets.map(asset => asset.id === assetId ? { ...asset, file } : asset) };
  validateProject(next);
  return next;
}

/** Remove only unreferenced binary assets; composition and referenced media stay byte-for-byte intact. */
export function removeUnusedProjectAssets(project: StudioProject): StudioProject {
  const referenced = new Set(project.composition.clips.filter(clip => clip.kind !== "text").map(clip => clip.assetId));
  const assets = project.assets.filter(asset => referenced.has(asset.id));
  if (assets.length === project.assets.length) return project;
  const next = { ...project, assets, modifiedAt: Date.now() };
  validateProject(next);
  return next;
}

function changed(project: StudioProject, composition: CompositionProject): StudioProject {
  const next = { ...project, composition, modifiedAt: Date.now() };
  validateProject(next);
  return next;
}

/** Add a named track model; IDs and ordering are checked before returning. */
export function addProjectTrack(project: StudioProject, track: CompositionTrack): StudioProject {
  if (!track.id.trim() || project.composition.tracks.some(item => item.id === track.id)) throw new Error("Track IDs must be unique and non-empty.");
  // Callers may reuse a template with order 0; assign the next stable slot at
  // the model boundary so adding a track can never create an ambiguous layer
  // order in the normalized composition.
  const nextOrder = project.composition.tracks.reduce((max, item) => Math.max(max, item.order), -1) + 1;
  return changed(project, { ...project.composition, tracks: [...project.composition.tracks, { ...track, order: nextOrder }] });
}

/** Rename a track without changing the IDs referenced by its clips. */
export function renameProjectTrack(project: StudioProject, trackId: string, name: string): StudioProject {
  const track = project.composition.tracks.find(item => item.id === trackId);
  if (!track) throw new Error("Track does not exist.");
  const trimmed = name.trim();
  if (!trimmed) throw new Error("A track needs a name.");
  // CompositionTrack intentionally keeps display naming outside the renderer;
  // retain it as an optional property for persistence and UI consumers.
  return changed(project, { ...project.composition, tracks: project.composition.tracks.map(item => item.id === trackId ? { ...item, name: trimmed } : item) });
}

/** Reorder a track while preserving a stable, contiguous z/audio order. */
export function reorderProjectTrack(project: StudioProject, trackId: string, targetIndex: number): StudioProject {
  const ordered = [...project.composition.tracks].sort((left, right) => left.order - right.order);
  const current = ordered.findIndex(item => item.id === trackId);
  if (current < 0 || !Number.isInteger(targetIndex) || targetIndex < 0 || targetIndex >= ordered.length) throw new Error("Track position is invalid.");
  const tracks = ordered;
  const [item] = tracks.splice(current, 1);
  tracks.splice(targetIndex, 0, item);
  return changed(project, { ...project.composition, tracks: tracks.map((track, order) => ({ ...track, order })) });
}

/** Toggle track-level visibility, mute, solo or lock state immutably. */
export function setProjectTrackFlags(project: StudioProject, trackId: string, flags: Partial<Pick<CompositionTrack, "hidden" | "muted" | "solo" | "locked">>): StudioProject {
  if (!project.composition.tracks.some(item => item.id === trackId)) throw new Error("Track does not exist.");
  return changed(project, { ...project.composition, tracks: project.composition.tracks.map(item => item.id === trackId ? { ...item, ...flags } : item) });
}

/** Remove a clip while keeping all assets intact for undo/relink workflows. */
export function removeProjectClip(project: StudioProject, clipId: string): StudioProject {
  const clip = project.composition.clips.find(item => item.id === clipId);
  if (!clip) throw new Error("Clip does not exist.");
  if (project.composition.tracks.find(track => track.id === clip.trackId)?.locked) throw new Error("Unlock the track before removing its clips.");
  const transitions = project.composition.transitions?.filter(item => item.outgoingId !== clipId && item.incomingId !== clipId);
  return changed(project, { ...project.composition, clips: project.composition.clips.filter(item => item.id !== clipId), transitions });
}

/** Duplicate a clip onto a compatible track at an explicit project time. */
export function duplicateProjectClip(project: StudioProject, clipId: string, targetTrackId: string, start: number, newId: string): StudioProject {
  const source = project.composition.clips.find(item => item.id === clipId);
  const target = project.composition.tracks.find(item => item.id === targetTrackId);
  if (!source || !target) throw new Error("Clip or track does not exist.");
  if (project.composition.tracks.find(track => track.id === source.trackId)?.locked || target.locked) throw new Error("Unlock both tracks before duplicating the clip.");
  if (target.kind !== (source.kind === "audio" ? "audio" : "visual")) throw new Error("Clip and track kinds are incompatible.");
  if (!newId.trim() || project.composition.clips.some(item => item.id === newId)) throw new Error("Clip IDs must be unique and non-empty.");
  if (!Number.isFinite(start) || start < 0) throw new RangeError("Clip timing is invalid.");
  return changed(project, { ...project.composition, clips: [...project.composition.clips, { ...source, id: newId, trackId: targetTrackId, start }] });
}

/** Removing a populated or locked track is forbidden; callers must explicitly remove clips first. */
export function removeEmptyProjectTrack(project: StudioProject, trackId: string): StudioProject {
  const track = project.composition.tracks.find(item => item.id === trackId);
  if (!track) throw new Error("Track does not exist.");
  if (track.locked) throw new Error("Unlock this track first.");
  if (project.composition.clips.some(clip => clip.trackId === trackId)) throw new Error("Remove the track's clips first.");
  const tracks = project.composition.tracks
    .filter(item => item.id !== trackId)
    .sort((left, right) => left.order - right.order)
    .map((item, order) => ({ ...item, order }));
  return changed(project, { ...project.composition, tracks });
}

/** Remove transition records whose clips no longer share a valid overlap. */
export function pruneInvalidProjectTransitions(project: StudioProject): StudioProject {
  const byId = new Map(project.composition.clips.map(clip => [clip.id, clip]));
  const transitions = (project.composition.transitions ?? []).filter(transition => {
    if (!transition || typeof transition.outgoingId !== "string" || typeof transition.incomingId !== "string") return false;
    const outgoing = byId.get(transition.outgoingId);
    const incoming = byId.get(transition.incomingId);
    if (!outgoing || !incoming || outgoing.trackId !== incoming.trackId || outgoing.kind === "audio" || incoming.kind === "audio") return false;
    // Treat malformed persisted records as stale during normalization.  In
    // particular, NaN timing makes all range comparisons false, which used to
    // let a broken transition survive a clip move and fail only later during
    // preview/export validation.
    if (outgoing.id === incoming.id || !Number.isFinite(outgoing.start) || !Number.isFinite(outgoing.duration) || outgoing.duration <= 0 || !Number.isFinite(incoming.start) || !Number.isFinite(incoming.duration) || incoming.duration <= 0 || !Number.isFinite(transition.start) || !Number.isFinite(transition.duration) || transition.start < 0 || transition.duration <= 0) return false;
    // Transition direction is temporal.  Keep the same deterministic rule as
    // composition preparation so a reversed pair is removed rather than
    // retained until a later render throws.
    if (outgoing.start > incoming.start) return false;
    const overlapStart = Math.max(outgoing.start, incoming.start);
    const overlapEnd = Math.min(outgoing.start + outgoing.duration, incoming.start + incoming.duration);
    return transition.start >= overlapStart - 1e-7 && transition.start + transition.duration <= overlapEnd + 1e-7;
  });
  if (!project.composition.transitions || transitions.length === project.composition.transitions.length) {
    validateProject(project);
    return project;
  }
  return changed(project, { ...project.composition, transitions });
}

/** Move only: overlaps are intentional, visual layers and audio are composited/mixed. */
export function moveProjectClip(project: StudioProject, clipId: string, trackId: string, start: number): StudioProject {
  const clip = project.composition.clips.find(item => item.id === clipId);
  const source = project.composition.tracks.find(item => item.id === clip?.trackId);
  const target = project.composition.tracks.find(item => item.id === trackId);
  if (!clip || !source || !target) throw new Error("Clip or track does not exist.");
  if (source.locked || target.locked) throw new Error("Unlock both tracks first.");
  const clipTrackKind = clip.kind === "audio" ? "audio" : "visual";
  if (target.kind !== clipTrackKind) throw new Error("Clip and track kinds are incompatible.");
  if (!Number.isFinite(start) || start < 0) throw new RangeError("Clip timing is invalid.");
  const clips: CompositionClip[] = project.composition.clips.map(item => item.id === clipId ? { ...item, trackId, start } : item);
  return pruneInvalidProjectTransitions({ ...project, composition: { ...project.composition, clips }, modifiedAt: Date.now() });
}
