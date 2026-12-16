import { describe, expect, it } from "vitest";
import { applyPieceAudioGain, pieceAudioGain } from "./pieceAudio";

const piece = { start: 0, end: 10, speed: 1, gain: 1, fadeIn: 2, fadeOut: 2 } as const;

describe("original clip audio envelope", () => {
  it("evaluates gain on the clip-relative clock", () => {
    expect(pieceAudioGain(piece, 0)).toBe(0);
    expect(pieceAudioGain(piece, 1)).toBeCloseTo(0.5);
    expect(pieceAudioGain(piece, 5)).toBe(1);
    expect(pieceAudioGain(piece, 10)).toBe(0);
  });

  it("applies one shared scalar to both stereo planes", () => {
    const data = new Float32Array([1, 1, 1, 1]);
    applyPieceAudioGain(data, piece, 1, 1);
    expect([...data]).toEqual([0.5, 1, 0.5, 1]);
    const panned = new Float32Array([1, 1, 1, 1]);
    applyPieceAudioGain(panned, { ...piece, pan: 1 }, 1, 1);
    expect([...panned]).toEqual([0, 0, 0.5, 1]);
  });

  it("rejects non-finite pan before it can poison stereo PCM", () => {
    expect(() => applyPieceAudioGain(new Float32Array([1, 1]), { ...piece, pan: Number.NaN }, 1, 1)).toThrow(/pan must be finite/);
  });
});
