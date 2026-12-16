import api from "@/config/axios";

export interface LinkPreview {
  url: string;
  title: string;
  description: string;
  image: string;
  site: string;
  logo?: string;
  type?: string;
  author?: string;
}

const KNOWN_SITES: Record<string, string> = {
  "instagram.com": "Instagram",
  "youtube.com": "YouTube",
  "youtu.be": "YouTube",
  "facebook.com": "Facebook",
  "x.com": "X",
  "twitter.com": "X",
  "linkedin.com": "LinkedIn",
};

function siteOf(raw: string): string {
  return (
    raw.replace(/^[a-z]+:\/\//i, "").split(/[/?#]/)[0].replace(/^www\./i, "") ||
    "Link"
  );
}

export function fallbackPreview(raw: string): LinkPreview {
  const url = normalizedLinkUrl(raw) ?? raw;
  const site = siteOf(url);
  const name = KNOWN_SITES[site.toLowerCase()] ?? site;
  const picture = /\.(?:avif|gif|jpe?g|png|webp)$/i.test(siteOfPath(url))
    ? url
    : "";
  return {
    url,
    title: picture ? site : `${name} link`,
    description: picture ? "" : "Open this link to view it.",
    image: picture,
    site,
  };
}

function siteOfPath(raw: string): string {
  try {
    return new URL(raw).pathname;
  } catch {
    return "";
  }
}

const KEPT = 100;

interface CachedPreview {
  preview: LinkPreview | null;
  expiresAt: number;
}

const held = new Map<string, CachedPreview>();
const PREVIEW_TTL_MS = 24 * 60 * 60 * 1000;
const MISS_TTL_MS = 2 * 60 * 1000;

function publicHost(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (host === "localhost" || host.endsWith(".local") || host === "::" || host === "::1") {
    return false;
  }
  if (/^(?:fc|fd|fe80:)/i.test(host)) return false;
  const parts = host.split(".").map(Number);
  if (parts.length !== 4 || parts.some((part) => !Number.isInteger(part))) return true;
  const [a, b] = parts;
  return !(
    a === 0 || a === 10 || a === 127 ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    (a === 198 && (b === 18 || b === 19)) ||
    a >= 224
  );
}

export function normalizedLinkUrl(raw: string): string | null {
  try {
    const url = new URL(raw);
    if (
      !/^https?:$/.test(url.protocol) ||
      !url.hostname ||
      url.username ||
      url.password ||
      !publicHost(url.hostname)
    ) {
      return null;
    }
    url.hash = "";
    return url.href;
  } catch {
    return null;
  }
}

function text(value: unknown): string {
  return value == null ? "" : String(value);
}

function decode(value: string): string {
  if (!value.includes("&")) return value;
  if (typeof document === "undefined") return value;
  const box = document.createElement("textarea");
  box.innerHTML = value;
  return box.value;
}

function clean(value: unknown): string {
  return decode(text(value)).replace(/\s+/g, " ").trim();
}

export function previewOf(raw: unknown): LinkPreview | null {
  if (!raw || typeof raw !== "object") return null;
  const row = raw as Record<string, unknown>;
  const url = normalizedLinkUrl(clean(row.url));
  if (!url) return null;
  const image = normalizedLinkUrl(clean(row.image)) ?? "";
  const logo = normalizedLinkUrl(clean(row.logo)) ?? "";
  const kind = clean(row.type);
  const author = clean(row.author);
  return {
    url,
    title: clean(row.title),
    description: clean(row.description),
    image,
    site: clean(row.site),
    ...(logo ? { logo } : {}),
    ...(kind ? { type: kind } : {}),
    ...(author ? { author } : {}),
  };
}

export function isThinPreview(preview: LinkPreview | null): boolean {
  if (!preview) return true;
  if (preview.description || preview.image) return false;
  if (!preview.title) return true;
  const site = siteOf(preview.url);
  const bare = (value: string) => value.toLowerCase().replace(/[^a-z0-9]/g, "");
  const label = KNOWN_SITES[site.toLowerCase()] ?? site;
  return bare(preview.title) === bare(label);
}

function filled(base: LinkPreview, extra: LinkPreview | null): LinkPreview {
  if (!extra) return base;
  return {
    ...base,
    image: base.image || extra.image,
    logo: base.logo || extra.logo,
    author: base.author || extra.author,
    type: base.type || extra.type,
  };
}

async function nearby(
  url: string,
  signal?: AbortSignal,
): Promise<LinkPreview | null> {
  try {
    const response = await fetch(`/__unfurl?url=${encodeURIComponent(url)}`, {
      signal,
    });
    if (!response.ok) return null;
    const body = (await response.json()) as { link?: unknown };
    const preview = previewOf(body?.link ?? body);
    return isThinPreview(preview) ? null : preview;
  } catch {
    return null;
  }
}

export const linksService = {
  unfurl: async (
    url: string,
    signal?: AbortSignal,
    fresh = false,
  ): Promise<LinkPreview | null> => {
    const normalized = normalizedLinkUrl(url);
    if (!normalized) return null;
    if (!fresh) {
      const cached = held.get(normalized);
      if (cached && cached.expiresAt > Date.now()) return cached.preview;
      if (cached) held.delete(normalized);
    }
    let preview: LinkPreview | null;
    try {
      const response = await api.get<{ link?: unknown }>("/links/unfurl/", {
        params: { url: normalized },
        signal,
      });
      preview = previewOf(response.data?.link ?? response.data);
    } catch {
      preview = null;
    }
    if (
      isThinPreview(preview) ||
      (import.meta.env.DEV && preview !== null && !preview.image && !preview.logo)
    ) {
      const extra = await nearby(normalized, signal);
      preview = preview === null ? extra : filled(preview, extra);
    }
    if (signal?.aborted) return null;
    held.set(normalized, {
      preview,
      expiresAt: Date.now() + (preview ? PREVIEW_TTL_MS : MISS_TTL_MS),
    });
    while (held.size > KEPT) {
      const oldest = held.keys().next().value;
      if (oldest === undefined) break;
      held.delete(oldest);
    }
    return preview;
  },
  forget: (): void => {
    held.clear();
  },
};

export default linksService;
