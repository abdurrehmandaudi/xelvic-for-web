import { describe, expect, it } from "vitest";
import { createAudioProcessorState, normalizeAudioProcessing, processStereoBlock } from "./audioProcessing";

describe("audio processing", () => {
  it("clamps persisted controls and leaves neutral audio unchanged within the filter settling sample", () => {
    expect(normalizeAudioProcessing({ low: 4, mid: -4, high: Number.NaN, noiseReduction: 2 })).toEqual({ low: 1, mid: -1, high: 0, noiseReduction: 1 });
    const left = Float32Array.from([0, 0.2, -0.1]);
    const right = Float32Array.from(left);
    processStereoBlock(left, right, undefined, createAudioProcessorState());
    expect(left[0]).toBeCloseTo(0);
    expect(left[1]).toBeCloseTo(0.2, 6);
    expect(left[2]).toBeCloseTo(-0.1, 6);
  });

  it("applies tone gain and removes a quiet tail with noise reduction", () => {
    const left = Float32Array.from([0.6, 0.6, 0.001]);
    const right = Float32Array.from([0.6, 0.6, 0.001]);
    processStereoBlock(left, right, { mid: 0.5, noiseReduction: 1 });
    expect(left[1]).toBeGreaterThan(0.6);
    expect(left[2]).toBeCloseTo(0, 4);
    expect(right[0]).toBeCloseTo(left[0], 6);
    expect(right[1]).toBeCloseTo(left[1], 6);
  });
});
