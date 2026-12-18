import { describe, expect, it } from "vitest";
import { ratioLabel, studioLayout, studioRatios } from "./studioLayout";

describe("Studio aspect layouts", () => {
  it.each(studioRatios)("fits %s in the corresponding workspace", (name, ratio) => {
    expect(ratioLabel(ratio)).toBe(name);
    expect(studioLayout(ratio)).toBe(
      ["9:16", "4:5", "3:4"].includes(name) ? "portrait" : name === "1:1" ? "square" : "landscape",
    );
  });
  it("supports source videos with non-preset dimensions", () => {
    expect(studioLayout(1080 / 1081)).toBe("square");
    expect(studioLayout(2.39)).toBe("landscape");
    expect(studioLayout(0.67)).toBe("portrait");
  });
});
