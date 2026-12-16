import type { Piece } from "./doc";

export type SpeedRampPreset = "slow-fast" | "fast-slow" | "slow-fast-slow";

const PRESETS: Record<SpeedRampPreset, readonly [number, number, number]> = {
  "slow-fast": [0.5, 1, 2],
  "fast-slow": [2, 1, 0.5],
  "slow-fast-slow": [0.5, 2, 0.5],
};

/** Split a source range into three contiguous speed-controlled segments. */
export function speedRampPieces(piece: Piece, preset: SpeedRampPreset, idFor: (prefix: string) => string): Piece[] {
  if (piece.freeze || piece.reverse) throw new RangeError("Speed ramps require a forward, non-frozen clip.");
  if (!Number.isFinite(piece.start) || !Number.isFinite(piece.end) || piece.end <= piece.start) throw new RangeError("Speed ramp source range is invalid.");
  const speeds = PRESETS[preset];
  const step = (piece.end - piece.start) / speeds.length;
  return speeds.map((speed, index) => ({
    ...piece,
    id: idFor("ramp"),
    start: piece.start + step * index,
    end: index === speeds.length - 1 ? piece.end : piece.start + step * (index + 1),
    speed,
    // Source-time keyframes belong to the original unsplit clip and cannot be
    // copied blindly into each segment. The visual/audio state itself remains.
    keyframes: undefined,
    effectKeyframes: undefined,
  }));
}
