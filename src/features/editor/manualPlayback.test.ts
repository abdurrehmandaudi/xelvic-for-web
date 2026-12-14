import { describe, expect, it } from "vitest";
import type { Piece } from "./doc";
import { advanceManualPlayback } from "./manualPlayback";

const clip: Piece = { id: "p", file: new File([], "clip.mp4"), url: "", span: 10, start: 2, end: 8, speed: 2, muted: false, width: 16, height: 9, reverse: true };

describe("manual preview playback", () => {
  it("advances project time while reversed source time moves backwards", () => {
    expect(advanceManualPlayback(clip, 4, 5, 0.25)).toMatchObject({ time: 5.25, sourceTime: 5.5, done: false });
    expect(advanceManualPlayback(clip, 4, 6.9, 0.2)).toMatchObject({ time: 7, sourceTime: 2, done: true });
  });
  it("advances over a frozen segment without moving its source frame", () => {
    const frozen = { ...clip, reverse: false, freeze: { sourceTime: 4, duration: 2 } };
    expect(advanceManualPlayback(frozen, 3, 3.5, 0.5)).toMatchObject({ time: 4, sourceTime: 4, done: false });
    expect(advanceManualPlayback(frozen, 3, 4.9, 0.2)).toMatchObject({ time: 5, sourceTime: 4, done: true });
  });
});
