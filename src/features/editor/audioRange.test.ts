import { describe, expect, it } from "vitest";
import { sliceAudioRange } from "./audioRange";

describe("export audio range", () => {
  it("cuts both planar channels at exact sample boundaries", () => {
    const data = Float32Array.from([0, 1, 2, 3, 4, 5, 10, 11, 12, 13, 14, 15]);
    const first = sliceAudioRange(data, 2, 10, 0, 0.2, 0.5)!;
    expect([...first.data]).toEqual([2, 3, 4, 12, 13, 14]);
    expect(first.timestamp).toBe(0);
    expect(first.projectTime).toBe(0.2);
  });
  it("preserves timestamps across blocks and omits outside samples", () => {
    const data = Float32Array.from([0, 1, 2, 3]);
    expect(sliceAudioRange(data, 1, 10, 0, 0.35, 0.8)).toBeNull();
    const next = sliceAudioRange(data, 1, 10, 4, 0.35, 0.8)!;
    expect(next.timestamp).toBe(0);
    expect([...next.data]).toEqual([0, 1, 2, 3]);
    expect(sliceAudioRange(data, 1, 10, 8, 0.35, 0.8)).toBeNull();
  });
});
