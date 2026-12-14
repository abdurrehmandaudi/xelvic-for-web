import type { CompositionProject } from "./composition";
import type { Recipe, VisualOverlay, Words } from "./doc";

export function isVisualClipVisible(id: string, composition?: CompositionProject): boolean {
  if (!composition) return true;
  const clip = composition.clips.find(item => item.id === id);
  return !composition.tracks.find(track => track.id === clip?.trackId)?.hidden;
}

/** Use track order consistently for editor rendering and offline export. */
export function visibleOverlaysInTrackOrder(overlays: readonly VisualOverlay[], composition: CompositionProject): VisualOverlay[] {
  const tracks = new Map(composition.tracks.map(track => [track.id, track]));
  const clips = new Map(composition.clips.map(clip => [clip.id, clip]));
  const trackOf = (id: string) => tracks.get(clips.get(id)?.trackId ?? "");
  return overlays.filter(overlay => !trackOf(overlay.id)?.hidden).slice().sort((a, b) => (trackOf(a.id)?.order ?? 0) - (trackOf(b.id)?.order ?? 0));
}

export function visibleWordsInTrackOrder(words: readonly Words[], composition: CompositionProject): Words[] {
  const tracks = new Map(composition.tracks.map(track => [track.id, track]));
  const clips = new Map(composition.clips.map(clip => [clip.id, clip]));
  const trackOf = (id: string) => tracks.get(clips.get(id)?.trackId ?? "text-overlay");
  return words.filter(word => !trackOf(word.id)?.hidden).slice().sort((a, b) => (trackOf(a.id)?.order ?? 0) - (trackOf(b.id)?.order ?? 0));
}

/** Apply normalized track policy to the legacy encoder contract without mutating the editor recipe. */
export function applyExportTrackPolicy(recipe: Recipe, composition: CompositionProject): Recipe {
  const tracks = new Map(composition.tracks.map(track => [track.id, track]));
  const clipTrack = (id: string) => {
    const clip = composition.clips.find(item => item.id === id);
    return clip ? tracks.get(clip.trackId) : undefined;
  };
  const anySolo = composition.tracks.some(track => track.kind === "audio" && track.solo && !track.muted);
  const audioEnabled = (id: string) => {
    const track = clipTrack(id);
    return Boolean(track && !track.muted && (!anySolo || track.solo));
  };
  const visible = visibleOverlaysInTrackOrder(recipe.overlays ?? [], composition);
  const visibleIds = new Set(visible.map(overlay => overlay.id));
  // A hidden video can still contribute audio; keep it in the export recipe
  // while the renderer independently consults composition visibility.
  const hiddenAudio = (recipe.overlays ?? []).filter(overlay => !visibleIds.has(overlay.id) && overlay.kind === "video" && overlay.audio && audioEnabled(overlay.id));
  return {
    ...recipe,
    pieces: recipe.pieces.map(piece => ({ ...piece, muted: piece.muted || !audioEnabled(piece.id) })),
    overlays: [...visible, ...hiddenAudio]
      .map(overlay => ({ ...overlay, audio: Boolean(overlay.audio && audioEnabled(overlay.id)) })),
    words: visibleWordsInTrackOrder(recipe.words, composition),
    music: recipe.music.filter(layer => audioEnabled(layer.id)),
    voice: recipe.voice && audioEnabled(recipe.voice.id) ? recipe.voice : null,
  };
}
