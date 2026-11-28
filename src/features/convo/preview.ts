import type { LinkPreview } from "@/services/links.service";

export type PreviewKind =
  | "profile"
  | "video"
  | "reel"
  | "post"
  | "article"
  | "image"
  | "website"
  | "generic";

const IMAGE_PATH = /\.(?:avif|gif|jpe?g|png|webp)$/i;

function parsed(raw: string): URL | null {
  try {
    return new URL(raw);
  } catch {
    return null;
  }
}

export function kindOf(
  preview: LinkPreview | null,
  url: string,
): PreviewKind {
  const target = parsed(preview?.url || url);
  const host = (target?.hostname ?? "").toLowerCase().replace(/^www\./, "");
  const path = target?.pathname ?? "";
  const type = (preview?.type ?? "").toLowerCase();

  if (IMAGE_PATH.test(path)) return "image";

  if (host === "instagram.com" || host === "instagr.am") {
    if (/^\/(?:reels?|tv)\//i.test(path)) return "reel";
    if (/^\/(?:p|stories)\//i.test(path)) return "post";
    if (
      /^\/[^/]+\/?$/.test(path) &&
      !/^\/(?:p|reel|reels|stories|explore|accounts|about|developer|legal)\/?$/i.test(
        path,
      )
    ) {
      return "profile";
    }
    return type === "profile" ? "profile" : "post";
  }

  if (host === "youtu.be" || host === "youtube.com" || host === "m.youtube.com") {
    return /^\/(?:watch|shorts|live|embed)\b/i.test(path) || host === "youtu.be"
      ? "video"
      : "website";
  }

  if (host === "vimeo.com" || host.endsWith(".vimeo.com")) {
    return /^\/\d+/.test(path) ? "video" : "website";
  }

  if (host === "x.com" || host === "twitter.com") {
    return /\/status(?:es)?\//i.test(path) ? "post" : "website";
  }

  if (host === "facebook.com" || host.endsWith(".facebook.com")) {
    if (/^\/(?:watch|videos)\b|\/videos\//i.test(path)) return "video";
    if (/^\/(?:posts|photo|permalink|share)\b/i.test(path)) return "post";
    return "website";
  }

  if (type.startsWith("video")) return "video";
  if (type === "profile") return "profile";
  if (
    type === "article" ||
    type === "book" ||
    type === "music.song" ||
    type === "music.album"
  ) {
    return "article";
  }

  if (preview && (preview.image || preview.description)) return "website";
  return "generic";
}

export function instagramProfile(preview: LinkPreview): {
  name: string;
  handle: string;
  stats: string[];
} {
  const title = preview.title ?? "";
  const name = title
    .split(" • ")[0]
    .replace(/\s*\(@[^)]*\)\s*$/, "")
    .trim();
  const found = /\(@([^)]+)\)/.exec(title);
  let handle = found?.[1] ?? "";
  if (!handle) {
    const path = parsed(preview.url)?.pathname ?? "";
    handle = path.split("/").filter(Boolean)[0] ?? "";
  }
  const stats = (preview.description ?? "")
    .split(" - ")[0]
    .split(/,\s+|\s*·\s*|\s*\|\s*/)
    .map((part) => part.trim().toLowerCase())
    .filter((part) => /^[\d.,]+\s*(?:followers?|following|posts?)$/i.test(part));
  return { name, handle, stats };
}