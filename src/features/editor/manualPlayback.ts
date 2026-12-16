import { pieceRun, type Piece } from "./doc";

/** Advance project time forwards while sampling a reversed or frozen source. */
export function advanceManualPlayback(piece: Piece, from: number, at: number, delta: number): { time: number; sourceTime: number; done: boolean } {
  const end = from + pieceRun(piece);
  const time = Math.min(end, Math.max(from, at + Math.max(0, delta)));
  const sourceTime = piece.freeze?.sourceTime ?? piece.end - (time - from) * piece.speed;
  return { time, sourceTime: Math.max(piece.start, Math.min(piece.end - 0.001, sourceTime)), done: time >= end - 0.001 };
}
