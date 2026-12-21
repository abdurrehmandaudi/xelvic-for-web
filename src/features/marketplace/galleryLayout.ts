import type { ThemeDesign } from "@/theme/catalog";

// Group the illustrated covers around Teddy. Browse all keeps the catalogue order.
const featured = ["alone", "animeblue", "teddy", "catgirl"];

export function galleryThemes(shelf: ThemeDesign[]) {
  const pictures = featured.flatMap((key) => shelf.filter((theme) => theme.key === key));
  return [...pictures, ...shelf.filter((theme) => !featured.includes(theme.key))];
}

export function focusedTheme(themes: ThemeDesign[], focusKey: string | null, worn: string) {
  return themes.find(theme => theme.key === focusKey)
    ?? themes.find(theme => theme.key === worn && theme.key !== "pink")
    ?? themes.find(theme => theme.key === "teddy")
    ?? themes[0];
}

export function spotlightUrl(tab: "themes" | "logos", item: string) {
  const query = new URLSearchParams({ section: "marketplace", tab, item });
  return `/app/settings?${query}`;
}

/** Nearest position in a circular shelf. Each poster appears at most once. */
export function posterOffset(index: number, center: number, length: number) {
  const forward = (index - center + length) % length;
  return forward > length / 2 ? forward - length : forward;
}

export function dotWindow(center: number, length: number) {
  const size = Math.min(length, 11);
  const start = Math.max(0, Math.min(center - Math.floor(size / 2), length - size));
  return Array.from({ length: size }, (_, index) => start + index);
}
