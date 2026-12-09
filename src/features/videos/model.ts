import { API_ORIGIN, API_BASE } from "@/config/env";
import { isBackendMediaPath, mediaUrl } from "@/config/urls";
import { ago, count } from "@/utils/format";
import type { Asset, Drop, Rendition } from "@/types/api";

export const VIDEOS_PAGE = 12;
export const VIBES_RAIL = 6;
export const VIBES_GAPS = [2, 10, 15, 8];
export const VIBES_ASKED = VIBES_RAIL * 4;
export const CHIPS_SHOWN = 5;
export const CATEGORY_SEARCH_AT = 8;

export interface QualityTier {
  kind: "auto" | "rendition" | "original";
  url: string;
  height?: number;
  label?: string;
  bytes?: number;
}

export interface QualityChoice {
  kind: "auto" | "rendition" | "original";
  height?: number;
}

export const AUTO_QUALITY: QualityChoice = { kind: "auto" };

export function qualityMatches(choice: QualityChoice, tier: QualityTier) {
  if (choice.kind !== tier.kind) return false;
  if (choice.kind !== "rendition") return true;
  return choice.height === tier.height;
}

export function qualityLabel(tier: QualityTier) {
  if (tier.kind === "auto") return "Auto";
  if (tier.kind === "original") return "HD (original)";
  return tier.label || `${tier.height ?? 0}p`;
}

export function qualityKey(tier: QualityTier) {
  if (tier.kind === "auto") return "auto";
  if (tier.kind === "original") return "original";
  return `${tier.height ?? 0}p`;
}

export function clipTitle(drop: Drop) {
  const title = (drop.title ?? "").trim();
  if (title) return title;
  const body = (drop.body ?? "").trim();
  return body || "A clip";
}

export function clipLength(ms: number | null | undefined) {
  if (typeof ms !== "number" || ms <= 0) return "";
  const total = Math.floor(ms / 1000);
  const hours = Math.floor(total / 3600);
  const seconds = String(total % 60).padStart(2, "0");
  if (hours > 0) {
    return `${hours}:${String(Math.floor(total / 60) % 60).padStart(2, "0")}:${seconds}`;
  }
  return `${Math.floor(total / 60)}:${seconds}`;
}

export function clockText(seconds: number) {
  const total = Math.max(0, Math.floor(seconds));
  const hours = Math.floor(total / 3600);
  const secs = String(total % 60).padStart(2, "0");
  if (hours > 0) {
    return `${hours}:${String(Math.floor(total / 60) % 60).padStart(2, "0")}:${secs}`;
  }
  return `${Math.floor(total / 60)}:${secs}`;
}

function assetStill(asset: Asset | null | undefined) {
  if (!asset) return null;
  const poster = (asset.thumbnail_url ?? "").trim();
  if (poster) return poster;
  const picture = asset.kind === "image" || (asset.mime ?? "").startsWith("image/");
  return picture ? asset.content_url : null;
}

export function clipStill(drop: Drop) {
  return assetStill(drop.cover) ?? assetStill(drop.asset);
}

export function clipAuthor(drop: Drop) {
  return drop.author.name || drop.author.username;
}

export function clipMeta(drop: Drop) {
  const views =
    typeof drop.views === "number" ? `${count(drop.views)} views` : "";
  return [clipAuthor(drop), views, ago(drop.created_at)]
    .filter(Boolean)
    .join(" · ");
}

export function clipViews(drop: Drop) {
  const views =
    typeof drop.views === "number"
      ? `${count(drop.views)} ${drop.views === 1 ? "view" : "views"}`
      : "";
  return [views, ago(drop.created_at)].filter(Boolean).join(" · ");
}

export function clipRatio(drop: Drop) {
  const width = drop.asset?.width;
  const height = drop.asset?.height;
  if (typeof width === "number" && typeof height === "number" && height > 0) {
    const wide = width / height;
    if (Number.isFinite(wide) && wide > 0) return wide;
  }
  const tall = drop.ratio;
  if (typeof tall === "number" && Number.isFinite(tall) && tall > 0) {
    const wide = 1 / tall;
    if (Number.isFinite(wide) && wide > 0) return wide;
  }
  return 16 / 9;
}

export function isWatchable(drop: Drop) {
  if (!drop.asset) return false;
  const width = drop.asset.width;
  const height = drop.asset.height;
  if (typeof width !== "number" || typeof height !== "number") return true;
  return width >= height;
}

export function isClip(drop: Drop) {
  return drop.kind === "video" || drop.kind === "vibe";
}

export function cursorFrom(next: string | null | undefined) {
  if (!next) return null;
  try {
    const parsed = new URL(next, `${API_BASE}/`);
    return parsed.searchParams.get("cursor") || null;
  } catch {
    return null;
  }
}

export function directClipUrl(url: string | null | undefined) {
  if (!url) return null;
  let parsed: URL;
  try {
    parsed = new URL(url, API_ORIGIN);
  } catch {
    return null;
  }
  if (!isBackendMediaPath(parsed.pathname)) return null;
  return parsed.searchParams.get("s") ? mediaUrl(url) : null;
}

const BASE62 = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";

export const MEDIA_TOKEN_TTL = 600;

export function tokenMintedAt(url: string | null | undefined) {
  if (!url) return null;
  let token: string | null;
  try {
    token = new URL(url, API_ORIGIN).searchParams.get("s");
  } catch {
    return null;
  }
  if (!token) return null;
  const parts = token.split(":");
  if (parts.length < 3) return null;
  const stamp = parts[parts.length - 2] ?? "";
  if (!stamp) return null;
  let seconds = 0;
  for (const character of stamp) {
    const digit = BASE62.indexOf(character);
    if (digit < 0) return null;
    seconds = seconds * 62 + digit;
    if (seconds > 4_000_000_000) return null;
  }
  return seconds > 1_000_000_000 ? seconds : null;
}

export function tokenExpiresAt(url: string | null | undefined) {
  const minted = tokenMintedAt(url);
  return minted === null ? null : minted + MEDIA_TOKEN_TTL;
}

export function refreshDelay(url: string | null | undefined, now = Date.now() / 1000) {
  const expires = tokenExpiresAt(url);
  if (expires === null) return null;
  return Math.min(10 * 60, Math.max(5, expires - now - 90));
}

export function clipQualities(drop: Drop, screenHeight: number): QualityTier[] {
  const source = drop.asset?.content_url ?? "";
  if (!source) return [];
  const renditions = (drop.renditions ?? [])
    .filter(
      (row) =>
        row &&
        typeof row.url === "string" &&
        row.url.length > 0 &&
        typeof row.height === "number" &&
        row.height > 0,
    )
    .sort((a, b) => (a.height ?? 0) - (b.height ?? 0));
  if (!renditions.length) return [{ kind: "auto", url: source }];
  let automatic: Rendition | null = null;
  for (let index = renditions.length - 1; index >= 0; index -= 1) {
    const row = renditions[index];
    if ((row.height ?? 0) <= screenHeight) {
      automatic = row;
      break;
    }
  }
  return [
    { kind: "auto", url: automatic?.url ?? source, bytes: automatic?.bytes ?? 0 },
    ...renditions.map((row) => ({ ...row, kind: "rendition" as const })),
    { kind: "original", url: source },
  ];
}

export function tierForChoice(tiers: QualityTier[], choice: QualityChoice) {
  return tiers.find((tier) => qualityMatches(choice, tier)) ?? tiers[0] ?? null;
}

export function rateLabel(rate: number) {
  if (rate === 1) return "Normal";
  return rate === Math.round(rate) ? `${rate}×` : `${rate}×`;
}