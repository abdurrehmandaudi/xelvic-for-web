import { describe, expect, it } from "vitest";
import { figureOnChat, themePoses } from "./model";
import type { CatalogueTheme } from "./types";

describe("theme preview poses", () => {
  it("uses the bundled character for illustrated themes only", () => {
    expect(themePoses("teddy")?.typing).toBe("/themes/teddy/typing.png");
    expect(themePoses("monsoon")).toBeNull();
  });

  it("shows a pending choice without changing the saved figure", () => {
    const row = {
      character_wait: "current.png",
      character_boy_wait: "boy.png",
      character_girl_wait: "girl.png",
      character_girl_typing: "typing.png",
    } as CatalogueTheme;
    expect(themePoses("custom", row, "girl")?.typing).toBe("typing.png");
    expect(themePoses("custom", row, "boy")?.wait).toBe("boy.png");
    expect(themePoses("custom", row, "boy")?.typing).toBe("boy.png");
    expect(themePoses("custom", row)?.wait).toBe("current.png");
  });

  it("uses the available pose when there is only one", () => {
    const row = { character_bio: "bio.png" } as CatalogueTheme;
    expect(themePoses("custom", row)).toEqual({ wait: "bio.png", typing: "bio.png", bio: "bio.png" });
  });
});

/**
 * The four values staff can set a figure to, and which surface each one opens.
 * `both` and `chat` stand over a composer; `profile` and `none` do not. The
 * pairs are what matter: `chat` is refused a profile and `profile` is refused a
 * convo, so a rule that admitted three of the four values would look right on
 * the shop's own figures and be wrong on every theme's.
 */
describe("whether a figure comes up over a composer", () => {
  it("let a figure meant for both places come up", () => {
    expect(figureOnChat("both")).toBe(true);
  });

  it("let a figure meant for the convo come up", () => {
    expect(figureOnChat("chat")).toBe(true);
  });

  it("refuse one staff set aside for the profile", () => {
    expect(figureOnChat("profile")).toBe(false);
  });

  it("refuse one staff turned off altogether", () => {
    expect(figureOnChat("none")).toBe(false);
  });

  it("let the app's own figure come up, since no row sets its placement", () => {
    // The bundled figure is drawn from the bundle and has no shelf row, so
    // there is nobody's `placement` for this to read.
    expect(figureOnChat(undefined)).toBe(true);
  });
});
