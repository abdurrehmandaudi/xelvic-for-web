import { describe, expect, it } from "vitest";
import { MAX_PREVIEW_AUDIO_SOURCE_BYTES, audioAdmissionError } from "./audioAdmission";

describe("audio preview admission", () => {
  it("accepts normal source files", () => {
    expect(audioAdmissionError({ name: "voice.mp3", size: 1024 })).toBeNull();
  });

  it("rejects invalid and oversized sources before decoding", () => {
    expect(audioAdmissionError({ name: "broken.wav", size: Number.NaN })).toContain("invalid size");
    expect(audioAdmissionError({ name: "huge.wav", size: MAX_PREVIEW_AUDIO_SOURCE_BYTES + 1 })).toContain("too large");
  });
});
