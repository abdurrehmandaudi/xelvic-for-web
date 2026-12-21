import { describe, expect, it } from "vitest";
import { vi } from "vitest";
import {
  clock,
  editedName,
  freezePieceAt,
  frameShape,
  MIN_PIECE,
  pieceAt,
  pieceRun,
  runLength,
  reachedPieceEnd,
  recorderType,
  probePiece,
  splitPieceAt,
  validatePieceTiming,
  type Piece,
} from "./doc";

function piece(over: Partial<Piece> = {}): Piece {
  return {
    id: "p",
    file: new File([], "clip.mp4"),
    url: "blob:clip",
    span: 10,
    start: 0,
    end: 10,
    speed: 1,
    muted: false,
    width: 1080,
    height: 1920,
    ...over,
  };
}

describe("the run a clip takes", () => {
  it("recognises ended media before it can be restarted", () => {
    expect(reachedPieceEnd(5.05, 0, 5.05, true)).toBe(true);
    expect(reachedPieceEnd(4.99, 0, 5.05, false)).toBe(true);
    expect(reachedPieceEnd(2, 0, 5.05, false)).toBe(false);
  });
  it("counts the kept span at the speed it plays", () => {
    expect(pieceRun(piece({ start: 2, end: 8 }))).toBe(6);
    expect(pieceRun(piece({ start: 0, end: 6, speed: 2 }))).toBe(3);
  });

  it("adds the clips up in order", () => {
    const list = [
      piece({ id: "a", end: 4 }),
      piece({ id: "b", start: 1, end: 3, speed: 2 }),
    ];
    expect(runLength(list)).toBe(5);
  });
});

describe("where the playhead is", () => {
  const list = [
    piece({ id: "a", end: 4 }),
    piece({ id: "b", end: 5, speed: 5 }),
    piece({ id: "c", end: 2 }),
  ];

  it("reads the clip and the offset inside it", () => {
    expect(pieceAt(list, 0)).toEqual({ index: 0, from: 0, offset: 0 });
    expect(pieceAt(list, 3)).toEqual({ index: 0, from: 0, offset: 3 });
    expect(pieceAt(list, 4.5)).toEqual({ index: 1, from: 4, offset: 0.5 });
    expect(pieceAt(list, 6.5)).toEqual({ index: 2, from: 5, offset: 1.5 });
  });

  it("holds the last clip rather than running off the end", () => {
    const last = pieceAt(list, 99);
    expect(last.index).toBe(2);
    expect(last.from).toBe(5);
    expect(last.offset).toBeCloseTo(2, 2);
  });

  it("answers nothing for an empty run", () => {
    expect(pieceAt([], 3)).toEqual({ index: 0, from: 0, offset: 0 });
  });
});

describe("splitting selected clips", () => {
  it("preserves playback order when splitting a reversed, retimed clip", () => {
    const clips = [piece({ start: 2, end: 8, speed: 2, reverse: true })];
    const result = splitPieceAt(clips, 0, 1)!;
    expect(result.map(({ start, end }) => [start, end])).toEqual([[6, 8], [2, 6]]);
    expect(runLength(result)).toBe(runLength(clips));
  });
  it("maps project time through preceding clips and playback speed", () => {
    const clips = [piece({ id: "a", end: 4 }), piece({ id: "b", start: 2, end: 10, speed: 2 })];
    const result = splitPieceAt(clips, 1, 5.5)!;
    expect(result).toHaveLength(3);
    expect(result[1].end).toBe(5);
    expect(result[2].start).toBe(5);
    expect(runLength(result)).toBe(runLength(clips));
    expect(clips[1].end).toBe(10);
  });
  it("inserts a muted still-frame segment without losing surrounding source ranges", () => {
    const next = freezePieceAt([piece({ id: "a", end: 6, span: 6 })], 0, 2, 2.5)!;
    expect(next).toHaveLength(3);
    expect(pieceRun(next[0])).toBe(2);
    expect(next[1].freeze).toEqual({ sourceTime: 2, duration: 2.5 });
    expect(pieceRun(next[1])).toBe(2.5);
    expect(next[1].muted).toBe(true);
    expect(next[2].start).toBe(2);
    expect(next[2].end).toBe(6);
    expect(runLength(next)).toBe(8.5);
  });
  it("refuses times outside the selected clip and near its edges", () => {
    const clips = [piece({ end: 4 }), piece({ start: 1, end: 6 })];
    expect(splitPieceAt(clips, 1, 2)).toBeNull();
    expect(splitPieceAt(clips, 1, 4.1)).toBeNull();
    expect(splitPieceAt(clips, 1, 20)).toBeNull();
  });
  it("fails closed for malformed source timing", () => {
    expect(splitPieceAt([piece({ end: Number.NaN })], 0, 1)).toBeNull();
    expect(splitPieceAt([piece({ span: 4, start: 0, end: 6 })], 0, 1)).toBeNull();
  });
});

describe("piece timing validation", () => {
  it("rejects invalid speed, source span and freeze boundaries", () => {
    expect(() => validatePieceTiming(piece({ speed: 0 }))).toThrow(/Piece timing/);
    expect(() => validatePieceTiming(piece({ end: Number.NaN }))).toThrow(/Piece timing/);
    expect(() => validatePieceTiming(piece({ freeze: { sourceTime: 10, duration: 1 } }))).toThrow(/Freeze timing/);
    expect(() => validatePieceTiming(piece({ freeze: { sourceTime: 9, duration: 1 } }))).not.toThrow();
  });
});

describe("the frame and the clock", () => {
  it("takes the shape of the first clip", () => {
    expect(frameShape([piece()])).toBeCloseTo(1080 / 1920);
    expect(frameShape([])).toBeCloseTo(16 / 9);
    expect(frameShape([piece({ width: 0, height: 0 }), piece({ width: 1920, height: 1080 })])).toBeCloseTo(16 / 9);
  });

  it("counts minutes and pads the seconds", () => {
    expect(clock(0)).toBe("0:00");
    expect(clock(9.8)).toBe("0:09");
    expect(clock(75)).toBe("1:15");
  });

  it("names the file it wrote", () => {
    expect(editedName("VID_0042.mov", "video/mp4")).toBe("VID_0042-edit.mp4");
    expect(editedName("clip", "video/webm;codecs=vp8")).toBe("clip-edit.webm");
  });

  it("keeps a clip long enough to be worth splitting", () => {
    expect(MIN_PIECE).toBeGreaterThan(0);
  });
});

describe("export recorder capability", () => {
  it("honors the requested WebM preference when supported", () => {
    vi.stubGlobal("MediaRecorder", { isTypeSupported: (type: string) => type.includes("webm") });
    expect(recorderType("webm")).toContain("video/webm");
    vi.unstubAllGlobals();
  });
});

describe("video metadata probing", () => {
  it("releases the temporary probe element after a successful decode", async () => {
    const removeAttribute = vi.fn();
    const load = vi.fn();
    class FakeVideo {
      duration = 4;
      videoWidth = 1920;
      videoHeight = 1080;
      preload = "";
      muted = false;
      playsInline = false;
      onloadedmetadata: (() => void) | null = null;
      onerror: (() => void) | null = null;
      removeAttribute = removeAttribute;
      load = load;
      set src(_value: string) { queueMicrotask(() => this.onloadedmetadata?.()); }
    }
    vi.stubGlobal("URL", { createObjectURL: vi.fn(() => "blob:probe"), revokeObjectURL: vi.fn() });
    vi.stubGlobal("document", { createElement: vi.fn(() => new FakeVideo()) });
    vi.stubGlobal("window", { setTimeout, clearTimeout });

    const result = await probePiece(new File(["video"], "clip.mp4", { type: "video/mp4" }));
    expect(result).toMatchObject({ span: 4, width: 1920, height: 1080, url: "blob:probe" });
    expect(removeAttribute).toHaveBeenCalledWith("src");
    expect(load).toHaveBeenCalledTimes(1);
  });
});
