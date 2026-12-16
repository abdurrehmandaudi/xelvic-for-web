import { describe, expect, it } from "vitest";
import { canContainVideoAudio } from "./mediaKinds";

describe("video media detection", () => {
  it("accepts video MIME types and common extensions", () => {
    expect(canContainVideoAudio({ type: "video/mp4", name: "capture.bin" })).toBe(true);
    expect(canContainVideoAudio({ type: "application/octet-stream", name: "capture.MOV" })).toBe(true);
    expect(canContainVideoAudio({ type: "audio/wav", name: "voice.wav" })).toBe(false);
  });
});
