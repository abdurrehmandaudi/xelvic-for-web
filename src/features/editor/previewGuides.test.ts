import { describe, expect, it } from "vitest";
import { safeAreaRects } from "./previewGuides";

describe("preview safe-area guides", () => {
  it("keeps title safe area inside the canvas", () => {
    expect(safeAreaRects(1000, 500).title).toEqual({ x: 100, y: 50, width: 800, height: 400 });
  });
  it("keeps the action-safe rectangle wider than the title-safe rectangle", () => {
    const areas = safeAreaRects(1000, 500);
    expect(areas.action.width).toBeGreaterThan(areas.title.width);
    expect(areas.action.height).toBeGreaterThan(areas.title.height);
  });
});
