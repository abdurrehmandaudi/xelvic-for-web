import { describe, expect, it } from "vitest";
import { API_BASE } from "@/config/env";
import type { Drop } from "@/types/api";
import {
  canonicalShareUrl,
  facebookShareUrl,
  fallbackPreviewImageUrl,
  previewFilename,
  previewImageUrl,
  shareChannels,
  shareKindOf,
  shareLinkForDrop,
  shareLinkFrom,
  SHARE_THEMES,
  telegramShareUrl,
  whatsappShareUrl,
} from "./share";

function card(overrides: Partial<Drop> = {}): Drop {
  return {
    id: "8b2f0c1e-1a2b-4c3d-9e8f-0123456789ab",
    kind: "image",
    author: { id: "u1", username: "shariq", name: "Shariq", avatar: null, initials: "S" },
    body: "hello",
    asset: null,
    created_at: "2026-12-14T00:00:00Z",
    likes: 0,
    comments: 0,
    shares: 0,
    saves: 0,
    liked: false,
    saved: false,
    mine: false,
    ...overrides,
  } as Drop;
}

describe("canonical share links", () => {
  it("mints the one canonical public address per kind", () => {
    expect(canonicalShareUrl("drop", "abc")).toBe("https://xelvic.com/d/abc");
    expect(canonicalShareUrl("vibe", "abc")).toBe("https://xelvic.com/v/abc");
  });

  it("encodes ids and treats a Vibe kind as /v/", () => {
    expect(canonicalShareUrl("drop", "a b/c")).toBe("https://xelvic.com/d/a%20b%2Fc");
    expect(shareKindOf(card({ kind: "vibe" }))).toBe("vibe");
    expect(shareKindOf(card({ kind: "video" }))).toBe("drop");
    expect(shareKindOf("vibe")).toBe("vibe");
  });

  it("keeps a valid canonical server link and rewrites anything else", () => {
    const id = "8b2f0c1e-1a2b-4c3d-9e8f-0123456789ab";
    const canonical = `https://xelvic.com/d/${id}`;
    expect(shareLinkFrom(canonical, "drop", id)).toBe(canonical);
    // A different absolute host, an internal API path, a relative path, a
    // legacy spelling or another id must never leave the sheet as the link.
    expect(shareLinkFrom(`https://api.xelvic.com/api/v1/drops/${id}/`, "drop", id)).toBe(canonical);
    expect(shareLinkFrom(`/api/v1/drops/${id}/share/`, "drop", id)).toBe(canonical);
    expect(shareLinkFrom(`https://xelvic.com/api/v1/drops/${id}/`, "drop", id)).toBe(canonical);
    expect(shareLinkFrom(`https://xelvic.com/drops/${id}`, "drop", id)).toBe(canonical);
    expect(shareLinkFrom(`https://xelvic.com/d/someone-else`, "drop", id)).toBe(canonical);
    expect(shareLinkFrom("https://evil.example/d/" + id, "drop", id)).toBe(canonical);
    expect(shareLinkFrom(`http://www.xelvic.com/d/${id}`, "drop", id)).toBe(canonical);
    expect(shareLinkFrom(`https://xelvic.com/v/${id}`, "drop", id)).toBe(canonical);
    expect(shareLinkFrom(null, "drop", id)).toBe(canonical);
  });

  it("uses a card's additive share_url only when it is the canonical address", () => {
    const id = "id-1";
    expect(
      shareLinkForDrop({ id, kind: "drop", share_url: `https://xelvic.com/d/${id}` }),
    ).toBe(`https://xelvic.com/d/${id}`);
    expect(
      shareLinkForDrop({ id, kind: "vibe", link: "https://api.xelvic.com/api/v1/x" }),
    ).toBe(`https://xelvic.com/v/${id}`);
    expect(shareLinkForDrop({ id, kind: "drop" })).toBe(`https://xelvic.com/d/${id}`);
  });
});

describe("social preview images", () => {
  const id = "8b2f0c1e-1a2b-4c3d-9e8f-0123456789ab";

  it("asks the tokenless public preview route in the chosen theme", () => {
    expect(previewImageUrl("drop", id, "light")).toBe(
      `${API_BASE}/public/preview/drop/${id}/?theme=light`,
    );
    expect(previewImageUrl("vibe", id, "dark")).toBe(
      `${API_BASE}/public/preview/vibe/${id}/?theme=dark`,
    );
    expect(previewImageUrl("drop", id)).toBe(
      `${API_BASE}/public/preview/drop/${id}/?theme=light`,
    );
    expect(fallbackPreviewImageUrl("dark")).toBe(
      `${API_BASE}/public/preview/fallback/?theme=dark`,
    );
  });

  it("offers both themes and a safe PNG filename", () => {
    expect(SHARE_THEMES.map((theme) => theme.key)).toEqual(["light", "dark"]);
    expect(previewFilename("drop", id, "light")).toBe(`xelvic-drop-${id}-light.png`);
    expect(previewFilename("vibe", "a/b c", "dark")).toBe("xelvic-vibe-a_b_c-dark.png");
  });
});

describe("encoded share destinations", () => {
  const url = "https://xelvic.com/d/abc";
  const unicode = "नमस्ते 🌍 السلام";

  it("puts the canonical URL and optional words into WhatsApp's text parameter", () => {
    expect(whatsappShareUrl({ url })).toBe(
      `https://wa.me/?text=${encodeURIComponent(url)}`,
    );
    expect(whatsappShareUrl({ url, text: `${unicode} & more` })).toBe(
      `https://wa.me/?text=${encodeURIComponent(`${unicode} & more\n${url}`)}`,
    );
  });

  it("splits the URL and text for Telegram", () => {
    expect(telegramShareUrl({ url })).toBe(
      `https://t.me/share/url?url=${encodeURIComponent(url)}`,
    );
    const encoded = telegramShareUrl({ url, text: `${unicode}?a=b&c` });
    expect(encoded).toBe(
      `https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(
        `${unicode}?a=b&c`,
      )}`,
    );
    expect(encoded).not.toContain(" ");
  });

  it("sends only the canonical URL to Facebook's sharer", () => {
    expect(facebookShareUrl({ url, title: "ignored" })).toBe(
      `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}`,
    );
  });

  it("lists the three out-of-app destinations in one option table", () => {
    const channels = shareChannels({ url, title: "A post on Xelvic" });
    expect(channels.map((row) => row.key)).toEqual(["whatsapp", "telegram", "facebook"]);
    expect(channels.map((row) => row.label)).toEqual(["WhatsApp", "Telegram", "Facebook"]);
    expect(channels[0].href).toBe(
      whatsappShareUrl({ url, title: "A post on Xelvic" }),
    );
    expect(channels[2].href).toBe(facebookShareUrl({ url }));
  });
});
