import { describe, expect, it } from "vitest";
import { TONES } from "@/theme/catalog";
import { designForName, mixedDesign, tonesIn } from "@/theme/shelf";
import { pickTone } from "./mixPalette";

const [pink, red, gold, green] = TONES;

describe("Mix your own", () => {
  it("keeps the primary when replacing the third slot and preserves the original list", () => {
    const initial = [pink, red, gold];
    expect(pickTone(initial, green, true)).toEqual([pink, red, green]);
    expect(initial).toEqual([pink, red, gold]);
    expect(pickTone(initial, green, false)).toEqual([green]);
  });

  it("removes a selected colour without allowing an empty theme", () => {
    expect(pickTone([red, gold], red, true)).toEqual([gold]);
    expect(pickTone([red], red, true)).toEqual([red]);
  });

  it("round trips an ordered mix through the existing theme key in both appearances", () => {
    const picked = pickTone([green, pink], gold, true);
    const theme = designForName(mixedDesign(picked).key)!;
    expect(tonesIn(theme, false)).toEqual(picked);
    expect(tonesIn(theme, true)).toEqual(picked);
    expect(theme.light.accent).toBe(green.on);
    expect(theme.dark.accent).toBe(green.pill);
  });
});
