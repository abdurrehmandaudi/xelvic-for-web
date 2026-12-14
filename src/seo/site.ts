import { mediaUrl } from "@/config/urls";
import { asset, mountedPath } from "@/utils/asset";

/**
 * The one place the public site says who it is.
 *
 * A crawler and a share sheet read different things — Google can run the page's
 * JavaScript, a WhatsApp or Facebook preview cannot — so every value here is
 * also read by the server-side meta injector described in
 * `docs/PUBLIC_CONTENT_AND_SEO.md`. Keep the names and the description stable
 * enough to be written into static HTML as well as into this app.
 */

export const SITE_NAME = "Xelvic";

/**
 * Where public links point.
 *
 * The canonical public origin is `https://xelvic.com`, matching what the
 * server-rendered share pages and the API's `web_link` table emit. A preview
 * build may point elsewhere with `VITE_WEB_URL`; a browser's own origin is not
 * used, because a shared link read on localhost or a preview host must still
 * carry the canonical address a crawler or recipient can open. The client is
 * served at the site root, so [canonicalUrl] only joins the origin to the
 * router's path.
 */
export const SITE_ORIGIN = "https://xelvic.com";

export const DEFAULT_TITLE = "Xelvic — share what you are looking at";
export const DEFAULT_DESCRIPTION =
  "Xelvic is where drops, moments, conversations, audio and live rooms meet. Share a post, a clip or a thought, and keep the room you keep.";
export const DEFAULT_IMAGE = `${SITE_ORIGIN}${asset("/xelvic.png")}`;
export const DEFAULT_LOCALE = "en_GB";
export const DEFAULT_THEME_COLOR = "#F7F7FB";

/** Public routes. One spelling each, so a shared link has one canonical form. */
export const PUBLIC_ROUTES = {
  profile: (username: string) => `/u/${encodeURIComponent(username)}`,
  drop: (id: string) => `/d/${encodeURIComponent(id)}`,
  vibe: (id: string) => `/v/${encodeURIComponent(id)}`,
} as const;

/**
 * An absolute, query-free canonical address for a public route.
 *
 * [path] is the router's own path (`/u/shariq`). The client is served at the
 * site root, so the public address of that route is
 * `https://xelvic.com/u/shariq`.
 */
export function canonicalUrl(path: string): string {
  const clean = (path.split(/[?#]/)[0] || "/").replace(/\/+$/, "") || "/";
  return `${SITE_ORIGIN}${mountedPath(clean)}`;
}

/**
 * A media address a crawler can fetch.
 *
 * Public content must hand back URLs that work without the account's token —
 * see the backend contract in `docs/PUBLIC_CONTENT_AND_SEO.md`. This resolves
 * relative API paths against the API origin; it does not add credentials.
 */
export function absoluteImage(url: string | null | undefined): string | null {
  if (!url) return null;
  if (/^(https?:|data:)/i.test(url)) return url;
  return mediaUrl(url);
}

/**
 * Cut a string to [max] user-perceived characters.
 *
 * Unicode text — emoji, Devanagari matras, Urdu joining marks — must not be
 * sliced through the middle of a code point or a cluster; a broken half-surrogate
 * or detached matra in a title is visible garbage. Segment by grapheme where the
 * platform offers `Intl.Segmenter`, and by code point otherwise.
 */
function graphemes(text: string): string[] {
  try {
    if (typeof Intl !== "undefined" && "Segmenter" in Intl) {
      const segmenter = new Intl.Segmenter(undefined, { granularity: "grapheme" });
      return Array.from(segmenter.segment(text), (part) => part.segment);
    }
  } catch {
    // Fall through to code points.
  }
  return Array.from(text);
}

export function truncate(text: string, max: number): string {
  const clean = text.replace(/\s+/g, " ").trim();
  const parts = graphemes(clean);
  if (parts.length <= max) return clean;
  const cut = parts.slice(0, max).join("");
  const space = cut.lastIndexOf(" ");
  return `${(space > cut.length * 0.6 ? cut.slice(0, space) : cut).trimEnd()}…`;
}

/** A post's headline: its first line, or a sentence about its author. */
export function postHeadline(body: string, fallback: string): string {
  const firstLine = body.split(/\r?\n/).map((line) => line.trim()).find(Boolean) ?? "";
  return firstLine ? truncate(firstLine, 110) : fallback;
}
