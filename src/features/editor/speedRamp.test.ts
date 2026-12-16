import { describe, expect, it } from "vitest";
import { speedRampPieces } from "./speedRamp";
import type { Piece } from "./doc";

const piece: Piece = { id: "clip", file: new File([], "clip.mp4"), url: "blob:clip", span: 12, start: 2, end: 11, speed: 1, muted: false, width: 16, height: 9 };

describe("speedRampPieces", () => {
  it("keeps source continuity while applying the slow-fast preset", () => {
    let nextId = 0;
    const parts = speedRampPieces(piece, "slow-fast", prefix => `${prefix}${nextId++}`);
    expect(parts.map(item => [item.start, item.end, item.speed])).toEqual([[2, 5, 0.5], [5, 8, 1], [8, 11, 2]]);
    expect(parts.every(item => item.file === piece.file && item.muted === piece.muted)).toBe(true);
  });

  it("rejects reverse and frozen clips", () => {
    expect(() => speedRampPieces({ ...piece, reverse: true }, "fast-slow", () => "x")).toThrow();
    expect(() => speedRampPieces({ ...piece, freeze: { sourceTime: 3, duration: 2 } }, "fast-slow", () => "x")).toThrow();
  });
});
