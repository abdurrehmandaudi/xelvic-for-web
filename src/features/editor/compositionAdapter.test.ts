import { describe, expect, it } from "vitest";
import { adaptSequentialComposition } from "./compositionAdapter";
import { pieceAt, pieceRun, type Piece } from "./doc";

function piece(id: string, values: Partial<Piece> = {}): Piece {
  return { id, file: new File([], `${id}.mp4`), url: `blob:${id}`, span: 12, start: 0, end: 12, speed: 1, muted: false, width: 1920, height: 1080, ...values };
}

describe("sequential composition bridge", () => {
  it("maps trimmed, retimed clips and their audio without mutating the originals", () => {
    const pieces = [piece("a", { start: 2, end: 6, speed: 2 }), piece("b", { start: 4, end: 10, muted: true })];
    const snapshot = pieces.map(p => ({ ...p }));
    const adapted = adaptSequentialComposition(pieces, 1080, 1920);
    expect(adapted.duration).toBe(8);
    for (const time of [0, 0.5, 1.99, 2, 4, 7.9]) {
      const expected = pieceAt(pieces, time);
      const actual = adapted.at(time).visuals[0];
      expect(actual.clip.id).toBe(pieces[expected.index].id);
      expect(actual.sourceTime).toBeCloseTo(pieces[expected.index].start + expected.offset * pieces[expected.index].speed);
      expect(adapted.pieceFor(actual.clip.assetId)).toBe(pieces[expected.index]);
    }
    expect(adapted.at(2).audio[0].volume).toBe(0);
    expect(pieces).toEqual(snapshot);
    expect(adapted.duration).toBe(pieces.reduce((n, p) => n + pieceRun(p), 0));
  });
  it("matches cover crop rather than distorting landscape video into portrait", () => {
    const frame = adaptSequentialComposition([piece("wide")], 1080, 1920).at(0).visuals[0];
    expect(frame.height).toBe(1);
    expect(frame.width).toBeCloseTo((1920 / 1080) / (1080 / 1920));
    expect(frame.x).toBe(0.5);
    expect(frame.y).toBe(0.5);
  });
  it("maps primary transform and opacity keyframes into normalized animation", () => {
    const adapted = adaptSequentialComposition([piece("animated", {
      transform: { x: 0, y: 0, scale: 1, rotation: 0 },
      opacity: 1,
      keyframes: {
        x: [{ time: 0, value: 0, interpolation: "linear" }, { time: 12, value: 0.2, interpolation: "linear" }],
        scale: [{ time: 0, value: 1, interpolation: "linear" }, { time: 12, value: 1.5, interpolation: "linear" }],
        opacity: [{ time: 0, value: 1, interpolation: "linear" }, { time: 12, value: 0.4, interpolation: "linear" }],
      },
    })], 1920, 1080);
    const start = adapted.at(0).visuals[0];
    const end = adapted.at(11.99).visuals[0];
    expect(start.x).toBeCloseTo(0.5);
    expect(end.x).toBeCloseTo(0.7);
    expect(end.width).toBeGreaterThan(start.width);
    expect(end.opacity).toBeCloseTo(0.4, 2);
  });
  it("carries source crop into the normalized composition", () => {
    const crop = { x: 0.1, y: 0.2, width: 0.7, height: 0.6 };
    const adapted = adaptSequentialComposition([piece("cropped", { crop })], 1920, 1080);
    expect(adapted.at(0).visuals[0].clip.transform.crop).toEqual(crop);
  });
  it("carries original gain, pan and fades into normalized audio", () => {
    const adapted = adaptSequentialComposition([piece("mixed", { gain: 0.4, pan: -0.6, fadeIn: 1.2, fadeOut: 0.8 })], 1920, 1080);
    const audio = adapted.at(0).audio[0].clip;
    expect(audio.volume?.value).toBeCloseTo(0.4);
    expect(audio.pan?.value).toBeCloseTo(-0.6);
    expect(audio.fadeIn).toBeCloseTo(1.2);
    expect(audio.fadeOut).toBeCloseTo(0.8);
  });
  it("rejects invalid dimensions, timing and duplicate IDs", () => {
    expect(() => adaptSequentialComposition([piece("a")], 0, 100)).toThrow();
    expect(() => adaptSequentialComposition([piece("a", { end: 13 })], 100, 100)).toThrow();
    expect(() => adaptSequentialComposition([piece("a"), piece("a")], 100, 100)).toThrow();
  });
});
