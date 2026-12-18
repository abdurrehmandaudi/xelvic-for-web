import { describe, expect, it } from "vitest";
import { moveAudioLayer, moveVisualLayer, selectionMoveDelta, splitAudioLayer, trimAudioLayer } from "./moveAnimatedLayer";
import { prepareKeyframes } from "./keyframes";

describe("moving animated layers", () => {
  it("clamps a grouped movement once, preserving spacing", () => {
    expect(selectionMoveDelta([2, 5], -4)).toBe(-2);
    expect(selectionMoveDelta([2, 5], 3)).toBe(3);
  });
  it("preserves relative visual animation when moved and clamped", () => {
    const frames = [{ time: 4, value: 0, interpolation: "linear" as const }, { time: 6, value: 1, interpolation: "linear" as const }];
    const layer = { id: "v", file: new File([], "a.png"), url: "", start: 4, end: 7, x: 0, y: 0, width: 1, height: 1, keyframes: { x: frames } };
    const moved = moveVisualLayer(layer, -1);
    expect(moved.start).toBe(0);
    expect(moved.end).toBe(3);
    expect(prepareKeyframes(moved.keyframes!.x!, 0)(1)).toBeCloseTo(prepareKeyframes(frames, 0)(5));
    expect(frames[0].time).toBe(4);
  });
  it("preserves gain automation relative to an audio clip", () => {
    const layer = { id: "a", file: new File([], "a.wav"), url: "", at: 2, seconds: 4, gain: 1, keyframes: [{ time: 3, value: 0.5, interpolation: "linear" as const }], panKeyframes: [{ time: 3, value: -.5, interpolation: "linear" as const }] };
    const moved = moveAudioLayer(layer, 8);
    expect(moved.keyframes![0].time).toBe(9);
    expect(moved.panKeyframes![0].time).toBe(9);
    expect(layer.keyframes[0].time).toBe(3);
  });
  it("splits gain and pan automation at a continuous project-time boundary", () => {
    const layer = { id: "a", file: new File([], "a.wav"), url: "", at: 0, seconds: 6, gain: 1, pan: 0, keyframes: [{ time: 0, value: 0, interpolation: "linear" as const }, { time: 6, value: 1, interpolation: "linear" as const }], panKeyframes: [{ time: 0, value: -1, interpolation: "linear" as const }, { time: 6, value: 1, interpolation: "linear" as const }] };
    const split = splitAudioLayer(layer, 3);
    expect(split).not.toBeNull();
    expect(split![0].seconds).toBe(3);
    expect(split![1].sourceStart).toBe(3);
    expect(split![0].keyframes?.at(-1)?.value).toBeCloseTo(.5);
    expect(split![1].keyframes?.[0].value).toBeCloseTo(.5);
    expect(split![0].panKeyframes?.at(-1)?.value).toBeCloseTo(0);
    expect(split![1].panKeyframes?.[0].value).toBeCloseTo(0);
  });
  it("keeps edge fades on their original split segments", () => {
    const layer = { id: "a", file: new File([], "a.wav"), url: "", at: 0, seconds: 6, gain: 1, fadeIn: 1.25, fadeOut: 1.5 };
    const split = splitAudioLayer(layer, 3);
    expect(split).not.toBeNull();
    expect(split![0].fadeIn).toBe(1.25);
    expect(split![0].fadeOut).toBe(0);
    expect(split![1].fadeIn).toBe(0);
    expect(split![1].fadeOut).toBe(1.5);
  });
  it("trims and restores audio without crossing source or project boundaries", () => {
    const layer = { id: "a", file: new File([], "a.wav"), url: "", at: 2, seconds: 5, sourceDuration: 5, gain: 1 };
    const trimmed = trimAudioLayer(layer, "start", 2, 20);
    expect([trimmed.at, trimmed.sourceStart, trimmed.seconds]).toEqual([4, 2, 3]);
    const extended = trimAudioLayer(trimmed, "end", 4, 20);
    expect(extended.seconds).toBe(3);
    const restored = trimAudioLayer(trimmed, "start", -3, 20);
    expect([restored.at, restored.sourceStart, restored.seconds]).toEqual([2, 0, 5]);
    expect(trimAudioLayer(layer, "end", 4, 6).seconds).toBe(4);
  });
});
