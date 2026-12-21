import { describe, expect, it } from "vitest";
import { designedThemes } from "@/theme/catalog";
import { dotWindow, focusedTheme, galleryThemes, posterOffset, spotlightUrl } from "./galleryLayout";

describe("Convo marketplace links", () => {
  it.each(["themes", "logos"] as const)("preserves the exact %s item when opening Settings", tab => {
    const key = "studio / A&B + #1";
    const url = new URL(spotlightUrl(tab, key), "https://xelvic.com");
    expect(url.pathname).toBe("/app/settings");
    expect(Object.fromEntries(url.searchParams)).toEqual({ section: "marketplace", tab, item: key });
  });

  it("focuses the linked theme, keeping the usual fallback for unavailable items", () => {
    const themes = designedThemes.filter(theme => ["alone", "teddy", "pink"].includes(theme.key));
    expect(focusedTheme(themes, "pink", "alone").key).toBe("pink");
    expect(focusedTheme(themes, "removed", "alone").key).toBe("alone");
    expect(focusedTheme(themes, null, "pink").key).toBe("teddy");
    expect(focusedTheme([], "pink", "pink")).toBeUndefined();
  });
});

describe("theme gallery", () => {
  it("groups available illustrations without changing Browse all or adding absent themes", () => {
    const shelf = ["pink", "catgirl", "teddy", "alone"].map(key => designedThemes.find(t => t.key === key)!);
    expect(galleryThemes(shelf).map(t => t.key)).toEqual(["alone", "teddy", "catgirl", "pink"]);
    expect(shelf.map(t => t.key)).toEqual(["pink", "catgirl", "teddy", "alone"]);
    expect(galleryThemes([])).toEqual([]);
  });

  it("wraps both edges and keeps a unique center on short shelves", () => {
    expect(posterOffset(5, 0, 6)).toBe(-1);
    expect(posterOffset(0, 5, 6)).toBe(1);
    for (const length of [1, 2, 3, 4, 5, 6, 33]) {
      for (let center = 0; center < length; center++) {
        const positions = Array.from({ length }, (_, i) => posterOffset(i, center, length));
        expect(positions[center]).toBe(0);
        expect(new Set(positions).size).toBe(length);
        expect(positions.every(pos => Math.abs(pos) <= length / 2)).toBe(true);
      }
    }
  });

  it("keeps the focused theme in the dot strip without overflowing a narrow screen", () => {
    expect(dotWindow(0, 0)).toEqual([]);
    expect(dotWindow(1, 4)).toEqual([0, 1, 2, 3]);
    for (let center = 0; center < 33; center++) {
      const dots = dotWindow(center, 33);
      expect(dots).toContain(center);
      expect(dots).toHaveLength(11);
      expect(dots[0]).toBeGreaterThanOrEqual(0);
      expect(dots.at(-1)).toBeLessThan(33);
    }
  });
});
