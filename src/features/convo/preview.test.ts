import { describe, expect, it } from "vitest";
import { instagramProfile, kindOf } from "./preview";
import type { LinkPreview } from "@/services/links.service";

function card(url: string, extra: Partial<LinkPreview> = {}): LinkPreview {
  return { url, title: "", description: "", image: "", site: "", ...extra };
}

describe("kindOf", () => {
  it("separates an Instagram profile from its posts and reels", () => {
    expect(kindOf(null, "https://www.instagram.com/incognito.dll/")).toBe(
      "profile",
    );
    expect(kindOf(null, "https://www.instagram.com/p/DAxQKZPTXaF/")).toBe(
      "post",
    );
    expect(kindOf(null, "https://www.instagram.com/reel/C2VwYq7Lx8m/")).toBe(
      "reel",
    );
  });

  it("draws a video card for a YouTube watch page and its short link", () => {
    expect(kindOf(null, "https://www.youtube.com/watch?v=dQw4w9WgXcQ")).toBe(
      "video",
    );
    expect(kindOf(null, "https://youtu.be/dQw4w9WgXcQ")).toBe("video");
    expect(kindOf(null, "https://www.youtube.com/@RickAstleyYT")).toBe(
      "website",
    );
  });

  it("uses the page's own type when the address says nothing", () => {
    expect(
      kindOf(
        card("https://example.com/read", { type: "article", image: "a.png" }),
        "https://example.com/read",
      ),
    ).toBe("article");
    expect(
      kindOf(
        card("https://example.com/clip", { type: "video.other" }),
        "https://example.com/clip",
      ),
    ).toBe("video");
  });

  it("treats a direct image address as an image", () => {
    expect(kindOf(null, "https://images.example.com/a/b.webp")).toBe("image");
  });

  it("falls back to the generic card when nothing is known", () => {
    expect(kindOf(null, "https://example.com/")).toBe("generic");
    expect(
      kindOf(
        card("https://example.com/", { description: "Something" }),
        "https://example.com/",
      ),
    ).toBe("website");
  });
});

describe("instagramProfile", () => {
  it("reads the name, handle and stats out of the page's own title", () => {
    const page = card("https://www.instagram.com/incognito.dll/", {
      title: "Incognito :) (@incognito.dll) • Instagram photos and videos",
      description:
        "2,981 Followers, 31 Following, 54 Posts - See Instagram photos and videos from Incognito :) (@incognito.dll)",
    });
    expect(instagramProfile(page)).toEqual({
      name: "Incognito :)",
      handle: "incognito.dll",
      stats: ["2,981 followers", "31 following", "54 posts"],
    });
  });

  it("reads the handle from the address when the title does not carry it", () => {
    const page = card("https://www.instagram.com/techwithambuj/", {
      title: "Ambuj yadav | Cyber Security",
      description: "",
    });
    expect(instagramProfile(page)).toMatchObject({
      name: "Ambuj yadav | Cyber Security",
      handle: "techwithambuj",
      stats: [],
    });
  });
});