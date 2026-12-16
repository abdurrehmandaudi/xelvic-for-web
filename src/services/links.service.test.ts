import { describe, expect, it } from "vitest";
import { fallbackPreview, normalizedLinkUrl, previewOf } from "./links.service";

describe("link preview normalisation", () => {
  it("uses a stable HTTP cache key without a fragment", () => {
    expect(normalizedLinkUrl("HTTPS://example.com/a#section")).toBe(
      "https://example.com/a",
    );
  });

  it("rejects non-web preview and image URLs", () => {
    expect(normalizedLinkUrl("file:///etc/passwd")).toBeNull();
    expect(normalizedLinkUrl("http://127.0.0.1:8000/secret")).toBeNull();
    expect(previewOf({
      url: "https://example.com/article",
      title: "An article",
      image: "http://127.0.0.1/metadata",
    })).toEqual({
      url: "https://example.com/article",
      title: "An article",
      description: "",
      image: "",
      site: "",
    });
  });

  it("keeps a presentable, non-invented card for sites that block metadata", () => {
    expect(fallbackPreview("https://www.instagram.com/incognito.dll/")).toMatchObject({
      title: "Instagram link",
      description: "Open this link to view it.",
      site: "instagram.com",
      image: "",
    });
  });
});
