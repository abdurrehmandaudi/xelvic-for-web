import type { VisualOverlay } from "./doc";
import { prepareKeyframes } from "./keyframes";

export type OverlayGeometry = Pick<VisualOverlay, "x" | "y" | "width" | "height" | "rotation" | "opacity" | "anchorX" | "anchorY">;
export type OverlayGeometryPatch = Partial<Pick<OverlayGeometry, "x" | "y" | "width" | "height" | "rotation" | "opacity">>;

/** Resolve animated geometry at a project time for hit-testing and chrome. */
export function overlayGeometryAtTime(item: VisualOverlay, time: number): OverlayGeometry {
  const value = (field: "x" | "y" | "width" | "height" | "rotation" | "opacity", base: number) => prepareKeyframes(item.keyframes?.[field] ?? [], base)(time);
  return {
    x: value("x", item.x),
    y: value("y", item.y),
    width: Math.max(0.001, value("width", item.width)),
    height: Math.max(0.001, value("height", item.height)),
    rotation: value("rotation", item.rotation ?? 0),
    opacity: Math.max(0, Math.min(1, value("opacity", item.opacity ?? 1))),
    anchorX: item.anchorX,
    anchorY: item.anchorY,
  };
}

/** Apply a pointer edit at the playhead without flattening existing keyframes. */
export function setOverlayGeometryAtTime(item: VisualOverlay, time: number, patch: OverlayGeometryPatch): VisualOverlay {
  const next: VisualOverlay = { ...item };
  const keyframes = { ...(item.keyframes ?? {}) };
  const boundedTime = Math.max(item.start, Math.min(item.end - 0.001, time));
  for (const field of ["x", "y", "width", "height", "rotation", "opacity"] as const) {
    const value = patch[field];
    if (value == null || !Number.isFinite(value)) continue;
    const frames = keyframes[field] ?? [];
    if (!frames.length) {
      next[field] = value;
      continue;
    }
    const index = frames.findIndex(frame => Math.abs(frame.time - boundedTime) < 0.001);
    const updated = index >= 0
      ? frames.map((frame, frameIndex) => frameIndex === index ? { ...frame, value } : frame)
      : [...frames, { time: boundedTime, value, interpolation: "linear" as const }].sort((a, b) => a.time - b.time);
    keyframes[field] = updated;
  }
  return Object.keys(keyframes).length ? { ...next, keyframes } : next;
}

/** Move an overlay at the playhead without flattening active keyframes. */
export function nudgeOverlayAtTime(item: VisualOverlay, time: number, dx: number, dy: number): VisualOverlay {
  const geometry = overlayGeometryAtTime(item, time);
  return setOverlayGeometryAtTime(item, time, {
    x: Math.max(0, Math.min(1 - geometry.width, geometry.x + dx)),
    y: Math.max(0, Math.min(1 - geometry.height, geometry.y + dy)),
  });
}

/** Reset an overlay's canvas transform while retaining its media, crop, timing and effects. */
export function resetOverlayGeometry(item: VisualOverlay): VisualOverlay {
  const width = Math.max(0.001, Math.min(1, Number.isFinite(item.width) ? item.width : 1));
  const height = Math.max(0.001, Math.min(1, Number.isFinite(item.height) ? item.height : 1));
  return {
    ...item,
    x: Math.max(0, (1 - width) / 2),
    y: Math.max(0, (1 - height) / 2),
    width,
    height,
    rotation: 0,
    opacity: 1,
    anchorX: 0.5,
    anchorY: 0.5,
    flipX: false,
    flipY: false,
    keyframes: undefined,
  };
}

/** Convert a canvas pointer into the overlay's unrotated local space. */
export function overlayLocalPoint(item: OverlayGeometry, x: number, y: number) {
  const anchorX = Math.max(0, Math.min(1, item.anchorX ?? 0.5));
  const anchorY = Math.max(0, Math.min(1, item.anchorY ?? 0.5));
  const pivotX = item.x + item.width * anchorX;
  const pivotY = item.y + item.height * anchorY;
  const radians = -((item.rotation ?? 0) * Math.PI) / 180;
  const dx = x - pivotX;
  const dy = y - pivotY;
  const cos = Math.cos(radians);
  const sin = Math.sin(radians);
  return {
    x: pivotX + dx * cos - dy * sin,
    y: pivotY + dx * sin + dy * cos,
  };
}
