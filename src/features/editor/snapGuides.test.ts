import { describe, expect, it } from "vitest";
import { snapBoxPosition, snapToGuide } from "./snapGuides";

describe("snap guides", () => {
  it("snaps to the closest guide within tolerance", () => {
    expect(snapToGuide(.49, [0, .5, 1])).toBe(.5);
    expect(snapToGuide(.46, [0, .5, 1])).toBe(.46);
  });

  it("ignores invalid guides and values", () => {
    expect(snapToGuide(Number.NaN, [0, .5])).toBeNaN();
    expect(snapToGuide(.5, [Number.NaN, .5])).toBe(.5);
  });

  it("provides centered and edge guides for a normalized box", () => {
    expect(snapBoxPosition(.01, .41, .2, .2)).toEqual({ x: 0, y: .4 });
  });
});
