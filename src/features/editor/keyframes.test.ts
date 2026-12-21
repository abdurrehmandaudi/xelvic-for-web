import { describe, expect, it } from "vitest";
import { easeKeyframe, evaluateKeyframes, prepareKeyframes, type NumberKeyframe } from "./keyframes";

describe("keyframe easing", () => {
  it("computes linear and quadratic easing with bounded progress", () => {
    expect(easeKeyframe(0.25, "linear")).toBe(0.25);
    expect(easeKeyframe(0.25, "ease-in")).toBe(0.0625);
    expect(easeKeyframe(0.25, "ease-out")).toBe(0.4375);
    expect(easeKeyframe(0.25, "ease-in-out")).toBe(0.125);
    expect(easeKeyframe(0.75, "ease-in-out")).toBe(0.875);
    expect(easeKeyframe(-1, "linear")).toBe(0);
    expect(easeKeyframe(2, "linear")).toBe(1);
  });
  it("holds until the next keyframe", () => {
    expect(easeKeyframe(0.999, "hold")).toBe(0);
    expect(easeKeyframe(1, "hold")).toBe(1);
  });
});

describe("numeric keyframe evaluation", () => {
  const frames: NumberKeyframe[] = [
    { time: 2, value: 10, interpolation: "linear" },
    { time: 4, value: 30, interpolation: "hold" },
    { time: 6, value: 50, interpolation: "linear" },
  ];
  it("handles empty, single, outside and exact boundary values", () => {
    expect(evaluateKeyframes([], 3, 7)).toBe(7);
    expect(evaluateKeyframes(frames.slice(0, 1), 10, 0)).toBe(10);
    expect(evaluateKeyframes(frames, 1, 0)).toBe(10);
    expect(evaluateKeyframes(frames, 3, 0)).toBe(20);
    expect(evaluateKeyframes(frames, 4, 0)).toBe(30);
    expect(evaluateKeyframes(frames, 5.9, 0)).toBe(30);
    expect(evaluateKeyframes(frames, 6, 0)).toBe(50);
    expect(evaluateKeyframes(frames, 8, 0)).toBe(50);
  });
  it("sorts without changing the input and uses the last duplicate", () => {
    const shuffled: NumberKeyframe[] = [frames[2], frames[0], { time: 2, value: 20, interpolation: "linear" }, frames[1]];
    expect(evaluateKeyframes(shuffled, 3, 0)).toBe(25);
    expect(shuffled[0]).toBe(frames[2]);
  });
  it("rejects nonfinite values", () => {
    expect(() => evaluateKeyframes(frames, NaN, 0)).toThrow(RangeError);
    expect(() => evaluateKeyframes([{ time: 1, value: Infinity, interpolation: "linear" }], 1, 0)).toThrow(RangeError);
  });
  it("freezes a reusable evaluator against later changes to source frames", () => {
    const editable: NumberKeyframe[] = [{ time: 0, value: 0, interpolation: "linear" }, { time: 1, value: 10, interpolation: "linear" }];
    const sample = prepareKeyframes(editable, 0);
    editable[1].value = 100;
    expect(sample(0.5)).toBe(5);
  });
  it("returns the evaluated value used when inserting an effect keyframe", () => {
    const effectFrames: NumberKeyframe[] = [
      { time: 0, value: 0.2, interpolation: "linear" },
      { time: 2, value: 0.8, interpolation: "linear" },
    ];
    expect(evaluateKeyframes(effectFrames, 1, 1)).toBeCloseTo(0.5);
  });
});
