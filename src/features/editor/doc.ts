import type { NumberKeyframe } from "./keyframes";
import type { CubeLut } from "./cubeLut";

export interface Piece {
  id: string;
  file: File;
  url: string;
  /** Optional ingest-generated low-resolution source used only for preview. */
  previewUrl?: string;
  span: number;
  start: number;
  end: number;
  speed: number;
  /** Play the selected source range backwards in preview/export composition. */
  reverse?: boolean;
  /** Hold one decoded source frame for a fixed project duration. */
  freeze?: { sourceTime: number; duration: number };
  muted: boolean;
  /** Original clip gain and envelope, applied by preview and deterministic export. */
  gain?: number;
  pan?: number;
  fadeIn?: number;
  fadeOut?: number;
  /** Deterministic EQ/noise-gate processing for embedded clip audio. */
  processing?: AudioProcessing;
  width: number;
  height: number;
  opacity?: number;
  effect?: EffectPreset;
  /** 0..1 effect strength, optionally automated on the project clock. */
  effectAmount?: number;
  effectKeyframes?: NumberKeyframe[];
  effectStack?: EffectLayer[];
  adjustments?: ColorAdjustments;
  /** Optional project-time automation for individual color controls. */
  adjustmentKeyframes?: Partial<Record<keyof ColorAdjustments, NumberKeyframe[]>>;
  /** Normalized source crop rectangle, before canvas fitting. */
  crop?: CropRect;
  fit?: "cover" | "contain";
  keyframes?: Partial<Record<"x" | "y" | "scale" | "rotation" | "opacity", NumberKeyframe[]>>;
  transform?: {
    x?: number;
    y?: number;
    scale?: number;
    rotation?: number;
    flipX?: boolean;
    flipY?: boolean;
  };
}

export interface Words {
  id: string;
  text: string;
  x: number;
  y: number;
  size: number;
  color: string;
  font?: string;
  fontWeight?: 400 | 500 | 600 | 700 | 800;
  italic?: boolean;
  underline?: boolean;
  align?: "left" | "center" | "right";
  background?: string;
  strokeColor?: string;
  strokeWidth?: number;
  letterSpacing?: number;
  lineSpacing?: number;
  shadowColor?: string;
  shadowBlur?: number;
  animation?: "none" | "fade" | "slide" | "zoom" | "typewriter" | "bounce" | "reveal";
  rotation?: number;
  opacity?: number;
  /** Project-time bounds in seconds for an imported timed caption. */
  start?: number;
  end?: number;
}

export interface Layer {
  optionalAudio?: boolean;
  id: string;
  file: File;
  url: string;
  /** Optional ingest-generated low-resolution source used only for preview. */
  previewUrl?: string;
  gain: number;
  /** Project-time gain automation for added audio/voice layers. */
  keyframes?: NumberKeyframe[];
  at: number;
  seconds: number;
  /** Total source duration, retained when a layer is trimmed or split. */
  sourceDuration?: number;
  pan?: number;
  /** Project-time stereo pan automation, bounded to -1..1. */
  panKeyframes?: NumberKeyframe[];
  /** Source-media offset used when the layer is trimmed from its head. */
  sourceStart?: number;
  fadeIn?: number;
  fadeOut?: number;
  /** Deterministic three-band tone shaping and bounded noise reduction. */
  processing?: AudioProcessing;
}

export interface AudioProcessing {
  /** Low/mid/high shelf gain, normalized to -1..1 (mapped to ±12 dB). */
  low?: number;
  mid?: number;
  high?: number;
  /** Soft noise gate amount, normalized 0..1. */
  noiseReduction?: number;
}

export type OverlayKeyframeField = "x" | "y" | "width" | "height" | "rotation" | "opacity";
export type EffectPreset = "none" | "brighten" | "contrast" | "grayscale" | "sepia" | "saturate" | "blur" | "sharpen" | "sharpness" | "exposure" | "temperature" | "hue" | "highlights" | "shadows" | "gamma" | "fade" | "zoom" | "mirror" | "glow" | "pixelation" | "mosaic" | "noise" | "film-grain" | "rgb-split" | "glitch" | "light-leak" | "chromatic-aberration";
export interface EffectLayer { effect: EffectPreset; amount: number; enabled?: boolean; /** Clip-relative active window, normalized 0..1. */ start?: number; end?: number }

/** Per-clip color correction values. Zero is the neutral value. */
export interface ColorAdjustments {
  brightness?: number;
  contrast?: number;
  saturation?: number;
  hue?: number;
  /** Exposure compensation in stops, normalized to -1..1. */
  exposure?: number;
  /** Warm/cool balance, normalized to -1..1. */
  temperature?: number;
  /** Green/magenta balance, normalized to -1..1. */
  tint?: number;
  highlights?: number;
  shadows?: number;
  sharpness?: number;
  fade?: number;
  vignette?: number;
  grain?: number;
  gamma?: number;
}

export interface CropRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface VisualOverlay {
  /** Optional RGB chroma-key removal applied before compositing. */
  chromaKey?: { color: string; tolerance: number; softness: number };
  audio?: boolean;
  /** Canvas compositing mode applied while drawing this overlay. */
  blendMode?: GlobalCompositeOperation;
  /** Optional geometric mask applied before drawing the overlay. */
  mask?: "none" | "linear" | "rectangle" | "circle" | "ellipse" | "rounded" | "hexagon" | "diamond";
  /** Reveal amount for a linear mask, normalized 0..1. */
  maskProgress?: number;
  /** Invert the selected mask region. */
  maskInvert?: boolean;
  /** Edge feather radius in canvas pixels. */
  maskFeather?: number;
  /** Per-layer color treatment, applied after the global look. */
  effect?: EffectPreset;
  /** 0..1 effect strength, optionally automated on the project clock. */
  effectAmount?: number;
  effectKeyframes?: NumberKeyframe[];
  effectStack?: EffectLayer[];
  adjustments?: ColorAdjustments;
  /** Optional project-time automation for individual color controls. */
  adjustmentKeyframes?: Partial<Record<keyof ColorAdjustments, NumberKeyframe[]>>;
  /** Normalized source crop rectangle, before destination transforms. */
  crop?: CropRect;
  /** Preserve source aspect ratio inside the destination box when set to contain. */
  fit?: "cover" | "contain";
  opacity?: number;
  rotation?: number;
  flipX?: boolean;
  flipY?: boolean;
  kind?: "image" | "video" | "shape";
  /** Built-in vector graphic rendered without an external asset. */
  shape?: "rectangle" | "circle" | "line" | "arrow" | "rounded" | "diamond" | "star" | "burst";
  shapeColor?: string;
  sourceDuration?: number;
  /** Source-media offset used when the overlay is trimmed from its head. */
  sourceStart?: number;
  anchorX?: number;
  anchorY?: number;
  keyframes?: Partial<Record<OverlayKeyframeField, NumberKeyframe[]>>;
  id: string; file: File; url: string; /** Optional preview-only proxy source. */ previewUrl?: string;
  start: number; end: number; x: number; y: number; width: number; height: number;
}

export interface Recipe {
  pieces: Piece[];
  overlays?: VisualOverlay[];
  words: Words[];
  look: string;
  /** Canvas fill used behind all visual tracks and during export. */
  background?: string;
  music: Layer[];
  voice: Layer | null;
  /** Optional parsed 3D LUT applied after the complete composition. */
  lut?: CubeLut;
}

export const SPEEDS = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 2, 3, 4];

export const WORD_SIZES = [28, 40, 56, 76];

export const WORD_COLORS = ["#FFFFFF", "#FF3D71", "#FFD166", "#4ADE80", "#60A5FA"];

export const MIN_PIECE = 0.4;

/** Check end before attempting to resume a paused media element. */
export function reachedPieceEnd(currentTime: number, start: number, end: number, ended: boolean): boolean {
  return currentTime >= end - 0.06 || (ended && currentTime > start);
}

let counter = 0;

export function newId(prefix: string) {
  counter += 1;
  return `${prefix}${counter}${Math.random().toString(36).slice(2, 7)}`;
}

export function pieceRun(piece: Piece) {
  if (piece.freeze) return Math.max(0, piece.freeze.duration);
  return Math.max(0, (piece.end - piece.start) / piece.speed);
}

/** Validate source timing before export or timeline arithmetic. */
export function validatePieceTiming(piece: Piece): void {
  if (![piece.start, piece.end, piece.speed].every(Number.isFinite) || piece.start < 0 || piece.end <= piece.start || piece.speed <= 0) {
    throw new RangeError("Piece timing is invalid.");
  }
  if (piece.freeze && (!Number.isFinite(piece.freeze.sourceTime) || !Number.isFinite(piece.freeze.duration) || piece.freeze.duration <= 0 || piece.freeze.sourceTime < piece.start || piece.freeze.sourceTime >= piece.end)) {
    throw new RangeError("Freeze timing is invalid.");
  }
}

export function runLength(pieces: Piece[]) {
  return pieces.reduce((sum, piece) => sum + pieceRun(piece), 0);
}

export function runBefore(pieces: Piece[], index: number) {
  return pieces.slice(0, index).reduce((sum, piece) => sum + pieceRun(piece), 0);
}

/** Split a selected clip at a project time, keeping its original source intact. */
export function splitPieceAt(pieces: Piece[], index: number, time: number): Piece[] | null {
  const piece = pieces[index];
  if (piece?.freeze) return null;
  if (!piece || !Number.isFinite(time) ||
      ![piece.span, piece.start, piece.end, piece.speed].every(Number.isFinite) ||
      piece.span <= 0 || piece.start < 0 || piece.end > piece.span || piece.end <= piece.start || piece.speed <= 0) return null;
  const offset = time - runBefore(pieces, index);
  if (offset < 0 || offset > pieceRun(piece)) return null;
  const point = piece.reverse ? piece.end - offset * piece.speed : piece.start + offset * piece.speed;
  if (point - piece.start < MIN_PIECE || piece.end - point < MIN_PIECE) return null;
  const next = [...pieces];
  const first = piece.reverse ? { ...piece, start: point } : { ...piece, end: point };
  const second = piece.reverse ? { ...piece, id: newId("piece"), end: point } : { ...piece, id: newId("piece"), start: point };
  next.splice(index, 1, first, second);
  return next;
}

/** Insert a two-second still-frame segment at a project-time position. */
export function freezePieceAt(pieces: Piece[], index: number, time: number, duration = 2): Piece[] | null {
  const piece = pieces[index];
  if (!piece || piece.freeze || !Number.isFinite(time) || !Number.isFinite(duration) || duration <= 0 || piece.speed <= 0) return null;
  const from = runBefore(pieces, index);
  const offset = time - from;
  const run = pieceRun(piece);
  if (offset < 0 || offset > run) return null;
  const rawSourceTime = piece.reverse
    ? piece.end - Math.min(run, Math.max(0, offset)) * piece.speed
    : piece.start + Math.min(run, Math.max(0, offset)) * piece.speed;
  const sourceTime = Math.max(piece.start, Math.min(piece.end - 0.001, rawSourceTime));
  const beforeRun = Math.min(run, Math.max(0, offset));
  const afterRun = Math.max(0, run - beforeRun);
  const beforeSource = piece.reverse ? piece.end - beforeRun * piece.speed : piece.start + beforeRun * piece.speed;
  const before = beforeRun >= MIN_PIECE ? { ...piece, end: piece.reverse ? piece.end : beforeSource, start: piece.reverse ? beforeSource : piece.start } : null;
  const after = afterRun >= MIN_PIECE ? { ...piece, id: newId("piece"), start: piece.reverse ? piece.start : sourceTime, end: piece.reverse ? sourceTime : piece.end } : null;
  const frozenStart = Math.max(0, Math.min(Math.max(0, piece.span - MIN_PIECE), sourceTime));
  const frozen: Piece = { ...piece, id: newId("freeze"), start: frozenStart, end: Math.min(piece.span, frozenStart + MIN_PIECE), speed: 1, reverse: false, muted: true, freeze: { sourceTime, duration } };
  const next = [...pieces];
  next.splice(index, 1, ...(before ? [before] : []), frozen, ...(after ? [after] : []));
  return next;
}

export function pieceAt(pieces: Piece[], at: number) {
  if (!pieces.length) return { index: 0, from: 0, offset: 0 };
  let from = 0;
  for (let index = 0; index < pieces.length; index += 1) {
    const run = pieceRun(pieces[index]);
    if (at < from + run || index === pieces.length - 1) {
      return {
        index,
        from,
        offset: Math.min(Math.max(0, at - from), Math.max(0, run - 0.001)),
      };
    }
    from += run;
  }
  return { index: 0, from: 0, offset: 0 };
}

export function frameShape(pieces: Piece[]) {
  const first = pieces.find(piece => Number.isFinite(piece.width) && Number.isFinite(piece.height) && piece.width > 0 && piece.height > 0);
  if (!first) return 16 / 9;
  return first.width / first.height;
}

export function clock(seconds: number) {
  const whole = Math.max(0, Math.floor(seconds));
  const minutes = Math.floor(whole / 60);
  const rest = whole % 60;
  return `${minutes}:${String(rest).padStart(2, "0")}`;
}

export function probePiece(file: File): Promise<Piece | null> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const element = document.createElement("video");
    let settled = false;
    const done = (piece: Piece | null) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      element.onloadedmetadata = null;
      element.onerror = null;
      // The probe element is never used for playback after metadata is read.
      // Release its decoder and keep only the blob URL on the returned piece.
      element.removeAttribute("src");
      element.load();
      if (!piece) URL.revokeObjectURL(url);
      resolve(piece);
    };
    const timer = window.setTimeout(() => done(null), 12000);
    element.preload = "metadata";
    element.muted = true;
    element.playsInline = true;
    element.onloadedmetadata = () => {
      const span = Number.isFinite(element.duration) ? element.duration : 0;
      if (!span) {
        done(null);
        return;
      }
      done({
        id: newId("piece"),
        file,
        url,
        span,
        start: 0,
        end: span,
        speed: 1,
        muted: false,
        width: element.videoWidth,
        height: element.videoHeight,
      });
    };
    element.onerror = () => done(null);
    element.src = url;
  });
}

export function recorderType(prefer: "mp4" | "webm" = "mp4") {
  if (typeof MediaRecorder === "undefined") return null;
  const mp4 = [
    "video/mp4;codecs=avc1.42E01E,mp4a.40.2",
    "video/mp4",
  ];
  const webm = ["video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm"];
  const options = prefer === "webm" ? webm : mp4;
  for (const one of options) {
    try {
      if (MediaRecorder.isTypeSupported(one)) return one;
    } catch {
      return null;
    }
  }
  return null;
}

export function editedName(name: string, type: string) {
  const bare = name.replace(/\.[^.]+$/, "") || "clip";
  return `${bare}-edit.${type.includes("mp4") ? "mp4" : "webm"}`;
}
