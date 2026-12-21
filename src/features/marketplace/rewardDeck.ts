import type { Catalogue, GiftReveal, GiftRow } from "./types";
import { designForKey } from "./model";

// The scratch endpoint resolves the item. Before then the card only has a key
// and name, so the scratch surface can use art already in the catalogue.
export function rewardDetails(gift: GiftRow, catalogue?: Catalogue, reveal?: GiftReveal) {
  const item = reveal?.item ?? {};
  const key = gift.key || String(item.key ?? "");
  const figure = gift.kind === "character";
  const row = figure ? catalogue?.characters.find(character => character.key === key) : null;
  const theme = figure ? null : designForKey(catalogue?.themes ?? [], key);
  const cover = figure ? null : catalogue?.themes.find(entry => entry.key === key);
  const images = figure
    ? [item.wait, item.typing, item.bio, row?.wait, row?.typing, row?.bio]
    : [item.cover, cover?.cover, theme?.cover, item.cover_light, item.face, cover?.face];
  const pictures = [...new Set(images.filter((url): url is string => typeof url === "string" && !!url.trim()))];
  const name = String(item.name || gift.name || theme?.name || row?.name || key).trim();
  return { key, figure, pictures, name };
}

// The query may finish refreshing before the reveal is shown. Keep the same
// neighbour whether the server has already removed the opened gift or not.
export function afterGift(rows: GiftRow[], id: string) {
  const index = rows.findIndex(row => row.id === id);
  return rows.length > 1 && index !== -1 ? rows[(index + 1) % rows.length].id : undefined;
}
