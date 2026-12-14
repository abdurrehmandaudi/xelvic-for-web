import { pieceRun, type Piece } from "./doc";

/** Frame timestamp and mapped source position in seconds. */
export interface PlannedFrame {
  index: number;
  time: number;
  duration: number;
  pieceIndex: number;
  sourceTime: number;
}

/** Lazily map only one clip's output frames for the sequential decoder. */
export function* pieceFrameTimestamps(pieces: readonly Piece[], fps: number, pieceIndex: number, origin: number, rangeStart: number, rangeEnd: number): Generator<number> {
  const piece = pieces[pieceIndex];
  if (!piece || !Number.isFinite(fps) || fps <= 0 || !Number.isFinite(origin) ||
      !Number.isFinite(rangeStart) || !Number.isFinite(rangeEnd) || rangeStart < 0 || rangeEnd <= rangeStart) {
    throw new RangeError("Invalid frame request.");
  }
  const start = pieces.slice(0, pieceIndex).reduce((sum, item) => sum + pieceRun(item), 0);
  const end = start + pieceRun(piece);
  let index = Math.max(0, Math.floor(Math.max(start, rangeStart) * fps) - 1);
  for (;; index++) {
    const time = index / fps;
    if (time >= end || time >= rangeEnd) break;
    if (time < start || time + 1 / fps <= rangeStart) continue;
    const offset = Math.max(0, time - start) * piece.speed;
    yield origin + (piece.freeze ? piece.freeze.sourceTime : piece.reverse ? Math.max(piece.start, piece.end - offset) : Math.min(piece.end, piece.start + offset));
  }
}

/**
 * Offline video timing independent of playback, MediaRecorder and wall clock.
 * Iteration is lazy: a long project does not allocate one object per frame.
 * Each frame timestamp is calculated from its integer index (not accumulated)
 * to avoid cumulative floating-point drift. A final partial frame represents
 * a project that does not end on a whole frame boundary.
 */
export function* planFrames(pieces: readonly Piece[], fps: number): Generator<PlannedFrame> {
  if (!Number.isFinite(fps) || fps <= 0 || fps > 240) throw new RangeError("Invalid frame rate.");
  if (!pieces.length) throw new RangeError("At least one clip is required.");
  const ends: number[] = [];
  let duration = 0;
  for (const piece of pieces) {
    if (!Number.isFinite(piece.span) || piece.span <= 0 || !Number.isFinite(piece.start) || !Number.isFinite(piece.end) || !Number.isFinite(piece.speed) || piece.start < 0 || piece.end <= piece.start || piece.end > piece.span + 1e-7 || piece.speed <= 0) {
      throw new RangeError("Invalid clip timing.");
    }
    if (piece.freeze && (!Number.isFinite(piece.freeze.sourceTime) || !Number.isFinite(piece.freeze.duration) || piece.freeze.duration <= 0)) {
      throw new RangeError("Invalid freeze-frame timing.");
    }
    duration += pieceRun(piece);
    if (!Number.isFinite(duration)) throw new RangeError("Invalid project duration.");
    ends.push(duration);
  }
  // Floating point at an exact boundary can be a few ulps above an integer.
  const frames = Math.ceil(duration * fps - 1e-9);
  if (!Number.isSafeInteger(frames) || frames <= 0) throw new RangeError("Invalid project frame count.");
  let pieceIndex = 0;
  for (let index = 0; index < frames; index += 1) {
    const time = index / fps;
    while (pieceIndex < pieces.length - 1 && time >= ends[pieceIndex]) pieceIndex += 1;
    const first = pieceIndex ? ends[pieceIndex - 1] : 0;
    const piece = pieces[pieceIndex];
    const offset = Math.max(0, time - first) * piece.speed;
    yield { index, time, duration: Math.min(1 / fps, duration - time), pieceIndex,
      sourceTime: piece.freeze ? piece.freeze.sourceTime : piece.reverse
        ? Math.max(piece.start, piece.end - offset)
        : Math.min(piece.end, piece.start + offset) };
  }
}
