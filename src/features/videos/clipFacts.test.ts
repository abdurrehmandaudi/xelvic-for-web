import { describe, expect, it } from "vitest";
import { readClipFacts, tidyName } from "./clipFacts";

function uint32(size: number): number[] {
  return [(size >> 24) & 0xff, (size >> 16) & 0xff, (size >> 8) & 0xff, size & 0xff];
}

function atom(type: string, body: number[]): number[] {
  const kind = Array.from(type).map((letter) => letter.charCodeAt(0));
  return [...uint32(8 + body.length), ...kind, ...body];
}

function utf8(value: string): number[] {
  return Array.from(new TextEncoder().encode(value));
}

function textItem(key: string, value: string): number[] {
  return atom(key, atom("data", [0, 0, 0, 1, 0, 0, 0, 0, ...utf8(value)]));
}

function buildMp4() {
  const ilst = atom("ilst", [...textItem("©nam", "Sunset Waves"), ...textItem("©des", "Filmed at dawn")]);
  const moov = atom("moov", atom("udta", atom("meta", [0, 0, 0, 0, ...ilst])));
  const bytes = [...atom("ftyp", utf8("isom")), ...moov];
  return new Uint8Array(bytes);
}

describe("tidyName", () => {
  it("tidies a camera-style name", () => {
    expect(tidyName("VID_20240101_1200.mp4")).toBe("VID 20240101 1200");
  });

  it("treats underscores, dots and dashes as separators", () => {
    expect(tidyName("my_clip.final-v2.mp4")).toBe("my clip final v2");
  });

  it("strips only the final extension when names have several", () => {
    expect(tidyName("movie.final.mp4")).toBe("movie final");
  });

  it("answers an empty string for an empty name", () => {
    expect(tidyName("")).toBe("");
  });

  it("caps a very long name at 140 characters", () => {
    expect(tidyName(`${"a".repeat(200)}.mp4`).length).toBe(140);
  });

  it("keeps unicode letters intact", () => {
    expect(tidyName("vidéo_été.mp4")).toBe("vidéo été");
  });

  it("keeps a leading-dot name instead of emptying it", () => {
    expect(tidyName(".gitignore")).toBe("gitignore");
  });
});

describe("readClipFacts", () => {
  it("falls back to the tidied name for bytes that are not a container", async () => {
    const file = new File([new Uint8Array([0, 1, 2, 3])], "clip.txt", { type: "text/plain" });
    const facts = await readClipFacts(file);
    expect(facts).toEqual({ seconds: 0, width: 0, height: 0, title: "clip", description: "" });
  });

  it("resolves for a video-typed file that is not a valid container", async () => {
    const file = new File([new Uint8Array([9, 8, 7, 6])], "broken_video.mp4", {
      type: "video/mp4",
    });
    const facts = await readClipFacts(file);
    expect(facts.title).toBe("broken video");
    expect(facts.description).toBe("");
    expect(facts.seconds).toBe(0);
  });

  it("reads the container's own title and description", async () => {
    const file = new File([buildMp4()], "IMG_0001.mov", { type: "video/quicktime" });
    const facts = await readClipFacts(file);
    expect(facts.title).toBe("Sunset Waves");
    expect(facts.description).toBe("Filmed at dawn");
    expect(facts.seconds).toBe(0);
    expect(facts.width).toBe(0);
    expect(facts.height).toBe(0);
  });
});
