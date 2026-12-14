/**
 * Shared links, social previews and out-of-app share destinations.
 *
 * The contract is mirrored by the phone (`app/lib/links.dart`), the server
 * (`apps/common/site.py` and `apps/drops/reposts.py`) and this module:
 *
 *   drop       https://xelvic.com/d/<id>
 *   vibe       https://xelvic.com/v/<id>
 *   preview    <API>/api/v1/public/preview/<drop|vibe>/<id>/?theme=light|dark
 *   fallback   <API>/api/v1/public/preview/fallback/?theme=light|dark
 *
 * A share link is never an internal API path. The server already answers the
 * canonical web address, and this module keeps the one rule that matters: an
 * address that is not the canonical `xelvic.com/(d|v)/<id>` is replaced by it
 * rather than shown to somebody who received the link.
 */

import { API_BASE } from "@/config/env";
import type { Drop } from "@/types/api";

export type ShareKind = "drop" | "vibe";
export type ShareTheme = "light" | "dark";

export const CANONICAL_WEB_ORIGIN = "https://xelvic.com";
export const SHARE_THEMES: { key: ShareTheme; label: string }[] = [
  { key: "light", label: "Light" },
  { key: "dark", label: "Dark" },
];
export const PREVIEW_WIDTH = 1200;
export const PREVIEW_HEIGHT = 630;

/** A Drop is a `drop`; a Vibe lives on its own table and wears `/v/`. */
export function shareKindOf(drop: Pick<Drop, "kind"> | string): ShareKind {
  const kind = typeof drop === "string" ? drop : drop.kind;
  return kind === "vibe" ? "vibe" : "drop";
}

/** The post's one canonical public address. */
export function canonicalShareUrl(kind: ShareKind, id: string): string {
  const segment = kind === "vibe" ? "v" : "d";
  return `${CANONICAL_WEB_ORIGIN}/${segment}/${encodeURIComponent(String(id))}`;
}

/**
 * The canonical address for a post, preferring a valid one the server sent.
 *
 * `served` arrives from `POST /drops/<id>/share/`'s `link`, or from the
 * additive `share_url`/`link` fields on a card. Only the canonical web path is
 * accepted: an API path, a legacy `/drops/<id>` spelling on another host, or a
 * link naming another id falls back to the address this module mints.
 */
export function shareLinkFrom(
  served: string | null | undefined,
  kind: ShareKind,
  id: string,
): string {
  const canonical = canonicalShareUrl(kind, id);
  if (!served) return canonical;
  try {
    const parsed = new URL(served);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return canonical;
    const host = parsed.hostname.toLowerCase().replace(/^www\./, "");
    if (host !== "xelvic.com") return canonical;
    const segment = kind === "vibe" ? "v" : "d";
    const expected = `/${segment}/${encodeURIComponent(String(id))}`;
    const path = parsed.pathname.replace(/\/+$/, "");
    return path === expected ? `${CANONICAL_WEB_ORIGIN}${expected}` : canonical;
  } catch {
    return canonical;
  }
}

/** The canonical address for a card that already carries one, or is minted here. */
export function shareLinkForDrop(
  drop: Pick<Drop, "kind" | "id"> & { share_url?: string | null; link?: string | null },
): string {
  const kind = shareKindOf(drop);
  return shareLinkFrom(drop.share_url ?? drop.link, kind, String(drop.id));
}

/** The tokenless preview endpoint path relative to the API base. */
export function previewApiPath(kind: ShareKind, id: string): string {
  return `/public/preview/${kind}/${encodeURIComponent(String(id))}/`;
}

/** The tokenless fallback preview endpoint path relative to the API base. */
export function previewFallbackApiPath(): string {
  return "/public/preview/fallback/";
}

/** The absolute 1200×630 social preview image for a post and theme. */
export function previewImageUrl(
  kind: ShareKind,
  id: string,
  theme: ShareTheme = "light",
): string {
  return `${API_BASE}${previewApiPath(kind, id)}?theme=${theme}`;
}

/** The absolute fallback preview image for a theme. */
export function fallbackPreviewImageUrl(theme: ShareTheme = "light"): string {
  return `${API_BASE}${previewFallbackApiPath()}?theme=${theme}`;
}

/** The file name a downloaded preview is saved under. */
export function previewFilename(kind: ShareKind, id: string, theme: ShareTheme): string {
  const safe = String(id).replace(/[^a-zA-Z0-9._-]/g, "_");
  return `xelvic-${kind}-${safe}-${theme}.png`;
}

export interface ShareLinkPayload {
  url: string;
  title?: string;
  text?: string;
}

function withLine(payload: ShareLinkPayload): string {
  const line = (payload.text ?? payload.title ?? "").trim();
  return line ? `${line}\n${payload.url}` : payload.url;
}

/** WhatsApp's click-to-chat destination; the whole message is in `text`. */
export function whatsappShareUrl(payload: ShareLinkPayload): string {
  return `https://wa.me/?text=${encodeURIComponent(withLine(payload))}`;
}

/** Telegram's share destination, with the address and optional words separate. */
export function telegramShareUrl(payload: ShareLinkPayload): string {
  const text = (payload.text ?? payload.title ?? "").trim();
  const base = `https://t.me/share/url?url=${encodeURIComponent(payload.url)}`;
  return text ? `${base}&text=${encodeURIComponent(text)}` : base;
}

/** Facebook's sharer destination, taking only the canonical address. */
export function facebookShareUrl(payload: ShareLinkPayload): string {
  return `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(payload.url)}`;
}

export type ShareChannelKey = "whatsapp" | "telegram" | "facebook";

export interface ShareChannel {
  key: ShareChannelKey;
  label: string;
  href: string;
}

/** The out-of-app destinations offered under "Outside app", in one place. */
export function shareChannels(payload: ShareLinkPayload): ShareChannel[] {
  return [
    { key: "whatsapp", label: "WhatsApp", href: whatsappShareUrl(payload) },
    { key: "telegram", label: "Telegram", href: telegramShareUrl(payload) },
    { key: "facebook", label: "Facebook", href: facebookShareUrl(payload) },
  ];
}

/** Whether this browser has a native share sheet to open. */
export function nativeShareSupported(): boolean {
  return typeof navigator !== "undefined" && typeof navigator.share === "function";
}

/** Whether this browser can hand an actual image file to its share sheet. */
export function nativeFileShareSupported(file?: File | Blob): boolean {
  if (typeof navigator === "undefined") return false;
  if (typeof navigator.share !== "function") return false;
  if (typeof navigator.canShare !== "function") return false;
  try {
    const probe =
      file ??
      (typeof File === "function"
        ? new File([new Blob(["x"], { type: "image/png" })], "x.png", { type: "image/png" })
        : new Blob(["x"], { type: "image/png" }));
    return navigator.canShare({ files: [probe as File] });
  } catch {
    return false;
  }
}

/** Bring a blob down as a file in the browser's downloads. */
export function downloadBlob(blob: Blob, filename: string): void {
  if (typeof document === "undefined") return;
  const href = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = href;
  anchor.download = filename;
  anchor.rel = "noopener";
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(href);
}

/**
 * Copy text to the clipboard, answering whether it landed.
 *
 * A browser that refuses the async clipboard (an insecure origin, a permission
 * the person did not grant) gets the old selection copy as a second try; the
 * caller still has the address to show if both refuse.
 */
export async function copyText(text: string): Promise<boolean> {
  try {
    if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fall through to the selection copy.
  }
  if (typeof document === "undefined") return false;
  try {
    const field = document.createElement("textarea");
    field.value = text;
    field.setAttribute("readonly", "");
    field.style.position = "fixed";
    field.style.opacity = "0";
    document.body.append(field);
    field.select();
    const landed = typeof document.execCommand === "function" && document.execCommand("copy");
    field.remove();
    return landed;
  } catch {
    return false;
  }
}
