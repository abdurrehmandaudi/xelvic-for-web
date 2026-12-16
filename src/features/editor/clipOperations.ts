import { MIN_PIECE, type Piece } from "./doc";

export type TrimEdge = "start" | "end";

/**
 * Trim from a pointer's project-time delta against the original drag snapshot.
 * Delta is converted to source time through the clip's playback speed. Both
 * inward trimming and outward extension stay within the source file, and the
 * original object/file/URL are preserved. The caller decides when to commit an
 * undo step; it should not create one for every pointermove.
 *
 * These operations apply to the existing sequential timeline. Changing a clip
 * duration ripples later video clips, but does not move separate audio or text.
 */
export function trimPieceByTimelineDelta(piece: Piece, edge: TrimEdge, deltaSeconds: number): Piece {
  if (piece.freeze) return piece;
  if (![piece.span, piece.start, piece.end, piece.speed, deltaSeconds].every(Number.isFinite) ||
      piece.span <= 0 || piece.start < 0 || piece.end > piece.span || piece.speed <= 0 ||
      piece.end - piece.start < MIN_PIECE) {
    throw new RangeError("Invalid clip or trim delta.");
  }
  const delta = deltaSeconds * piece.speed;
  if (!Number.isFinite(delta)) throw new RangeError("Trim delta is too large.");
  if (piece.reverse && edge === "start") {
    const end = Math.min(piece.span, Math.max(piece.start + MIN_PIECE, piece.end - delta));
    return end === piece.end ? piece : { ...piece, end };
  }
  if (piece.reverse && edge === "end") {
    const start = Math.max(0, Math.min(piece.end - MIN_PIECE, piece.start - delta));
    return start === piece.start ? piece : { ...piece, start };
  }
  if (edge === "start") {
    const start = Math.max(0, Math.min(piece.end - MIN_PIECE, piece.start + delta));
    return start === piece.start ? piece : { ...piece, start };
  }
  if (edge === "end") {
    const end = Math.min(piece.span, Math.max(piece.start + MIN_PIECE, piece.end + delta));
    return end === piece.end ? piece : { ...piece, end };
  }
  throw new RangeError("Invalid trim edge.");
}

/** Move a clip to an index in the final order; return the original array for a no-op. */
export function movePiece(pieces: readonly Piece[], from: number, to: number): readonly Piece[] {
  if (!Number.isInteger(from) || !Number.isInteger(to) || from < 0 || to < 0 || from >= pieces.length || to >= pieces.length) {
    throw new RangeError("Clip position is outside the timeline.");
  }
  if (from === to) return pieces;
  const result = [...pieces];
  const [piece] = result.splice(from, 1);
  result.splice(to, 0, piece);
  return result;
}

/** Snap a candidate timeline time to the nearest eligible target in range. */
export function snapTimelineTime(time: number, targets: readonly number[], threshold: number): number {
  if (!Number.isFinite(time) || !Number.isFinite(threshold) || threshold < 0) throw new RangeError("Invalid snap time or threshold.");
  let result = time;
  let distance = threshold;
  for (const target of targets) {
    if (!Number.isFinite(target) || target < 0) continue;
    const nextDistance = Math.abs(target - time);
    if (nextDistance <= distance) {
      result = target;
      distance = nextDistance;
    }
  }
  return result;
}
