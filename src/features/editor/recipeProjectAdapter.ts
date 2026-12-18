import { adaptSequentialComposition } from "./compositionAdapter";
import type { CompositionClip, CompositionProject, CompositionTrack } from "./composition";
import { pieceRun, type Piece, type Recipe } from "./doc";
import { pruneInvalidProjectTransitions, validateProject, type ProjectAsset, type StudioProject } from "./projectState";
import type { EditorLayout } from "./drafts";

/**
 * Converts the legacy editor recipe into the normalized project representation.
 * This is deliberately pure: it does not create object URLs or mutate the
 * active recipe, so it can be used for draft migration and export preparation.
 */
export function recipeToStudioProject(recipe: Recipe, options: { id: string; name: string; width: number; height: number; now?: number }): StudioProject {
  const now = options.now ?? Date.now();
  const base = adaptSequentialComposition(recipe.pieces, options.width, options.height);
  const assets: ProjectAsset[] = recipe.pieces.map(piece => ({ id: piece.id, kind: "video", file: piece.file }));
  const tracks: CompositionTrack[] = [...base.project.tracks];
  const clips: CompositionClip[] = base.project.clips.map((clip, index) => {
    const piece = recipe.pieces[index];
    return piece ? { ...clip, effect: piece.effect, effectAmount: { value: piece.effectAmount ?? 1, keyframes: piece.effectKeyframes }, effectStack: piece.effectStack, adjustments: piece.adjustments, adjustmentKeyframes: piece.adjustmentKeyframes } : clip;
  });

  for (const overlay of recipe.overlays ?? []) {
    const kind = overlay.kind === "video" ? "video" : "image";
    const trackId = `overlay-${overlay.id}`;
    tracks.push({ id: trackId, kind: "visual", order: tracks.length, hidden: false, muted: false, solo: false, locked: false });
    assets.push({ id: overlay.id, kind, file: overlay.file });
    const keyframes = overlay.keyframes;
    const offsetKeyframes = (field: "x" | "y", offset: number) => keyframes?.[field]?.map(frame => ({ ...frame, value: frame.value + offset }));
    clips.push({
      id: overlay.id, trackId, assetId: overlay.id, kind,
      start: Math.max(0, overlay.start), duration: Math.max(0.001, overlay.end - overlay.start),
      sourceStart: Math.max(0, overlay.sourceStart ?? 0), sourceEnd: Math.max(0.001, (overlay.sourceStart ?? 0) + (overlay.sourceDuration ?? overlay.end - overlay.start)), speed: 1,
      transform: { x: { value: overlay.x + overlay.width * ((overlay.anchorX ?? 0.5) - 0.5), keyframes: offsetKeyframes("x", overlay.width * ((overlay.anchorX ?? 0.5) - 0.5)) }, y: { value: overlay.y + overlay.height * ((overlay.anchorY ?? 0.5) - 0.5), keyframes: offsetKeyframes("y", overlay.height * ((overlay.anchorY ?? 0.5) - 0.5)) }, width: { value: overlay.width, keyframes: keyframes?.width }, height: { value: overlay.height, keyframes: keyframes?.height }, rotation: { value: overlay.rotation ?? 0, keyframes: keyframes?.rotation }, opacity: { value: overlay.opacity ?? 1, keyframes: keyframes?.opacity }, flipX: overlay.flipX, flipY: overlay.flipY, crop: overlay.crop, fit: overlay.fit, mask: overlay.mask, maskProgress: overlay.maskProgress, maskInvert: overlay.maskInvert, maskFeather: overlay.maskFeather, blendMode: overlay.blendMode },
      shape: overlay.shape, shapeColor: overlay.shapeColor,
      effect: overlay.effect, effectAmount: { value: overlay.effectAmount ?? 1, keyframes: overlay.effectKeyframes }, effectStack: overlay.effectStack, adjustments: overlay.adjustments, adjustmentKeyframes: overlay.adjustmentKeyframes,
      chromaKey: overlay.chromaKey,
      volume: { value: overlay.audio ? 1 : 0 },
    });
  }
  for (const layer of [...recipe.music, ...(recipe.voice ? [recipe.voice] : [])]) {
    const trackId = `audio-${layer.id}`;
    tracks.push({ id: trackId, kind: "audio", order: tracks.length, hidden: false, muted: false, solo: false, locked: false });
    assets.push({ id: layer.id, kind: "audio", file: layer.file });
    clips.push({ id: layer.id, trackId, assetId: layer.id, kind: "audio", start: Math.max(0, layer.at), duration: Math.max(0.001, layer.seconds), sourceStart: Math.max(0, layer.sourceStart ?? 0), sourceEnd: Math.max(0.001, (layer.sourceStart ?? 0) + layer.seconds), speed: 1, transform: { x: { value: 0.5 }, y: { value: 0.5 }, width: { value: 1 }, height: { value: 1 }, rotation: { value: 0 }, opacity: { value: 1 } }, volume: { value: Math.max(0, layer.gain), keyframes: layer.keyframes }, pan: { value: Math.max(-1, Math.min(1, layer.pan ?? 0)), keyframes: layer.panKeyframes }, fadeIn: Math.max(0, layer.fadeIn ?? 0), fadeOut: Math.max(0, layer.fadeOut ?? 0) });
  }
  for (const word of recipe.words) {
    const trackId = "text-overlay";
    if (!tracks.some(track => track.id === trackId)) tracks.push({ id: trackId, kind: "visual", order: tracks.length, hidden: false, muted: false, solo: false, locked: false });
    const start = word.start ?? 0;
    const end = word.end ?? Math.max(base.duration, start + 0.001);
    clips.push({ id: word.id, trackId, assetId: word.id, kind: "text", start, duration: Math.max(0.001, end - start), sourceStart: 0, sourceEnd: Math.max(0.001, end - start), speed: 1, transform: { x: { value: word.x }, y: { value: word.y }, width: { value: 1 }, height: { value: 1 }, rotation: { value: word.rotation ?? 0 }, opacity: { value: word.opacity ?? 1 } }, volume: { value: 0 }, text: word.text, color: word.color, font: `bold ${word.size}px ${word.font ?? "Manrope"}`, textStyle: { size: word.size, font: word.font, fontWeight: word.fontWeight, italic: word.italic, underline: word.underline, align: word.align, background: word.background, strokeColor: word.strokeColor, strokeWidth: word.strokeWidth, letterSpacing: word.letterSpacing, lineSpacing: word.lineSpacing, shadowColor: word.shadowColor, shadowBlur: word.shadowBlur } });
  }
  const composition: CompositionProject = { ...base.project, background: recipe.background ?? "#000000", tracks, clips };
  const project: StudioProject = { id: options.id, name: options.name, createdAt: now, modifiedAt: now, composition, assets };
  validateProject(project);
  return project;
}

/**
 * Migrate a legacy Recipe draft, including its persisted editor layout, into
 * the normalized project contract without replacing or cloning local media.
 * The adapter is deliberately pure so recovery/import code can validate the
 * result before committing it to normalized project storage.
 */
export function migrateLegacyDraft(recipe: Recipe, layout: EditorLayout | null | undefined, options: { id: string; name: string; width: number; height: number; now?: number }): StudioProject {
  const base = recipeToStudioProject(recipe, options);
  if (!layout) return base;
  // Layout metadata is persisted user data and older drafts may omit fields
  // that were introduced after version 1. Treat missing maps/lists as empty
  // rather than throwing while migrating the otherwise recoverable recipe.
  // `extraTracks` was optional legacy metadata and can contain stale rows
  // after a deleted custom track or a partially-written autosave. Keep the
  // recoverable recipe usable by accepting only track records that have the
  // minimum normalized identity/kind contract; invalid or duplicate entries
  // are ignored rather than making migration fail at the project boundary.
  const knownTrackIds = new Set(base.composition.tracks.map(track => track.id));
  const extraTracks = (Array.isArray(layout.extraTracks) ? layout.extraTracks : [])
    .filter(track => track && typeof track.id === "string" && track.id.trim() && (track.kind === "visual" || track.kind === "audio"))
    .filter(track => {
      if (knownTrackIds.has(track.id)) return false;
      knownTrackIds.add(track.id);
      return true;
    })
    .map(track => ({
      ...track,
      hidden: Boolean(track.hidden), muted: Boolean(track.muted),
      solo: Boolean(track.solo), locked: Boolean(track.locked),
    }));
  const allTracks = [...base.composition.tracks, ...extraTracks];
  const trackOrder = Array.isArray(layout.trackOrder) ? layout.trackOrder : [];
  const order = trackOrder.length ? trackOrder : allTracks.map(track => track.id);
  const rank = new Map(order.map((id, index) => [id, index]));
  const trackFlags = layout.trackFlags && typeof layout.trackFlags === "object" ? layout.trackFlags : {};
  const clipTrackOverrides = layout.clipTrackOverrides && typeof layout.clipTrackOverrides === "object" ? layout.clipTrackOverrides : {};
  const clipGroups = layout.clipGroups && typeof layout.clipGroups === "object" ? layout.clipGroups : {};
  const tracks = allTracks
    .map(track => {
      // Legacy IndexedDB rows are user data, so an old/corrupt name entry may
      // be a number or object despite the current TypeScript shape. Ignore it
      // instead of calling trim() on an untrusted value and aborting recovery.
      const trackName = layout.trackNames?.[track.id];
      return { ...track, ...(trackFlags[track.id] ?? {}), ...(typeof trackName === "string" && trackName.trim() ? { name: trackName } : {}) };
    })
    .sort((left, right) => (rank.get(left.id) ?? Number.MAX_SAFE_INTEGER) - (rank.get(right.id) ?? Number.MAX_SAFE_INTEGER))
    .map((track, index) => ({ ...track, order: index }));
  const trackIds = new Set(tracks.map(track => track.id));
  const clips = base.composition.clips.map(clip => {
    const trackId = clipTrackOverrides[clip.id];
    const groupId = clipGroups[clip.id];
    const target = trackId && trackIds.has(trackId) ? tracks.find(track => track.id === trackId) : undefined;
    const canMove = target && target.kind === (clip.kind === "audio" ? "audio" : "visual");
    return { ...clip, ...(canMove ? { trackId: target.id } : {}), ...(groupId ? { groupId } : {}) };
  });
  // Legacy layout transitions are persisted user data. Keep well-shaped,
  // finite records, but drop stale/corrupt entries before the normalized
  // boundary so one damaged transition cannot make an otherwise recoverable
  // draft fail to open. Duplicate IDs are discarded deterministically after
  // the first occurrence.
  const transitionIds = new Set<string>();
  const transitions = (Array.isArray(layout.transitions) ? layout.transitions : [])
    .filter(transition => transition && typeof transition.id === "string" && transition.id.trim() && typeof transition.outgoingId === "string" && transition.outgoingId.trim() && typeof transition.incomingId === "string" && transition.incomingId.trim() && Number.isFinite(transition.start) && transition.start >= 0 && Number.isFinite(transition.duration) && transition.duration > 0)
    .filter(transition => {
      if (transitionIds.has(transition.id)) return false;
      transitionIds.add(transition.id);
      return true;
    });
  const migrated: StudioProject = {
    ...base,
    composition: {
      ...base.composition,
      tracks,
      clips,
      transitions,
    },
  };
  const sanitized = pruneInvalidProjectTransitions(migrated);
  validateProject(sanitized);
  return sanitized;
}

/** Keep the legacy export contract available while the editor UI migrates. */
export function studioProjectDuration(project: StudioProject): number {
  return project.composition.clips.reduce((end, clip) => Math.max(end, clip.start + clip.duration), 0);
}

export function pieceProjectTime(pieces: readonly Piece[], pieceId: string): number {
  let at = 0;
  for (const piece of pieces) { if (piece.id === pieceId) return at; at += pieceRun(piece); }
  return -1;
}
