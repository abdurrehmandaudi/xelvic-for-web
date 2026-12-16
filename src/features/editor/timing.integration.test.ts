import { describe, expect, it } from "vitest";
import { MIN_PIECE, pieceAt, pieceRun, runBefore, runLength, splitPieceAt, type Piece } from "./doc";

function video(id: string, start: number, end: number, speed: number): Piece {
  return { id, file: new File([id], `${id}.mp4`, { type: "video/mp4" }), url: `blob:${id}`, span: 60, start, end, speed, muted: false, width: 1920, height: 1080 };
}

describe("project and source timing", () => {
  it.each([0.5, 1, 1.5, 2])("preserves the full project and source at speed %s after splitting", (speed) => {
    const original = [video("first", 4, 10, 2), video("second", 3, 15, speed), video("third", 1, 7, 1)];
    const prior = runBefore(original, 1);
    const when = prior + 4 / speed;
    const split = splitPieceAt(original, 1, when)!;
    expect(split).toHaveLength(4);
    expect(split[1].start).toBe(3);
    expect(split[1].end).toBeCloseTo(7);
    expect(split[2].start).toBeCloseTo(7);
    expect(split[2].end).toBe(15);
    expect(split[1].file).toBe(original[1].file);
    expect(split[2].file).toBe(original[1].file);
    expect(split[1].url).toBe(split[2].url);
    expect(runLength(split)).toBeCloseTo(runLength(original), 10);
    expect(pieceAt(split, when).index).toBe(2);
    expect(original[1].end).toBe(15);
  });

  it("maps a playhead just before and after a mixed-speed boundary", () => {
    const clips = [video("a", 4, 10, 2), video("b", 8, 12, 0.5)];
    const boundary = pieceRun(clips[0]);
    const before = pieceAt(clips, boundary - 0.1);
    const after = pieceAt(clips, boundary + 0.1);
    expect(before.index).toBe(0);
    expect(clips[before.index].start + before.offset * clips[before.index].speed).toBeCloseTo(9.8);
    expect(after.index).toBe(1);
    expect(clips[after.index].start + after.offset * clips[after.index].speed).toBeCloseTo(8.05);
  });

  it("refuses invalid times and cuts too close to either source boundary", () => {
    const clips = [video("a", 5, 10, 2)];
    for (const time of [Number.NaN, Number.POSITIVE_INFINITY, -1, 100, MIN_PIECE / 4, pieceRun(clips[0]) - MIN_PIECE / 4]) {
      expect(splitPieceAt(clips, 0, time)).toBeNull();
    }
    expect(splitPieceAt(clips, 4, 1)).toBeNull();
    expect(splitPieceAt([video("bad", 0, 10, 0)], 0, 2)).toBeNull();
  });
});
