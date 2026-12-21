import { prepareKeyframes, type NumberKeyframe } from "./keyframes";
import { transitionMix, type TransitionKind } from "./transitions";
import { effectCss, resolveColorAdjustments } from "./renderOverlays";
import type { ChromaKeyOptions } from "./chromaKey";
import { applyChromaKey } from "./chromaKey";
import type { ColorAdjustments, EffectLayer, EffectPreset } from "./doc";
import { paintBackground } from "./background";
import { audioEnvelope } from "./audioEnvelope";

/** Project times are seconds; visual track order increases from back to front. */
export type CompositionTrackKind = "visual" | "audio";
export interface CompositionTrack {
  id: string;
  /** Optional user-facing label; rendering only relies on id/order. */
  name?: string;
  kind: CompositionTrackKind;
  order: number;
  hidden: boolean;
  muted: boolean;
  solo: boolean;
  locked: boolean;
}
export interface AnimatedNumber { value: number; keyframes?: readonly NumberKeyframe[] }
export interface CompositionTransform {
  /** Normalized canvas coordinates, center = (0.5, 0.5). */
  x: AnimatedNumber;
  y: AnimatedNumber;
  /** Relative to canvas size; rotation is in degrees. */
  width: AnimatedNumber;
  height: AnimatedNumber;
  rotation: AnimatedNumber;
  opacity: AnimatedNumber;
  flipX?: boolean;
  flipY?: boolean;
  /** Normalized source crop rectangle, applied before destination fitting. */
  crop?: { x: number; y: number; width: number; height: number };
  fit?: "cover" | "contain";
  mask?: "none" | "linear" | "rectangle" | "circle" | "ellipse" | "rounded" | "hexagon" | "diamond";
  maskProgress?: number;
  maskInvert?: boolean;
  maskFeather?: number;
  /** Canvas compositing mode for this visual layer. */
  blendMode?: GlobalCompositeOperation;
}
export interface CompositionClip {
  id: string;
  groupId?: string;
  trackId: string;
  assetId: string;
  kind: "video" | "image" | "audio" | "text";
  start: number;
  duration: number;
  sourceStart: number;
  sourceEnd: number;
  speed: number;
  /** When true, source time runs from sourceEnd back toward sourceStart. */
  reverse?: boolean;
  /** Hold this source frame for the whole clip duration. */
  freezeSourceTime?: number;
  transform: CompositionTransform;
  volume: AnimatedNumber;
  /** Optional audio envelope in project seconds. */
  fadeIn?: number;
  fadeOut?: number;
  /** Stereo pan for audio-bearing clips, -1 left through 1 right. */
  pan?: AnimatedNumber;
  text?: string;
  color?: string;
  font?: string;
  textStyle?: {
    size?: number;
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
  };
  shape?: "rectangle" | "circle" | "line" | "arrow" | "rounded" | "diamond" | "star" | "burst";
  shapeColor?: string;
  effect?: EffectPreset;
  effectAmount?: AnimatedNumber;
  effectStack?: readonly EffectLayer[];
  adjustments?: ColorAdjustments;
  /** Optional chroma matte applied to image/video sources before compositing. */
  chromaKey?: ChromaKeyOptions;
  adjustmentKeyframes?: Partial<Record<keyof ColorAdjustments, readonly NumberKeyframe[]>>;
}
export interface CompositionProject {
  width: number;
  height: number;
  background: string;
  tracks: readonly CompositionTrack[];
  clips: readonly CompositionClip[];
  transitions?: readonly CompositionTransition[];
}
/** A transition occupies an existing overlap; callers supply the actual media handles. */
export interface CompositionTransition {
  id: string;
  outgoingId: string;
  incomingId: string;
  start: number;
  duration: number;
  kind: TransitionKind;
}
export interface ResolvedCompositionClip {
  clip: CompositionClip;
  track: CompositionTrack;
  /** Project time used for clip-relative effect windows. */
  projectTime?: number;
  sourceTime: number;
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
  opacity: number;
  volume: number;
  pan?: number;
  effect?: EffectPreset;
  effectAmount?: number;
  effectStack?: readonly EffectLayer[];
  adjustments?: ColorAdjustments;
  transitionOverlay?: { opacity: number; color: string };
  transitionOffsetX?: number;
  transitionOffsetY?: number;
  transitionScale?: number;
  transitionRotation?: number;
  transitionBlur?: number;
  transitionWipeProgress?: number;
}
export interface CompositionFrame { visuals: ResolvedCompositionClip[]; audio: ResolvedCompositionClip[] }

function sourceSize(image: CanvasImageSource): { width: number; height: number } {
  const value = image as CanvasImageSource & { width?: number; height?: number; naturalWidth?: number; naturalHeight?: number; videoWidth?: number; videoHeight?: number; displayWidth?: number; displayHeight?: number };
  return {
    width: Number(value.displayWidth ?? value.videoWidth ?? value.naturalWidth ?? value.width ?? 0),
    height: Number(value.displayHeight ?? value.videoHeight ?? value.naturalHeight ?? value.height ?? 0),
  };
}

function cropRect(crop: CompositionTransform["crop"]): { x: number; y: number; width: number; height: number } {
  const value: NonNullable<CompositionTransform["crop"]> = crop ?? { x: 0, y: 0, width: 1, height: 1 };
  const x = Math.max(0, Math.min(0.999, Number.isFinite(value.x) ? value.x : 0));
  const y = Math.max(0, Math.min(0.999, Number.isFinite(value.y) ? value.y : 0));
  return {
    x, y,
    width: Math.max(0.001, Math.min(1 - x, Number.isFinite(value.width) ? value.width : 1)),
    height: Math.max(0.001, Math.min(1 - y, Number.isFinite(value.height) ? value.height : 1)),
  };
}

function number(value: number, name: string) {
  if (!Number.isFinite(value)) throw new RangeError(`${name} must be finite.`);
}

/** Returns source time for an active clip; end boundaries are exclusive. */
export function sourceTimeAt(clip: CompositionClip, time: number): number | null {
  number(time, "Project time");
  // `sourceTimeAt` is also used directly by timeline/thumbnail consumers,
  // before a snapshot necessarily goes through `prepareComposition`. Fail
  // closed here as well so a malformed persisted clip can never leak NaN or
  // an out-of-range source timestamp into a media seek.
  for (const [name, value] of Object.entries({
    start: clip.start,
    duration: clip.duration,
    sourceStart: clip.sourceStart,
    sourceEnd: clip.sourceEnd,
    speed: clip.speed,
  })) number(value, name);
  if (clip.start < 0 || clip.duration <= 0 || clip.sourceStart < 0 || clip.sourceEnd <= clip.sourceStart || clip.speed <= 0) {
    throw new RangeError("Clip timing is invalid.");
  }
  if (clip.kind !== "text" && clip.freezeSourceTime == null && clip.duration * clip.speed > clip.sourceEnd - clip.sourceStart + 1e-7) {
    throw new RangeError("Clip exceeds its source range.");
  }
  if (clip.freezeSourceTime != null) {
    number(clip.freezeSourceTime, "Freeze source time");
    if (clip.freezeSourceTime < clip.sourceStart || clip.freezeSourceTime >= clip.sourceEnd) {
      throw new RangeError("Freeze source time must stay within the clip source range.");
    }
  }
  if (time < clip.start || time >= clip.start + clip.duration) return null;
  if (clip.freezeSourceTime != null) return clip.freezeSourceTime;
  const elapsed = (time - clip.start) * clip.speed;
  return clip.reverse
    ? Math.max(clip.sourceStart, clip.sourceEnd - elapsed)
    : Math.min(clip.sourceEnd, clip.sourceStart + elapsed);
}

/** Compile immutable project snapshots once, then evaluate for preview and export. */
export function prepareComposition(project: CompositionProject): (time: number) => CompositionFrame {
  if (!Number.isInteger(project.width) || project.width < 1 || !Number.isInteger(project.height) || project.height < 1) throw new RangeError("Canvas size must be positive integers.");
  const tracks = new Map<string, CompositionTrack>();
  const trackOrders = new Set<number>();
  for (const track of project.tracks) {
    if (typeof track.id !== "string" || !track.id.trim() || tracks.has(track.id)) throw new Error("Track IDs must be unique and non-empty.");
    number(track.order, "Track order");
    if (!Number.isInteger(track.order) || track.order < 0 || trackOrders.has(track.order)) throw new RangeError("Track orders must be unique non-negative integers.");
    trackOrders.add(track.order);
    tracks.set(track.id, { ...track });
  }
  const ids = new Set<string>();
  const compiled = project.clips.map((input, sequence) => {
    if (typeof input.id !== "string" || !input.id.trim() || typeof input.trackId !== "string" || !input.trackId.trim() || typeof input.assetId !== "string" || !input.assetId.trim() || ids.has(input.id)) throw new Error("Clip IDs and references must be non-empty.");
    ids.add(input.id);
    const track = tracks.get(input.trackId);
    if (!track) throw new Error(`Unknown track: ${input.trackId}`);
    if ((input.kind === "audio") !== (track.kind === "audio")) throw new Error("Clip and track kinds are incompatible.");
    const clip = { ...input };
    for (const [name, value] of Object.entries({ start: clip.start, duration: clip.duration, sourceStart: clip.sourceStart, sourceEnd: clip.sourceEnd, speed: clip.speed })) number(value, name);
    for (const [name, value] of Object.entries({ fadeIn: clip.fadeIn ?? 0, fadeOut: clip.fadeOut ?? 0 })) {
      number(value, name);
      if (value < 0) throw new RangeError(`${name} must not be negative.`);
    }
    for (const layer of clip.effectStack ?? []) {
      number(layer.amount, "Effect amount");
      const start = layer.start ?? 0;
      const end = layer.end ?? 1;
      number(start, "Effect start");
      number(end, "Effect end");
      if (layer.amount < 0 || layer.amount > 1 || start < 0 || end > 1 || end <= start) throw new RangeError("Effect stack timing or amount is invalid.");
    }
    if (clip.freezeSourceTime != null) {
      number(clip.freezeSourceTime, "Freeze source time");
      if (clip.freezeSourceTime < clip.sourceStart || clip.freezeSourceTime >= clip.sourceEnd) {
        throw new RangeError("Freeze source time must stay within the clip source range.");
      }
    }
    if (clip.start < 0 || clip.duration <= 0 || clip.sourceStart < 0 || clip.sourceEnd <= clip.sourceStart || clip.speed <= 0) throw new RangeError("Clip timing is invalid.");
    if ((clip.kind === "video" || clip.kind === "audio") && clip.freezeSourceTime == null && clip.duration * clip.speed > clip.sourceEnd - clip.sourceStart + 1e-7) throw new RangeError("Clip exceeds its source range.");
    const evaluator = (property: AnimatedNumber) => prepareKeyframes(property.keyframes ?? [], property.value);
    const pan = clip.pan ? evaluator(clip.pan) : () => 0;
    // Compile every normalized animated property up front. This keeps malformed
    // StudioProject snapshots from failing only after the first rendered frame.
    const effectAmount = clip.effectAmount ? evaluator(clip.effectAmount) : () => 1;
    const volume = evaluator(clip.volume);
    const envelope = audioEnvelope(clip.duration, 1, clip.fadeIn ?? 0, clip.fadeOut ?? 0);
    return { clip, track, sequence, x: evaluator(clip.transform.x), y: evaluator(clip.transform.y), width: evaluator(clip.transform.width), height: evaluator(clip.transform.height), rotation: evaluator(clip.transform.rotation), opacity: evaluator(clip.transform.opacity), effectAmount, volume: (time: number) => volume(time) * envelope.valueAt(time - clip.start), pan };
  });
  // A visual track may carry the original audio of a video clip as well.
  const solo = [...tracks.values()].some(track => track.solo && !track.muted);
  const transitionIds = new Set<string>();
  const transitions = (project.transitions ?? []).map(transition => {
    if (!transition || typeof transition.id !== "string" || typeof transition.outgoingId !== "string" || typeof transition.incomingId !== "string" || !transition.id.trim() || !transition.outgoingId.trim() || !transition.incomingId.trim() || transitionIds.has(transition.id)) throw new Error("Transition IDs must be unique and non-empty.");
    transitionIds.add(transition.id);
    number(transition.start, "Transition start");
    number(transition.duration, "Transition duration");
    if (transition.start < 0 || transition.duration <= 0) throw new RangeError("Transition timing is invalid.");
    const outgoing = compiled.find(item => item.clip.id === transition.outgoingId);
    const incoming = compiled.find(item => item.clip.id === transition.incomingId);
    if (!outgoing || !incoming || outgoing === incoming || outgoing.track.kind !== "visual" || outgoing.track.id !== incoming.track.id) throw new Error("Transition requires two visual clips on the same track.");
    // Transition direction is temporal, not an accident of the serialized
    // clip-array order. Draft migration, track moves and cross-tab restores
    // can reorder clips while preserving their project start times. Use the
    // same deterministic start/ID ordering as the timeline authoring path so
    // a valid persisted transition is not rejected during export/preview.
    // Equal-start clips have no temporal ordering to infer; retain the
    // persisted endpoint direction for that legitimate overlap case.
    const outgoingFirst = outgoing.clip.start <= incoming.clip.start;
    if (!outgoingFirst) throw new Error("Incoming transition clip must follow the outgoing clip in project time.");
    const end = transition.start + transition.duration;
    if (transition.start < Math.max(outgoing.clip.start, incoming.clip.start) || end > Math.min(outgoing.clip.start + outgoing.clip.duration, incoming.clip.start + incoming.clip.duration) + 1e-7) throw new RangeError("Transition must fit within both clips' timeline overlap.");
    if (compiled.some(item => item.track.id === outgoing.track.id && item !== outgoing && item !== incoming && item.clip.start < end && transition.start < item.clip.start + item.clip.duration)) throw new Error("Transitions cannot overlap a third clip on the same track.");
    transitionMix(transition.kind, 0);
    return { ...transition };
  });
  for (let i = 0; i < transitions.length; i++) for (let j = i + 1; j < transitions.length; j++) {
    const a = transitions[i], b = transitions[j];
    const shared = [a.outgoingId, a.incomingId].some(id => id === b.outgoingId || id === b.incomingId);
    if (shared && a.start < b.start + b.duration && b.start < a.start + a.duration) throw new Error("A clip cannot participate in simultaneous transitions.");
  }
  return (time: number) => {
    number(time, "Project time");
    const visuals: (ResolvedCompositionClip & { sequence: number })[] = [];
    const audio: (ResolvedCompositionClip & { sequence: number })[] = [];
    for (const item of compiled) {
      const sourceTime = sourceTimeAt(item.clip, time);
      if (sourceTime === null) continue;
      const normalizedEffectAmount = Math.max(0, Math.min(1, item.effectAmount(time)));
      const zoom = item.clip.effect === "zoom" ? 1 + 0.2 * normalizedEffectAmount : 1;
      const resolved = { clip: item.clip, track: item.track, projectTime: time, sourceTime, x: item.x(time), y: item.y(time), width: item.width(time) * zoom, height: item.height(time) * zoom, rotation: item.rotation(time), opacity: Math.max(0, Math.min(1, item.opacity(time))) * (item.clip.effect === "fade" ? 1 - normalizedEffectAmount : 1), volume: Math.max(0, item.volume(time)), pan: Math.max(-1, Math.min(1, item.pan(time))), effect: item.clip.effect, effectAmount: normalizedEffectAmount, effectStack: item.clip.effectStack, adjustments: resolveColorAdjustments(item.clip.adjustments, item.clip.adjustmentKeyframes, time), sequence: item.sequence };
      if (item.track.kind === "visual" && !item.track.hidden) visuals.push(resolved);
      if ((item.clip.kind === "video" || item.clip.kind === "audio") && !item.track.muted && (!solo || item.track.solo)) audio.push({ ...resolved });
    }
    const order = (a: typeof visuals[number], b: typeof visuals[number]) => a.track.order - b.track.order || a.sequence - b.sequence;
    visuals.sort(order);
    audio.sort(order);
    for (const transition of transitions) {
      if (time < transition.start || time >= transition.start + transition.duration) continue;
      const outgoing = visuals.find(layer => layer.clip.id === transition.outgoingId);
      const incoming = visuals.find(layer => layer.clip.id === transition.incomingId);
      if (!outgoing || !incoming) continue;
      const mix = transitionMix(transition.kind, (time - transition.start) / transition.duration);
      outgoing.opacity *= mix.outgoing;
      incoming.opacity *= mix.incoming;
      const progress = Math.max(0, Math.min(1, (time - transition.start) / transition.duration));
      if (transition.kind === "slide-left") { incoming.transitionOffsetX = 1 - progress; outgoing.transitionOffsetX = -progress; }
      if (transition.kind === "slide-right") { incoming.transitionOffsetX = -1 + progress; outgoing.transitionOffsetX = progress; }
      if (transition.kind === "slide-up") { incoming.transitionOffsetY = 1 - progress; outgoing.transitionOffsetY = -progress; }
      if (transition.kind === "slide-down") { incoming.transitionOffsetY = -1 + progress; outgoing.transitionOffsetY = progress; }
      if (transition.kind === "zoom-in") { incoming.transitionScale = 0.8 + 0.2 * progress; }
      if (transition.kind === "zoom-out") { outgoing.transitionScale = 1 - 0.2 * progress; incoming.transitionScale = 0.8 + 0.2 * progress; }
      if (transition.kind === "push") { incoming.transitionOffsetX = 1 - progress; outgoing.transitionOffsetX = -progress; }
      if (transition.kind === "spin") { outgoing.transitionRotation = -180 * progress; incoming.transitionRotation = 180 * (1 - progress); }
      if (transition.kind === "blur") { const blur = 12 * (1 - Math.abs(2 * progress - 1)); outgoing.transitionBlur = blur; incoming.transitionBlur = blur; }
      if (transition.kind === "wipe") incoming.transitionWipeProgress = progress;
      if (mix.overlay) incoming.transitionOverlay = { opacity: mix.overlay, color: mix.overlayColor };
    }
    return { visuals, audio };
  };
}

/** Sources must already be decoded/seeked to the requested sourceTime. */
export function renderCompositionFrame(
  context: CanvasRenderingContext2D,
  project: Pick<CompositionProject, "width" | "height" | "background">,
  frame: CompositionFrame,
  source: (clip: ResolvedCompositionClip) => CanvasImageSource | null,
  options: { paintBackground?: boolean } = {},
): void {
  const { width, height } = project;
  context.save();
  try {
  context.globalAlpha = 1;
  if (options.paintBackground !== false) paintBackground(context, project.background, width, height);
  if (options.paintBackground !== false && project.background === "blur-video") {
    const first = frame.visuals.find(layer => layer.clip.kind === "video" || layer.clip.kind === "image");
    const image = first ? source(first) : null;
    if (image) {
      context.save();
      context.filter = "blur(28px)";
      context.globalAlpha = 0.58;
      context.drawImage(image, 0, 0, width, height);
      context.restore();
    }
  }
  for (const layer of frame.visuals) {
    if (layer.width > 0 && layer.height > 0 && layer.opacity > 0) {
    context.save();
    try {
      context.globalAlpha = layer.opacity;
      context.globalCompositeOperation = layer.clip.transform.blendMode ?? "source-over";
      const clipFraction = layer.clip.duration > 0 ? Math.max(0, Math.min(1, ((layer.projectTime ?? layer.clip.start) - layer.clip.start) / layer.clip.duration)) : 0;
      const effectFilter = [effectCss(layer.effect ?? "none", layer.effectAmount ?? 1, layer.adjustments), ...(layer.effectStack ?? []).filter(effect => effect.enabled !== false && clipFraction >= (effect.start ?? 0) && clipFraction <= (effect.end ?? 1)).map(effect => effectCss(effect.effect, effect.amount))].filter(Boolean).join(" ");
      context.filter = [effectFilter, layer.transitionBlur ? `blur(${layer.transitionBlur}px)` : ""].filter(Boolean).join(" ") || "none";
      context.translate((layer.x + (layer.transitionOffsetX ?? 0)) * width, (layer.y + (layer.transitionOffsetY ?? 0)) * height);
      context.rotate((layer.rotation + (layer.transitionRotation ?? 0)) * Math.PI / 180);
      if (typeof context.scale === "function") context.scale((layer.clip.transform.flipX ? -1 : 1) * (layer.transitionScale ?? 1), (layer.clip.transform.flipY ? -1 : 1) * (layer.transitionScale ?? 1));
      let w = layer.width * width, h = layer.height * height;
      const mask = layer.clip.transform.mask;
      if (mask === "linear" && typeof context.rect === "function") {
        const progress = Math.max(0, Math.min(1, layer.clip.transform.maskProgress ?? 0.5));
        const inverted = layer.clip.transform.maskInvert ?? false;
        context.beginPath();
        context.rect(inverted ? (-w / 2 + w * progress) : -w / 2, -h / 2, w * (inverted ? 1 - progress : progress), h);
        context.clip();
      } else if ((mask === "rectangle" || mask === "circle" || mask === "ellipse" || mask === "rounded" || mask === "hexagon" || mask === "diamond") && typeof context.rect === "function") {
        context.beginPath();
        if (mask === "rectangle") context.rect(-w / 2, -h / 2, w, h);
        else if ((mask === "circle" || mask === "ellipse") && typeof context.ellipse === "function") context.ellipse(0, 0, Math.abs(w) / 2, Math.abs(h) / 2, 0, 0, Math.PI * 2);
        else if (mask === "rounded" && typeof context.roundRect === "function") context.roundRect(-w / 2, -h / 2, w, h, Math.min(Math.abs(w), Math.abs(h)) * 0.16);
        else if (mask === "hexagon" || mask === "diamond") {
          const points = mask === "diamond" ? 4 : 6;
          for (let index = 0; index < points; index += 1) {
            const angle = -Math.PI / 2 + (index * Math.PI * 2) / points;
            const px = Math.cos(angle) * Math.abs(w) / 2;
            const py = Math.sin(angle) * Math.abs(h) / 2;
            if (index === 0) context.moveTo(px, py); else context.lineTo(px, py);
          }
          context.closePath();
        }
        context.clip();
      }
      const feather = Math.max(0, Math.min(24, layer.clip.transform.maskFeather ?? 0));
      if (feather > 0) context.filter = [context.filter === "none" ? "" : context.filter, `blur(${feather}px)`].filter(Boolean).join(" ");
      if (layer.transitionWipeProgress != null && typeof context.rect === "function") {
        const progress = Math.max(0, Math.min(1, layer.transitionWipeProgress));
        context.beginPath();
        context.rect(-w / 2, -h / 2, w * progress, h);
        context.clip();
      }
      if (layer.clip.kind === "text") {
        const style = layer.clip.textStyle;
        const size = Math.max(1, style?.size ?? 40);
        context.fillStyle = layer.clip.color || "#fff";
        context.font = `${style?.italic ? "italic " : ""}${style?.fontWeight ?? 700} ${size}px ${style?.font ?? layer.clip.font ?? "sans-serif"}`;
        context.textAlign = style?.align ?? "center";
        context.textBaseline = "middle";
        context.shadowColor = style?.shadowColor ?? "transparent";
        context.shadowBlur = style?.shadowBlur ?? 0;
        const lines = (layer.clip.text ?? "").split(/\r?\n/);
        const lineHeight = size * (style?.lineSpacing ?? 1.2);
        const align = style?.align ?? "center";
        lines.forEach((line, index) => {
          const y = (index - (lines.length - 1) / 2) * lineHeight;
          const spacing = style?.letterSpacing ?? 0;
          const measured = Math.min(w * 0.9, context.measureText(line).width + Math.max(0, [...line].length - 1) * Math.max(0, spacing));
          if (style?.background) {
            context.save();
            context.fillStyle = style.background;
            const left = align === "left" ? 0 : align === "right" ? -measured : -measured / 2;
            context.fillRect(left - 8, y - lineHeight / 2, measured + 16, lineHeight);
            context.restore();
          }
          if (style?.strokeColor && (style.strokeWidth ?? 0) > 0) {
            context.strokeStyle = style.strokeColor;
            context.lineWidth = style.strokeWidth ?? 1;
            context.strokeText(line, 0, y, w * 0.9);
          }
          context.fillStyle = layer.clip.color || "#fff";
          if (!spacing) context.fillText(line, 0, y, w * 0.9);
          else {
            const glyphs = [...line];
            const total = glyphs.reduce((sum, glyph) => sum + context.measureText(glyph).width, 0) + Math.max(0, glyphs.length - 1) * spacing;
            let cursor = align === "left" ? 0 : align === "right" ? -total : -total / 2;
            for (const glyph of glyphs) { context.fillText(glyph, cursor, y); cursor += context.measureText(glyph).width + spacing; }
          }
          if (style?.underline) {
            const left = align === "left" ? 0 : align === "right" ? -measured : -measured / 2;
            context.fillRect(left, y + lineHeight * 0.32, measured, Math.max(1, lineHeight * 0.06));
          }
        });
      } else if (layer.clip.shape) {
        const color = layer.clip.shapeColor ?? "#ec4899";
        context.fillStyle = color;
        context.strokeStyle = color;
        context.lineWidth = Math.max(1, Math.min(24, Math.abs(w) * 0.04));
        if (layer.clip.shape === "circle" && typeof context.ellipse === "function") {
          context.beginPath();
          context.ellipse(0, 0, Math.abs(w) / 2, Math.abs(h) / 2, 0, 0, Math.PI * 2);
          context.fill();
        } else if (layer.clip.shape === "line" || layer.clip.shape === "arrow") {
          context.beginPath();
          context.moveTo(-w / 2, 0);
          context.lineTo(w / 2, 0);
          context.stroke();
          if (layer.clip.shape === "arrow") {
            const head = Math.max(6, Math.min(32, Math.abs(w) * 0.16));
            context.beginPath();
            context.moveTo(w / 2, 0);
            context.lineTo(w / 2 - head, -head / 2);
            context.lineTo(w / 2 - head, head / 2);
            context.closePath();
            context.fill();
          }
        } else if (layer.clip.shape === "rounded" && typeof context.roundRect === "function") {
          context.beginPath();
          context.roundRect(-w / 2, -h / 2, w, h, Math.min(Math.abs(w), Math.abs(h)) * 0.16);
          context.fill();
        } else if (layer.clip.shape === "diamond" || layer.clip.shape === "star" || layer.clip.shape === "burst") {
          const points = layer.clip.shape === "diamond" ? 4 : layer.clip.shape === "star" ? 10 : 16;
          context.beginPath();
          for (let index = 0; index < points; index += 1) {
            const angle = -Math.PI / 2 + (index * Math.PI * 2) / points;
            const radius = layer.clip.shape === "star" && index % 2 === 1 ? 0.46 : layer.clip.shape === "burst" && index % 2 === 1 ? 0.72 : 1;
            const px = Math.cos(angle) * Math.abs(w) / 2 * radius;
            const py = Math.sin(angle) * Math.abs(h) / 2 * radius;
            if (index === 0) context.moveTo(px, py); else context.lineTo(px, py);
          }
          context.closePath();
          context.fill();
        } else context.fillRect(-w / 2, -h / 2, w, h);
      } else {
        const image = source(layer);
        if (image) {
          const crop = cropRect(layer.clip.transform.crop);
          const dimensions = sourceSize(image);
          if (layer.clip.transform.fit === "contain" && dimensions.width > 0 && dimensions.height > 0) {
            const sourceAspect = dimensions.width * crop.width / Math.max(0.001, dimensions.height * crop.height);
            const boxAspect = w / Math.max(0.001, h);
            if (sourceAspect > boxAspect) h = w / sourceAspect; else w = h * sourceAspect;
          }
          const drawSource = (target: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D) => {
            if (dimensions.width > 0 && dimensions.height > 0 && (crop.x || crop.y || crop.width !== 1 || crop.height !== 1)) target.drawImage(image, crop.x * dimensions.width, crop.y * dimensions.height, crop.width * dimensions.width, crop.height * dimensions.height, -w / 2, -h / 2, w, h);
            else target.drawImage(image, -w / 2, -h / 2, w, h);
          };
          if (layer.clip.chromaKey && dimensions.width > 0 && dimensions.height > 0) {
            const keyWidth = Math.max(1, Math.round(Math.abs(w))), keyHeight = Math.max(1, Math.round(Math.abs(h)));
            const Offscreen = (globalThis as { OffscreenCanvas?: typeof OffscreenCanvas }).OffscreenCanvas;
            const scratch = Offscreen ? new Offscreen(keyWidth, keyHeight) : (context.canvas.ownerDocument?.createElement("canvas") ?? null);
            if (scratch) {
              scratch.width = keyWidth; scratch.height = keyHeight;
              const target = scratch.getContext("2d");
              if (target && "getImageData" in target) {
                target.setTransform(1, 0, 0, 1, 0, 0);
                target.clearRect(0, 0, keyWidth, keyHeight);
                target.translate(keyWidth / 2, keyHeight / 2);
                drawSource(target);
                const pixels = target.getImageData(0, 0, keyWidth, keyHeight);
                applyChromaKey(pixels.data, layer.clip.chromaKey);
                target.putImageData(pixels, 0, 0);
                context.drawImage(scratch as CanvasImageSource, -w / 2, -h / 2, w, h);
              } else drawSource(context);
            } else drawSource(context);
          } else drawSource(context);
        }
      }
    } finally { context.filter = "none"; context.restore(); }
    }
    if (layer.transitionOverlay) {
      context.save();
      try {
        context.globalAlpha = layer.transitionOverlay.opacity;
        context.fillStyle = layer.transitionOverlay.color;
        context.fillRect(0, 0, width, height);
      } finally { context.restore(); }
    }
  }
  } finally { context.restore(); }
}
