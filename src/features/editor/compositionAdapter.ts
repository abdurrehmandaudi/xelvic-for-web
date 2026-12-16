import { prepareComposition, type CompositionClip, type CompositionProject, type CompositionTrack } from "./composition";
import { pieceRun, type Piece } from "./doc";

/**
 * Bridge the current sequential clip document into the composition engine.
 * The adapter is used as the primary-clip seed for the normalized project;
 * overlays, text and external audio are appended by recipeProjectAdapter so
 * they share the same evaluator without being drawn or mixed twice.
 * It does not open media, seek decoders or alter the source document.
 */
export interface SequentialComposition {
  project: CompositionProject;
  at: ReturnType<typeof prepareComposition>;
  /** Resolve a video layer's assetId to the existing media element's piece. */
  pieceFor: (assetId: string) => Piece | undefined;
  duration: number;
}

const fixed = (value: number) => ({ value });

/** Match the current canvas cover fit, preserving its source aspect ratio. */
function coverSize(piece: Piece, width: number, height: number): { width: number; height: number } {
  const sourceWidth = piece.width > 0 ? piece.width : width;
  const sourceHeight = piece.height > 0 ? piece.height : height;
  const scale = Math.max(width / sourceWidth, height / sourceHeight);
  return { width: sourceWidth * scale / width, height: sourceHeight * scale / height };
}

export function adaptSequentialComposition(pieces: readonly Piece[], width: number, height: number): SequentialComposition {
  if (!Number.isInteger(width) || width <= 0 || !Number.isInteger(height) || height <= 0) {
    throw new RangeError("Canvas dimensions must be positive integers.");
  }
  const track: CompositionTrack = { id: "primary-video", kind: "visual", order: 0, hidden: false, muted: false, solo: false, locked: false };
  const byId = new Map<string, Piece>();
  let time = 0;
  const clips: CompositionClip[] = pieces.map((piece) => {
    if (!piece.id || byId.has(piece.id)) throw new Error("Piece IDs must be unique and non-empty.");
    if (![piece.start, piece.end, piece.speed, piece.span, piece.width, piece.height].every(Number.isFinite) ||
        piece.start < 0 || piece.end > piece.span || piece.end <= piece.start || piece.speed <= 0) {
      throw new RangeError("Piece timing is invalid.");
    }
    byId.set(piece.id, piece);
    const duration = pieceRun(piece);
    const size = piece.fit === "contain" ? (() => { const sourceWidth = piece.width > 0 ? piece.width : width; const sourceHeight = piece.height > 0 ? piece.height : height; const scale = Math.min(width / sourceWidth, height / sourceHeight); return { width: sourceWidth * scale / width, height: sourceHeight * scale / height }; })() : coverSize(piece, width, height);
    const keyframes = piece.keyframes;
    const offsetFrames = (field: "x" | "y", offset: number) => keyframes?.[field]?.map(frame => ({ ...frame, value: frame.value + offset }));
    const scaleFrames = keyframes?.scale?.map(frame => ({ ...frame, value: frame.value * size.width }));
    const clip: CompositionClip = {
      id: piece.id, trackId: track.id, assetId: piece.id, kind: "video", start: time, duration,
      sourceStart: piece.freeze ? piece.freeze.sourceTime : piece.start,
      sourceEnd: piece.freeze ? piece.freeze.sourceTime + 0.001 : piece.end,
      speed: piece.freeze ? 1 : piece.speed, reverse: piece.reverse, freezeSourceTime: piece.freeze?.sourceTime,
      transform: { x: { value: 0.5 + (piece.transform?.x ?? 0), keyframes: offsetFrames("x", 0.5) }, y: { value: 0.5 + (piece.transform?.y ?? 0), keyframes: offsetFrames("y", 0.5) }, width: { value: size.width * (piece.transform?.scale ?? 1), keyframes: scaleFrames }, height: { value: size.height * (piece.transform?.scale ?? 1), keyframes: keyframes?.scale?.map(frame => ({ ...frame, value: frame.value * size.height })) }, rotation: { value: piece.transform?.rotation ?? 0, keyframes: keyframes?.rotation }, opacity: { value: piece.opacity ?? 1, keyframes: keyframes?.opacity }, flipX: piece.transform?.flipX, flipY: piece.transform?.flipY, crop: piece.crop, fit: piece.fit },
      volume: fixed(piece.muted ? 0 : Math.max(0, piece.gain ?? 1)),
      pan: fixed(Math.max(-1, Math.min(1, piece.pan ?? 0))),
      fadeIn: Math.max(0, piece.fadeIn ?? 0),
      fadeOut: Math.max(0, piece.fadeOut ?? 0),
      adjustments: piece.adjustments,
      adjustmentKeyframes: piece.adjustmentKeyframes,
    };
    time += duration;
    return clip;
  });
  const project: CompositionProject = { width, height, background: "#000000", tracks: [track], clips };
  return { project, at: prepareComposition(project), pieceFor: (assetId) => byId.get(assetId), duration: time };
}
