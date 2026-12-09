import { describe, expect, it } from "vitest";
import {
  clipLength,
  clipMeta,
  clipQualities,
  clipRatio,
  clipStill,
  clockText,
  cursorFrom,
  directClipUrl,
  isWatchable,
  qualityLabel,
  qualityMatches,
  refreshDelay,
  tierForChoice,
  tokenExpiresAt,
  tokenMintedAt,
} from "./model";
import type { Asset, Drop } from "@/types/api";

function clip(overrides: Partial<Drop> = {}): Drop {
  return {
    id: "1",
    kind: "video",
    body: "A clip",
    created_at: "2026-12-01T10:00:00Z",
    likes: 0,
    comments: 0,
    shares: 0,
    saves: 0,
    liked: false,
    saved: false,
    mine: false,
    author: { id: "u1", name: "Asha", username: "asha", avatar: "" },
    asset: {
      id: "a1",
      kind: "video",
      content_url: "/api/v1/drops/drops/a1/content/",
      thumbnail_url: "/api/v1/drops/drops/a1/thumbnail/",
      duration_ms: 96_000,
      width: 1920,
      height: 1080,
    },
    ...overrides,
  } as Drop;
}

describe("clipStill", () => {
  it("wears the upload's own poster when it has one", () => {
    expect(clipStill(clip())).toBe("/api/v1/drops/drops/a1/thumbnail/");
  });

  it("never hands a clip's own file to a picture", () => {
    const bare = clip({
      asset: {
        id: "a1",
        kind: "video",
        content_url: "/api/v1/drops/drops/a1/content/",
        thumbnail_url: null,
      } as Asset,
    });
    expect(clipStill(bare)).toBeNull();
  });

  it("still shows a picture that was uploaded as one", () => {
    const photo = clip({
      kind: "image",
      asset: {
        id: "a1",
        kind: "image",
        content_url: "/api/v1/drops/drops/a1/content/",
        thumbnail_url: null,
      } as Asset,
    });
    expect(clipStill(photo)).toBe("/api/v1/drops/drops/a1/content/");
  });

  it("prefers the poster the uploader chose", () => {
    const chosen = clip({
      cover: {
        id: "c1",
        kind: "image",
        content_url: null,
        thumbnail_url: "/api/v1/drops/drops/c1/thumbnail/",
      } as Asset,
    });
    expect(clipStill(chosen)).toBe("/api/v1/drops/drops/c1/thumbnail/");
  });
});

describe("clipLength", () => {
  it("writes m:ss below an hour and h:mm:ss above it", () => {
    expect(clipLength(96_000)).toBe("1:36");
    expect(clipLength(3_600_000)).toBe("1:00:00");
    expect(clipLength(3_725_000)).toBe("1:02:05");
  });

  it("writes nothing for a clip nobody measured", () => {
    expect(clipLength(0)).toBe("");
    expect(clipLength(null)).toBe("");
    expect(clipLength(undefined)).toBe("");
  });
});

describe("clockText", () => {
  it("reads a position the way a player does", () => {
    expect(clockText(0)).toBe("0:00");
    expect(clockText(9)).toBe("0:09");
    expect(clockText(65)).toBe("1:05");
    expect(clockText(3725)).toBe("1:02:05");
  });
});

describe("clipRatio", () => {
  it("takes the upload's own shape", () => {
    expect(clipRatio(clip())).toBeCloseTo(1920 / 1080);
  });

  it("reads the server's height-over-width when nothing was measured", () => {
    const row = clip({
      asset: {
        id: "a1",
        kind: "video",
        content_url: "/x",
        width: null,
        height: null,
      },
      ratio: 9 / 16,
    });
    expect(clipRatio(row)).toBeCloseTo(16 / 9);
  });

  it("falls back to sixteen by nine", () => {
    const row = clip({
      asset: { id: "a1", kind: "video", content_url: "/x", width: null, height: null },
    });
    expect(clipRatio(row)).toBeCloseTo(16 / 9);
  });
});

describe("isWatchable", () => {
  it("keeps landscape and unmeasured clips, drops portrait ones", () => {
    expect(isWatchable(clip())).toBe(true);
    expect(
      isWatchable(
        clip({
          asset: { id: "a1", kind: "video", content_url: "/x", width: 720, height: 1280 },
        }),
      ),
    ).toBe(false);
    expect(
      isWatchable(
        clip({
          asset: { id: "a1", kind: "video", content_url: "/x", width: null, height: null },
        }),
      ),
    ).toBe(true);
    expect(isWatchable(clip({ asset: null }))).toBe(false);
  });
});

describe("cursorFrom", () => {
  it("reads the cursor out of the server's next link", () => {
    expect(cursorFrom("https://api.xelvic.com/api/v1/drops/?cursor=abc&kind=video")).toBe("abc");
    expect(cursorFrom("/api/v1/drops/?cursor=abc")).toBe("abc");
    expect(cursorFrom(null)).toBe(null);
    expect(cursorFrom("/api/v1/drops/")).toBe(null);
  });

  it("refuses an empty cursor so the walk cannot start over", () => {
    expect(cursorFrom("https://api.xelvic.com/api/v1/drops/?cursor=&kind=video")).toBe(
      null,
    );
  });
});

describe("directClipUrl", () => {
  it("passes a signed address straight to the player", () => {
    expect(directClipUrl("/api/v1/drops/drops/a1/content/?s=token")).toContain("?s=token");
  });

  it("is null when the address needs this account's credentials", () => {
    expect(directClipUrl("/api/v1/drops/drops/a1/content/")).toBe(null);
    expect(directClipUrl(null)).toBe(null);
    expect(directClipUrl("https://cdn.example.com/clip.mp4")).toBe(null);
  });
});

describe("clipQualities", () => {
  it("offers one progressive source when the server cut no renditions", () => {
    const tiers = clipQualities(clip(), 800);
    expect(tiers).toHaveLength(1);
    expect(tiers[0].kind).toBe("auto");
  });

  it("orders Auto, the renditions by height, then the original", () => {
    const tiers = clipQualities(
      clip({
        renditions: [
          { height: 720, url: "/720", label: "720p", bytes: 2_000 },
          { height: 360, url: "/360", label: "360p", bytes: 1_000 },
        ],
      }),
      800,
    );
    expect(tiers.map((tier) => tier.kind)).toEqual([
      "auto",
      "rendition",
      "rendition",
      "original",
    ]);
    expect(tiers.map((tier) => tier.height)).toEqual([undefined, 360, 720, undefined]);
    expect(tiers[0].url).toBe("/720");
    expect(qualityLabel(tiers[1])).toBe("360p");
    expect(qualityLabel(tiers[3])).toBe("HD (original)");
  });

  it("makes Auto the original when every rendition is taller than the screen", () => {
    const tiers = clipQualities(
      clip({ renditions: [{ height: 1080, url: "/1080", label: "1080p", bytes: 9 }] }),
      700,
    );
    expect(tiers[0].url).toBe("/api/v1/drops/drops/a1/content/");
  });

  it("drops a row that cannot be played", () => {
    const tiers = clipQualities(
      clip({
        renditions: [
          { height: 360, url: "", label: "360p", bytes: 1 },
          { height: 0, url: "/bad", label: "bad", bytes: 1 },
        ],
      }),
      800,
    );
    expect(tiers).toHaveLength(1);
  });
});

describe("quality choices", () => {
  const tiers = clipQualities(
    clip({ renditions: [{ height: 480, url: "/480", label: "480p", bytes: 4 }] }),
    800,
  );

  it("recognises the row a choice names", () => {
    expect(qualityMatches({ kind: "auto" }, tiers[0])).toBe(true);
    expect(qualityMatches({ kind: "rendition", height: 480 }, tiers[1])).toBe(true);
    expect(qualityMatches({ kind: "rendition", height: 720 }, tiers[1])).toBe(false);
    expect(qualityMatches({ kind: "original" }, tiers[1])).toBe(false);
  });

  it("finds a tier for a choice and falls back to the first", () => {
    expect(tierForChoice(tiers, { kind: "rendition", height: 480 })?.url).toBe("/480");
    expect(tierForChoice(tiers, { kind: "rendition", height: 1080 })?.kind).toBe("auto");
  });
});

describe("clipMeta", () => {
  it("joins who, how many looked and how long ago", () => {
    const meta = clipMeta(clip({ views: 1200 }));
    expect(meta).toContain("Asha");
    expect(meta).toContain("1.2k views");
  });

  it("leaves the count out when the server sent none", () => {
    expect(clipMeta(clip())).not.toContain("views");
  });
});

describe("media token age", () => {
  it("reads the signing window out of a signed address", () => {
    expect(
      tokenMintedAt("https://api.xelvic.com/api/v1/drops/drops/1/content/?s=%7B%7D%3A1xZ5Tk%3Asig"),
    ).toBe(1_796_299_200);
    expect(
      tokenExpiresAt("https://api.xelvic.com/api/v1/drops/drops/1/content/?s=%7B%7D%3A1xZ5Tk%3Asig"),
    ).toBe(1_796_299_800);
  });

  it("has no age for an address that carries no token", () => {
    expect(tokenMintedAt("/api/v1/drops/drops/1/content/")).toBe(null);
    expect(tokenExpiresAt(null)).toBe(null);
  });

  it("refuses a stamp that is not base62", () => {
    expect(tokenMintedAt("/api/v1/drops/drops/1/content/?s=a%3Ano-stamp%3Ab")).toBe(null);
    expect(tokenMintedAt("/api/v1/drops/drops/1/content/?s=%7B%7D")).toBe(null);
  });
});

describe("refreshDelay", () => {
  const at = (minted: number) =>
    `https://api.xelvic.com/api/v1/drops/drops/1/content/?s=%7B%7D%3A${(() => {
      let value = minted;
      let out = "";
      const alphabet = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";
      while (value > 0) {
        out = alphabet[value % 62] + out;
        value = Math.floor(value / 62);
      }
      return out;
    })()}%3Asig`;

  it("waits until the address is nearly out of life", () => {
    expect(refreshDelay(at(1_796_299_200), 1_796_299_200)).toBe(510);
    expect(refreshDelay(at(1_796_299_200), 1_796_299_400)).toBe(310);
  });

  it("asks at once when the address is already spent", () => {
    expect(refreshDelay(at(1_796_299_200), 1_796_299_700)).toBe(10);
  });

  it("has no clock for an address that carries no token", () => {
    expect(refreshDelay("/api/v1/drops/drops/1/content/")).toBe(null);
  });
});
