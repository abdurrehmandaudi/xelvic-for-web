import { describe, expect, it } from "vitest";
import { audioKeyframeTimes, compositionKeyframeTimes, overlayKeyframeTimes } from "./timelineKeyframes";
import type { CompositionClip } from "./composition";
import type { Layer, VisualOverlay } from "./doc";

const frame = (time: number) => ({ time, value: 1, interpolation: "linear" as const });

describe("timelineKeyframes", () => {
  it("collects geometry, audio, effect and color lanes in sorted order", () => {
    const clip = { transform: { x: { value: 0, keyframes: [frame(2)] }, y: { value: 0 }, width: { value: 1 }, height: { value: 1 }, rotation: { value: 0 }, opacity: { value: 1 } }, volume: { value: 1, keyframes: [frame(1)] }, pan: { value: 0, keyframes: [frame(3)] }, effectAmount: { value: 1, keyframes: [frame(4)] }, adjustmentKeyframes: { brightness: [frame(0.5)] } } as unknown as CompositionClip;
    expect(compositionKeyframeTimes(clip)).toEqual([0.5, 1, 2, 3, 4]);
  });

  it("collects visual overlay automation markers", () => {
    const overlay = { keyframes: { x: [frame(2)] }, effectKeyframes: [frame(1)], adjustmentKeyframes: { contrast: [frame(3)] } } as unknown as VisualOverlay;
    expect(overlayKeyframeTimes(overlay)).toEqual([1, 2, 3]);
  });

  it("collects gain and pan markers for imported audio layers", () => {
    const layer = { keyframes: [frame(2)], panKeyframes: [frame(1)] } as unknown as Layer;
    expect(audioKeyframeTimes(layer)).toEqual([1, 2]);
  });
});
