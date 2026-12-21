import { describe, expect, it } from "vitest";
import { afterGift, rewardDetails } from "./rewardDeck";
import type { Catalogue, GiftRow } from "./types";

const figure: GiftRow = {
  id: "one", key: "foxy", kind: "character", name: "Foxy", state: "offered", at: null,
};
const theme: GiftRow = { ...figure, id: "two", key: "custom", kind: "theme", name: "Sky" };

describe("Foil Deck", () => {
  it("keeps the next gift by ID even when the inbox refreshes during a reveal", () => {
    const original = [figure, theme, { ...figure, id: "three" }];
    expect(afterGift(original, theme.id)).toBe("three");
    expect(afterGift(original, "three")).toBe("one");
    expect(afterGift([figure], figure.id)).toBeUndefined();
    expect(afterGift([], figure.id)).toBeUndefined();
  });

  it("uses the figure returned by the server and keeps the catalogue as a fallback", () => {
    const catalogue = {
      characters: [{ key: "foxy", wait: "/old.png", typing: "/typing.png" }],
    } as Catalogue;
    expect(rewardDetails(figure, catalogue).pictures).toEqual(["/old.png", "/typing.png"]);
    const details = rewardDetails(figure, catalogue, {
      gift: figure, item: { name: "Foxy II", wait: "", typing: "/typing.png", bio: "/bio.png" }, already: false,
    });
    expect(details.figure).toBe(true);
    expect(details.name).toBe("Foxy II");
    expect(details.pictures).toEqual(["/typing.png", "/bio.png", "/old.png"]);
  });

  it("supports already-open themes with artwork and key in the resolved item", () => {
    const gift = { ...theme, key: "" };
    const details = rewardDetails(gift, undefined, {
      gift, item: { key: "custom", cover: "/sky.webp", face: "/face.png" }, already: true,
    });
    expect(details).toMatchObject({ figure: false, key: "custom", name: "Sky", pictures: ["/sky.webp", "/face.png"] });
  });

  it("keeps missing or unusable artwork out of the preview", () => {
    expect(rewardDetails(theme, undefined, {
      gift: theme, item: { cover: null, face: " ", cover_light: 1 }, already: false,
    }).pictures).toEqual([]);
  });
});
