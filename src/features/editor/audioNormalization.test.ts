import { describe, expect, it } from "vitest";
import { audioBufferPeak, normalizationGain, scaleGainKeyframes } from "./audioNormalization";

describe("audio normalization", () => {
  it("calculates a bounded gain with headroom", () => {
    expect(normalizationGain(0.45)).toBeCloseTo(1);
    expect(normalizationGain(1.8)).toBeCloseTo(0.5);
    expect(normalizationGain(0)).toBe(1);
  });

  it("rejects invalid targets and scans all channels", () => {
    expect(() => normalizationGain(1, 0)).toThrow(RangeError);
    const channels = [new Float32Array([0.1, -0.2]), new Float32Array([0.7, -0.4])];
    expect(audioBufferPeak({ numberOfChannels: 2, length: 2, getChannelData: channel => channels[channel] })).toBeCloseTo(0.7);
  });

  it("preserves gain automation while applying the normalization multiplier", () => {
    const keyframes = [{ time: 0, value: 1, interpolation: "linear" as const }, { time: 4, value: 0.5, interpolation: "hold" as const }];
    expect(scaleGainKeyframes(keyframes, 0.5)).toEqual([
      { time: 0, value: 0.5, interpolation: "linear" },
      { time: 4, value: 0.25, interpolation: "hold" },
    ]);
    expect(keyframes[0].value).toBe(1);
    expect(scaleGainKeyframes(undefined, 0.5)).toBeUndefined();
  });
});
