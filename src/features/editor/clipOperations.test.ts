import { describe, expect, it } from "vitest";
import { MIN_PIECE, pieceRun, type Piece } from "./doc";
import { movePiece, snapTimelineTime, trimPieceByTimelineDelta } from "./clipOperations";

function clip(id = "a", values: Partial<Piece> = {}): Piece {
  return { id, file: new File([], `${id}.mp4`), url: `blob:${id}`, span: 20, start: 4, end: 14, speed: 2, muted: false, width: 1920, height: 1080, ...values };
}

describe("timeline trim", () => {
  it("trims the correct source edge for reversed playback", () => {
    const source = clip("reverse", { start: 2, end: 8, speed: 2, reverse: true });
    expect(trimPieceByTimelineDelta(source, "start", 1)).toMatchObject({ start: 2, end: 6 });
    expect(trimPieceByTimelineDelta(source, "end", -1)).toMatchObject({ start: 4, end: 8 });
    expect(trimPieceByTimelineDelta(source, "end", 1)).toMatchObject({ start: 0, end: 8 });
  });
  it("converts timeline pointer movement to source time and keeps original media unchanged", () => {
    const original = clip();
    const trimmed = trimPieceByTimelineDelta(original, "start", 1.5);
    expect(trimmed.start).toBe(7);
    expect(pieceRun(trimmed)).toBe(3.5);
    expect(original.start).toBe(4);
    expect(trimmed.file).toBe(original.file);
    expect(trimmed.url).toBe(original.url);
  });
  it("extends and clamps each edge to its source and minimum duration", () => {
    const source = clip();
    expect(trimPieceByTimelineDelta(source, "start", -50).start).toBe(0);
    expect(trimPieceByTimelineDelta(source, "start", 50).start).toBeCloseTo(source.end - MIN_PIECE);
    expect(trimPieceByTimelineDelta(source, "end", 50).end).toBe(source.span);
    expect(trimPieceByTimelineDelta(source, "end", -50).end).toBeCloseTo(source.start + MIN_PIECE);
  });
  it("rejects invalid times and preserves identity for no-op", () => {
    const source = clip();
    expect(trimPieceByTimelineDelta(source, "end", 0)).toBe(source);
    expect(() => trimPieceByTimelineDelta(source, "end", NaN)).toThrow();
    expect(() => trimPieceByTimelineDelta(clip("bad", { speed: 0 }), "end", 1)).toThrow();
  });
});

describe("timeline ordering and snapping", () => {
  it("moves to the final index in either direction without altering the original array", () => {
    const source = [clip("a"), clip("b"), clip("c")];
    expect(movePiece(source, 0, 2).map(p => p.id)).toEqual(["b", "c", "a"]);
    expect(movePiece(source, 2, 0).map(p => p.id)).toEqual(["c", "a", "b"]);
    expect(source.map(p => p.id)).toEqual(["a", "b", "c"]);
    expect(movePiece(source, 1, 1)).toBe(source);
    expect(() => movePiece(source, -1, 0)).toThrow();
  });
  it("snaps only within threshold and ignores invalid targets", () => {
    expect(snapTimelineTime(3.04, [0, 3, 4], 0.1)).toBe(3);
    expect(snapTimelineTime(3.4, [0, 3, 4], 0.1)).toBe(3.4);
    expect(snapTimelineTime(0.02, [NaN, -1, 0], 0.1)).toBe(0);
    expect(() => snapTimelineTime(1, [], -1)).toThrow();
  });
});
