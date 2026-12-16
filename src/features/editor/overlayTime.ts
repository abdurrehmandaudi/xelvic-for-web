import type { VisualOverlay } from './doc';
/** Video layers play once, holding their last source frame if extended. */
export function overlaySourceTime(overlay: VisualOverlay, time: number): number | null {
  if (time < overlay.start || time >= overlay.end) return null;
  const sourceStart = Math.max(0, overlay.sourceStart ?? 0);
  return Math.max(sourceStart, Math.min(sourceStart + time - overlay.start, Math.max(sourceStart, (overlay.sourceDuration ?? overlay.end - overlay.start) - 0.001)));
}

/** Keep an overlay inside the current project duration after primary edits. */
export function clampOverlayToDuration(overlay: VisualOverlay, total: number): VisualOverlay {
  if (!Number.isFinite(total) || total <= 0) return overlay;
  const duration = Math.max(0.1, Math.min(overlay.end - overlay.start, total));
  const start = Math.max(0, Math.min(overlay.start, Math.max(0, total - duration)));
  const end = Math.min(total, start + duration);
  return Math.abs(start - overlay.start) < 0.0001 && Math.abs(end - overlay.end) < 0.0001 ? overlay : { ...overlay, start, end };
}

/** Source timestamps for visible output frames, including a partial range-start frame. */
export function* overlayFrameTimestamps(overlay: VisualOverlay, fps: number, rangeStart: number, rangeEnd: number, origin = 0): Generator<number> {
  if (!Number.isFinite(fps) || fps <= 0 || !Number.isFinite(origin) || !Number.isFinite(rangeStart) || !Number.isFinite(rangeEnd) || rangeEnd <= rangeStart) throw new RangeError("Invalid overlay frame range.");
  const first = Math.max(0, Math.floor(Math.max(rangeStart, overlay.start) * fps) - 1);
  for (let index = first; ; index++) {
    const time = index / fps;
    if (time >= rangeEnd || time >= overlay.end) break;
    if (time + 1 / fps <= rangeStart) continue;
    const source = overlaySourceTime(overlay, time);
    if (source !== null) yield origin + source;
  }
}
