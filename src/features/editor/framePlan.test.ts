import { describe, expect, it } from "vitest";
import { pieceFrameTimestamps, planFrames } from "./framePlan";
import type { Piece } from "./doc";

const clip = (id: string, start: number, end: number, speed = 1): Piece => ({
  id, start, end, speed, file: new File([], `${id}.mp4`), url: `blob:${id}`,
  span: end, muted: false, width: 1920, height: 1080,
});

describe("offline frame timing", () => {
  it("keeps per-piece decoder requests aligned with global frames across fractional boundaries and export windows", () => {
    const pieces = [clip("a", 0, 1.13), clip("b", 2, 4, 1.5), clip("c", 0, 0.7)];
    for (const [start, end] of [[0, 3], [0.27, 2.17], [1.14, 2.3]]) {
      const frames = [...planFrames(pieces, 30)].filter(frame => frame.time + frame.duration > start && frame.time < end);
      for (let i = 0; i < pieces.length; i++) {
        expect([...pieceFrameTimestamps(pieces, 30, i, 0.25, start, end)]).toEqual(frames.filter(frame => frame.pieceIndex === i).map(frame => frame.sourceTime + 0.25));
      }
    }
  });
  it("maps trimmed, speed-adjusted clips across boundaries", () => {
    const frames = [...planFrames([clip("a", 2, 4, 2), clip("b", 5, 7)], 2)];
    expect(frames.map(f => [f.time, f.pieceIndex, f.sourceTime])).toEqual([
      [0, 0, 2], [0.5, 0, 3], [1, 1, 5], [1.5, 1, 5.5], [2, 1, 6], [2.5, 1, 6.5],
    ]);
  });
  it("maps reversed pieces from the source end toward the source start", () => {
    const frames = [...planFrames([{ ...clip("reverse", 2, 6), reverse: true }], 2)];
    expect(frames.map(frame => frame.sourceTime)).toEqual([6, 5.5, 5, 4.5, 4, 3.5, 3, 2.5]);
  });
  it("holds a freeze-frame source timestamp for its inserted duration", () => {
    const frames = [...planFrames([{ ...clip("freeze", 0, 0.04), freeze: { sourceTime: 1.25, duration: 1.1 } }], 2)];
    expect(frames.map(frame => frame.sourceTime)).toEqual([1.25, 1.25, 1.25]);
  });
  it("ends with an exact partial frame rather than extending the video", () => {
    const frames = [...planFrames([clip("a", 0, 1.1)], 2)];
    expect(frames).toHaveLength(3);
    expect(frames.at(-1)!.duration).toBeCloseTo(0.1);
  });
  it("keeps long timeline timestamps index based", () => {
    let last = 0;
    for (const frame of planFrames([clip("a", 0, 1857)], 30)) last = frame.time + frame.duration;
    expect(last).toBeCloseTo(1857, 9);
  });
  it("rejects invalid FPS or source ranges", () => {
    expect(() => [...planFrames([clip("a", 1, 2)], 0)]).toThrow();
    expect(() => [...planFrames([clip("a", 2, 1)], 30)]).toThrow();
    expect(() => [...planFrames([{ ...clip("bad-span", 0, 3), span: 2 }], 30)]).toThrow(/Invalid clip timing/);
    expect(() => [...planFrames([{ ...clip("bad-freeze", 0, 1), freeze: { sourceTime: Number.NaN, duration: 1 } }], 30)]).toThrow(/Invalid freeze-frame timing/);
    expect(() => [...pieceFrameTimestamps([clip("a", 0, 1)], 30, 0, 0, Number.NaN, 1)]).toThrow(/Invalid frame request/);
    expect(() => [...pieceFrameTimestamps([clip("a", 0, 1)], 30, 0, 0, 2, 1)]).toThrow(/Invalid frame request/);
  });
});
