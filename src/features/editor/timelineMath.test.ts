import { describe, expect, it } from "vitest";
import { rulerStep, rulerTicks, timeAtPixel, timelineTime } from "./timelineMath";

describe("timeline geometry", () => {
  it("maps and clamps pointer coordinates to project time", () => {
    expect(timeAtPixel(250, 1000, 120)).toBe(30);
    expect(timeAtPixel(-10, 1000, 120)).toBe(0);
    expect(timeAtPixel(1100, 1000, 120)).toBe(120);
    expect(timeAtPixel(5, 0, 120)).toBe(0);
  });
  it("increases ruler detail when the timeline is zoomed in", () => {
    expect(rulerStep(120, 900)).toBe(20);
    expect(rulerStep(120, 9000)).toBe(2);
    expect(rulerTicks(10, 1000)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  });
  it("labels long projects and subsecond ticks without losing precision", () => {
    expect(timelineTime(3701, 10)).toBe("1:01:41");
    expect(timelineTime(1.25, 0.05)).toBe("0:01.25");
  });
});
