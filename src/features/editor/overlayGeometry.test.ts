import { describe, expect, it } from "vitest";
import type { VisualOverlay } from "./doc";
import { nudgeOverlayAtTime, overlayGeometryAtTime, overlayLocalPoint, resetOverlayGeometry, setOverlayGeometryAtTime } from "./overlayGeometry";

describe("overlayLocalPoint", () => {
  it("nudges the active keyframe without flattening the base transform", () => {
    const item = { id: "nudge", file: new File([], "nudge.png"), url: "blob:nudge", start: 0, end: 2, x: 0.1, y: 0.2, width: 0.3, height: 0.2, keyframes: { x: [{ time: 1, value: 0.4, interpolation: "linear" as const }], y: [{ time: 1, value: 0.5, interpolation: "linear" as const }] } } as VisualOverlay;
    const next = nudgeOverlayAtTime(item, 1, 0.05, -0.05);
    expect(next.x).toBe(0.1);
    expect(next.y).toBe(0.2);
    expect(next.keyframes?.x?.[0].value).toBeCloseTo(0.45);
    expect(next.keyframes?.y?.[0].value).toBeCloseTo(0.45);
  });
  it("maps a pointer on a rotated overlay back to its source bounds", () => {
    const item = { x: 0.25, y: 0.25, width: 0.5, height: 0.25, rotation: 90 } as const;
    const local = overlayLocalPoint(item, 0.625, 0.5);
    expect(local.x).toBeCloseTo(0.625, 6);
    expect(local.y).toBeCloseTo(0.25, 6);
  });

  it("leaves unrotated coordinates unchanged", () => {
    const item = { x: 0.1, y: 0.2, width: 0.3, height: 0.4, rotation: 0 } as const;
    expect(overlayLocalPoint(item, 0.2, 0.3)).toEqual({ x: 0.2, y: 0.3 });
  });

  it("uses a custom anchor as the rotation pivot", () => {
    const item = { x: 0.2, y: 0.2, width: 0.4, height: 0.2, rotation: 90, anchorX: 0, anchorY: 0 } as const;
    const local = overlayLocalPoint(item, 0.2, 0.4);
    expect(local.x).toBeCloseTo(0.4, 6);
    expect(local.y).toBeCloseTo(0.2, 6);
  });

  it("resolves keyframed geometry at the playhead", () => {
    const item = { x: 0.1, y: 0.2, width: 0.3, height: 0.4, keyframes: { x: [{ time: 0, value: 0.1, interpolation: "linear" as const }, { time: 2, value: 0.5, interpolation: "linear" as const }], rotation: [{ time: 0, value: 0, interpolation: "linear" as const }, { time: 2, value: 90, interpolation: "linear" as const }] } } as VisualOverlay;
    const geometry = overlayGeometryAtTime(item, 1);
    expect(geometry.x).toBeCloseTo(0.3, 6);
    expect(geometry.rotation).toBeCloseTo(45, 6);
  });

  it("updates the active keyframe instead of flattening an animated field", () => {
    const item = { id: "drag", file: new File([], "drag.png"), url: "blob:drag", start: 0, end: 2, x: 0.1, y: 0.2, width: 0.3, height: 0.4, keyframes: { x: [{ time: 0, value: 0.1, interpolation: "linear" as const }, { time: 1, value: 0.4, interpolation: "linear" as const }] } } as VisualOverlay;
    const next = setOverlayGeometryAtTime(item, 1, { x: 0.6 });
    expect(next.x).toBe(0.1);
    expect(next.keyframes?.x?.map(frame => frame.value)).toEqual([0.1, 0.6]);
  });

  it("resolves and edits animated opacity at the active playhead", () => {
    const item = { id: "opacity", file: new File([], "opacity.png"), url: "blob:opacity", start: 0, end: 2, x: 0, y: 0, width: 0.2, height: 0.2, opacity: 1, keyframes: { opacity: [{ time: 0, value: 1, interpolation: "linear" as const }, { time: 2, value: 0.2, interpolation: "linear" as const }] } } as VisualOverlay;
    expect(overlayGeometryAtTime(item, 1).opacity).toBeCloseTo(0.6, 6);
    const next = setOverlayGeometryAtTime(item, 1, { opacity: 0.4 });
    expect(next.opacity).toBe(1);
    expect(next.keyframes?.opacity?.map(frame => frame.value)).toEqual([1, 0.4, 0.2]);
  });
  it("resets transform state without changing media timing or crop", () => {
    const item = { id: "reset", file: new File([], "reset.png"), url: "blob:reset", start: 2, end: 4, x: 0.1, y: 0.2, width: 0.4, height: 0.2, rotation: 38, opacity: 0.4, anchorX: 0, anchorY: 1, flipX: true, flipY: true, crop: { x: 0.1, y: 0.2, width: 0.6, height: 0.5 }, keyframes: { x: [{ time: 2, value: 0.1, interpolation: "linear" as const }] } } as VisualOverlay;
    const next = resetOverlayGeometry(item);
    expect(next).toMatchObject({ x: 0.3, y: 0.4, width: 0.4, height: 0.2, rotation: 0, opacity: 1, anchorX: 0.5, anchorY: 0.5, flipX: false, flipY: false, start: 2, end: 4, crop: item.crop });
    expect(next.keyframes).toBeUndefined();
  });
});
