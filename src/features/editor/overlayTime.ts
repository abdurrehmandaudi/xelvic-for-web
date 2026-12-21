import type { VisualOverlay } from './doc';
/** Video layers play once, holding their last source frame if extended. */
export function overlaySourceTime(overlay: VisualOverlay, time: number): number | null {
  // Persisted drafts can contain malformed timing after an interrupted or
  // older migration. Rendering must fail closed rather than propagating NaN
  // into decoder seeks or canvas timestamps.
  if (!Number.isFinite(time) || !Number.isFinite(overlay.start) || !Number.isFinite(overlay.end) || overlay.end <= overlay.start) return null;
  const sourceStart = overlay.sourceStart ?? 0;
  const sourceDuration = overlay.sourceDuration ?? (overlay.end - overlay.start);
  if (!Number.isFinite(sourceStart) || sourceStart < 0 || !Number.isFinite(sourceDuration) || sourceDuration <= 0 || sourceStart >= sourceDuration) return null;
  if (time < overlay.start || time >= overlay.end) return null;
  return Math.max(sourceStart, Math.min(sourceStart + time - overlay.start, Math.max(sourceStart, sourceDuration - 0.001)));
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
