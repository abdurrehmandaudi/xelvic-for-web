import { describe, expect, it, vi } from "vitest";
import { prepareLayerGain, prepareLayerPan, scheduleLayerGain, scheduleLayerPan } from "./layerGain";

describe("layer gain automation", () => {
  it("combines fade and keyframes even when the base gain is zero", () => {
    const layer = { id: "a", file: new File([], "a.wav"), url: "", at: 5, seconds: 4, gain: 0, fadeIn: 2, keyframes: [{ time: 5, value: 1, interpolation: "linear" as const }, { time: 9, value: 0, interpolation: "linear" as const }] };
    const value = prepareLayerGain(layer, 0.5);
    expect(value(6)).toBeCloseTo(0.1875);
    const setValueCurveAtTime = vi.fn();
    scheduleLayerGain({ setValueCurveAtTime } as unknown as AudioParam, layer, 0.5, 1, 10, 2);
    const [curve, start, duration] = setValueCurveAtTime.mock.calls[0];
    expect(start).toBe(10);
    expect(duration).toBe(2);
    expect(curve[0]).toBeCloseTo(value(6));
    expect(curve[curve.length - 1]).toBeCloseTo(value(8));
  });
  it("evaluates bounded project-time pan automation", () => {
    const layer = { id: "a", file: new File([], "a.wav"), url: "", at: 0, seconds: 4, gain: 1, pan: .25, panKeyframes: [{ time: 1, value: -2, interpolation: "linear" as const }, { time: 3, value: 2, interpolation: "linear" as const }] };
    const pan = prepareLayerPan(layer);
    expect(pan(0)).toBe(-1);
    expect(pan(1)).toBe(-1);
    expect(pan(2)).toBe(0);
    expect(pan(3)).toBe(1);
  });
  it("schedules pan automation on the live preview clock", () => {
    const layer = { id: "a", file: new File([], "a.wav"), url: "", at: 5, seconds: 4, gain: 1, pan: 0, panKeyframes: [{ time: 5, value: -1, interpolation: "linear" as const }, { time: 9, value: 1, interpolation: "linear" as const }] };
    const setValueCurveAtTime = vi.fn();
    scheduleLayerPan({ setValueCurveAtTime } as unknown as AudioParam, layer, 1, 10, 2);
    const [curve, start, duration] = setValueCurveAtTime.mock.calls[0];
    expect(start).toBe(10);
    expect(duration).toBe(2);
    expect(curve[0]).toBeCloseTo(-0.5);
    expect(curve[curve.length - 1]).toBeCloseTo(0.5);
  });
});
