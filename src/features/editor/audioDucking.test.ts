import { describe, expect, it } from "vitest";
import { duckingMultiplier } from "./audioDucking";

describe("audio ducking", () => {
  it("lowers music only inside the voiceover window", () => {
    const voice = { at: 2, seconds: 3 };
    expect(duckingMultiplier(1.99, voice, true)).toBe(1);
    expect(duckingMultiplier(2, voice, true)).toBeCloseTo(0.35);
    expect(duckingMultiplier(4.9, voice, true)).toBeCloseTo(0.35);
    expect(duckingMultiplier(5, voice, true)).toBe(1);
  });

  it("remains neutral when disabled or absent", () => {
    expect(duckingMultiplier(2, null, true)).toBe(1);
    expect(duckingMultiplier(2, { at: 0, seconds: 4 }, false)).toBe(1);
  });
});
