import { describe, expect, it } from "vitest";
import { summedAudioPeak } from "./audioLevel";

describe("audio clipping level", () => {
  it("sums active normalized gains and applies master volume", () => {
    expect(summedAudioPeak([0.75, 0.5, -1, Number.NaN], 0.8)).toBeCloseTo(1);
  });

  it("rejects an invalid master volume", () => {
    expect(() => summedAudioPeak([1], 1.1)).toThrow(/Master volume/);
  });
});
