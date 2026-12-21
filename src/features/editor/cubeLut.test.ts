import { describe, expect, it } from "vitest";
import { applyCubeLut, parseCubeLut } from "./cubeLut";

const identity = `TITLE "Identity"\nLUT_3D_SIZE 2\n0 0 0\n1 0 0\n0 1 0\n1 1 0\n0 0 1\n1 0 1\n0 1 1\n1 1 1`;

describe("cube LUT", () => {
  it("parses a 3D cube and preserves identity colors", () => {
    const lut = parseCubeLut(identity);
    const pixels = new Uint8ClampedArray([12, 128, 240, 255]);
    applyCubeLut(pixels, lut);
    expect([...pixels]).toEqual([12, 128, 240, 255]);
  });

  it("rejects incomplete or 1D LUTs", () => {
    expect(() => parseCubeLut("LUT_1D_SIZE 2\n0 0 0\n1 1 1")).toThrow(/1D/);
    expect(() => parseCubeLut("LUT_3D_SIZE 2\n0 0 0")).toThrow(/expected 8/);
  });
});
