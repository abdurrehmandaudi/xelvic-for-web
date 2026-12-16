import { audioEnvelope } from "./audioEnvelope";
import type { Piece } from "./doc";

/** Evaluate original-clip audio gain on the clip-relative output clock. */
export function pieceAudioGain(piece: Pick<Piece, "start" | "end" | "speed" | "gain" | "fadeIn" | "fadeOut">, clipTime: number): number {
  const duration = Math.max(0.001, (piece.end - piece.start) / Math.max(0.0001, piece.speed));
  if (!Number.isFinite(clipTime)) return 0;
  return audioEnvelope(duration, Math.max(0, piece.gain ?? 1), piece.fadeIn ?? 0, piece.fadeOut ?? 0)
    .valueAt(Math.max(0, Math.min(duration, clipTime)));
}

/** Apply one shared scalar to a planar stereo block. */
export function applyPieceAudioGain(data: Float32Array, piece: Parameters<typeof pieceAudioGain>[0] & Pick<Piece, "pan">, clipTime: number, frameRate: number): void {
  if (!Number.isInteger(frameRate) || frameRate <= 0 || data.length % 2) throw new RangeError("Invalid audio block.");
  const frames = data.length / 2;
  const rawPan = piece.pan ?? 0;
  if (!Number.isFinite(rawPan)) throw new RangeError("Audio pan must be finite.");
  const pan = Math.max(-1, Math.min(1, rawPan));
  const left = pan > 0 ? 1 - pan : 1;
  const right = pan < 0 ? 1 + pan : 1;
  for (let frame = 0; frame < frames; frame += 1) {
    const gain = pieceAudioGain(piece, clipTime + frame / frameRate);
    data[frame] *= gain * left;
    data[frames + frame] *= gain * right;
  }
}
