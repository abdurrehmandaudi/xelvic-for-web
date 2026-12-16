import { describe, expect, it } from "vitest";
import { readAudioTags } from "./tags";

function syncsafe(size: number) {
  return [
    (size >> 21) & 0x7f,
    (size >> 14) & 0x7f,
    (size >> 7) & 0x7f,
    size & 0x7f,
  ];
}

function uint32(size: number) {
  return [
    (size >> 24) & 0xff,
    (size >> 16) & 0xff,
    (size >> 8) & 0xff,
    size & 0xff,
  ];
}

function frame(id: string, payload: number[]) {
  const head = [
    ...Array.from(id).map((letter) => letter.charCodeAt(0)),
    ...uint32(payload.length),
    0,
    0,
  ];
  return [...head, ...payload];
}

function textFrame(id: string, value: string) {
  return frame(id, [3, ...Array.from(new TextEncoder().encode(value))]);
}

function buildId3() {
  const png = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4];
  const mime = Array.from(new TextEncoder().encode("image/png"));
  const apic = frame("APIC", [3, ...mime, 0, 3, 0, ...png]);
  const frames = [
    ...textFrame("TIT2", "Kaash Kahin"),
    ...textFrame("TPE1", "Alka Yagnik"),
    ...textFrame("TALB", "Reflections"),
    ...apic,
  ];
  const tag = [
    ...Array.from("ID3").map((letter) => letter.charCodeAt(0)),
    3,
    0,
    0,
    ...syncsafe(frames.length),
    ...frames,
  ];
  return new Uint8Array(tag);
}

describe("readAudioTags", () => {
  it("reads ID3v2.3 text frames and the embedded cover", async () => {
    const file = new File([buildId3()], "song.mp3", { type: "audio/mpeg" });
    const tags = await readAudioTags(file);
    expect(tags.title).toBe("Kaash Kahin");
    expect(tags.artist).toBe("Alka Yagnik");
    expect(tags.album).toBe("Reflections");
    expect(tags.artwork?.type).toBe("image/png");
    expect(tags.artwork?.name).toBe("cover.png");
    expect((await tags.artwork!.arrayBuffer()).byteLength).toBe(12);
  });

  it("answers nothing for a file with no tags", async () => {
    const file = new File([new Uint8Array([0, 1, 2, 3])], "x.wav", {
      type: "audio/wav",
    });
    expect(await readAudioTags(file)).toEqual({});
  });
});