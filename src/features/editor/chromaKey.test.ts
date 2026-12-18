import { describe, expect, it } from "vitest";
import { applyChromaKey } from "./chromaKey";

describe("chroma key", () => {
  it("removes key-colour pixels and softens the edge", () => {
    const data = new Uint8ClampedArray([0, 255, 0, 255, 255, 0, 0, 255, 30, 220, 0, 255]);
    applyChromaKey(data, { color: "#00ff00", tolerance: 0, softness: 0.2 });
    expect(data[3]).toBe(0);
    expect(data[7]).toBe(255);
    expect(data[11]).toBeLessThan(255);
  });

  it("rejects malformed data and colors", () => {
    expect(() => applyChromaKey(new Uint8ClampedArray(3), { color: "green", tolerance: 0, softness: 0.1 })).toThrow(RangeError);
    expect(() => applyChromaKey(new Uint8ClampedArray(4), { color: "green", tolerance: 0, softness: 0.1 })).toThrow(RangeError);
  });
});
