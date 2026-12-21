import { describe, expect, it } from "vitest";
import { dripScene } from "./dripScenes";

describe("Drip stage presets", () => {
  it("keeps the scene tied to the server key when the name changes", () => {
    expect(dripScene({ key: "shadow-king", name: "Ren" })).toMatchObject({
      title: "Crimson Throne",
      effect: "embers",
      image: "/drip/stage/crimson.jpg",
    });
  });

  it.each([
    ["Shadow King 👑", "Crimson Throne"],
    ["Mr. Doctor", "Clear Skies"],
    ["VIOLET VIXEN", "Neon Rush"],
    ["PandaX", "Fast Lane"],
  ])("matches an uploaded %s by display name", (name, title) => {
    expect(dripScene({ key: "upload-279", name }).title).toBe(title);
  });

  it("gives newly uploaded figures a working stage", () => {
    const fallback = dripScene({ key: "classic", name: "Classic" });
    expect(dripScene({ key: "constructor", name: "New figure" })).toEqual(fallback);
  });
});
