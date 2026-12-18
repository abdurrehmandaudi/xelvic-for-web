import type { ColorAdjustments, CropRect, EffectPreset, VisualOverlay } from "./doc";
import { prepareKeyframes, type NumberKeyframe } from "./keyframes";
import { applyChromaKey } from "./chromaKey";

export const effectCssFor: Record<EffectPreset, string> = {
  none: "",
  brighten: "brightness(1.15)",
  contrast: "contrast(1.2)",
  grayscale: "grayscale(1)",
  sepia: "sepia(0.8)",
  saturate: "saturate(1.6)",
  blur: "blur(8px)",
  sharpen: "contrast(1.4) saturate(1.2)",
  sharpness: "contrast(1.3) saturate(1.15)",
  exposure: "brightness(1.4)",
  temperature: "sepia(0.25) saturate(1.25)",
  hue: "hue-rotate(45deg)",
  highlights: "brightness(1.1) contrast(0.9)",
  shadows: "brightness(0.9) contrast(0.9)",
  gamma: "brightness(1.3)",
  fade: "",
  zoom: "",
  mirror: "",
  glow: "drop-shadow(0 0 12px rgba(255,255,255,0.75))",
  pixelation: "contrast(1.15) saturate(1.1)",
  mosaic: "blur(1px) contrast(1.25) saturate(1.15)",
  noise: "contrast(1.2) brightness(1.02)",
  "film-grain": "contrast(1.18) saturate(0.9) sepia(0.05)",
  "rgb-split": "saturate(1.35) hue-rotate(2deg)",
  glitch: "contrast(1.35) saturate(1.5) hue-rotate(8deg)",
  "light-leak": "brightness(1.12) sepia(0.18) saturate(1.35)",
  "chromatic-aberration": "saturate(1.3) hue-rotate(4deg)",
};

/** Resolve each color-control automation lane at a project time. */
export function resolveColorAdjustments(adjustments?: ColorAdjustments, keyframes?: Partial<Record<keyof ColorAdjustments, readonly NumberKeyframe[]>>, time = 0): ColorAdjustments | undefined {
  if (!adjustments && !keyframes) return undefined;
  const result: ColorAdjustments = { ...(adjustments ?? {}) };
  for (const field of Object.keys(keyframes ?? {}) as (keyof ColorAdjustments)[]) {
    const frames = keyframes?.[field] ?? [];
    if (frames.length) result[field] = prepareKeyframes(frames, adjustments?.[field] ?? 0)(time);
  }
  return result;
}

/** Build a filter from a normalized effect amount while preserving legacy defaults. */
export function effectCss(effect: EffectPreset, amount = 1, adjustments?: ColorAdjustments): string {
  const intensity = Math.max(0, Math.min(1, Number.isFinite(amount) ? amount : 1));
  const correction: string[] = [];
  if (adjustments) {
    const bounded = (value: number | undefined, min = -1, max = 1) => Math.max(min, Math.min(max, Number.isFinite(value) ? value! : 0));
    const add = (value: number, neutral: number, css: string) => { if (Math.abs(value - neutral) > 0.0001) correction.push(css); };
    const brightness = bounded(adjustments.brightness); add(brightness, 0, `brightness(${1 + brightness})`);
    const contrast = bounded(adjustments.contrast); add(contrast, 0, `contrast(${1 + contrast})`);
    const saturation = bounded(adjustments.saturation); add(saturation, 0, `saturate(${1 + saturation})`);
    const hue = Math.max(-180, Math.min(180, Number.isFinite(adjustments.hue) ? adjustments.hue! : 0)); add(hue, 0, `hue-rotate(${hue}deg)`);
    const exposure = bounded(adjustments.exposure); add(exposure, 0, `brightness(${Math.pow(2, exposure)})`);
    const temperature = bounded(adjustments.temperature); add(temperature, 0, `sepia(${Math.abs(temperature) * 0.35}) saturate(${1 + Math.abs(temperature) * 0.15})`);
    const tint = bounded(adjustments.tint); add(tint, 0, `hue-rotate(${tint * -18}deg)`);
    const highlights = bounded(adjustments.highlights); add(highlights, 0, `brightness(${1 + highlights * 0.08})`);
    const shadows = bounded(adjustments.shadows); add(shadows, 0, `brightness(${1 + shadows * 0.12})`);
    const sharpness = Math.max(0, Math.min(1, Number.isFinite(adjustments.sharpness) ? adjustments.sharpness! : 0)); add(sharpness, 0, `contrast(${1 + sharpness * 0.35}) saturate(${1 + sharpness * 0.08})`);
    const fade = Math.max(0, Math.min(1, Number.isFinite(adjustments.fade) ? adjustments.fade! : 0)); add(fade, 0, `contrast(${1 - fade * 0.35}) saturate(${1 - fade * 0.2})`);
    const vignette = Math.max(0, Math.min(1, Number.isFinite(adjustments.vignette) ? adjustments.vignette! : 0)); add(vignette, 0, `contrast(${1 + vignette * 0.12})`);
    const grain = Math.max(0, Math.min(1, Number.isFinite(adjustments.grain) ? adjustments.grain! : 0)); add(grain, 0, `contrast(${1 + grain * 0.08})`);
    const gamma = bounded(adjustments.gamma); add(gamma, 0, `brightness(${1 + gamma * 0.2})`);
  }
  const prefix = correction.join(" ");
  const withCorrection = (value: string) => [prefix, value].filter(Boolean).join(" ");
  if (effect === "none" || effect === "fade" || effect === "zoom" || effect === "mirror" || intensity <= 0) return prefix;
  if (effect === "brighten") return withCorrection(`brightness(${1 + 0.15 * intensity})`);
  if (effect === "contrast") return withCorrection(`contrast(${1 + 0.2 * intensity})`);
  if (effect === "grayscale") return withCorrection(`grayscale(${intensity})`);
  if (effect === "sepia") return withCorrection(`sepia(${0.8 * intensity})`);
  if (effect === "blur") return withCorrection(`blur(${8 * intensity}px)`);
  if (effect === "sharpen") return withCorrection(`contrast(${1 + 0.4 * intensity}) saturate(${1 + 0.2 * intensity})`);
  if (effect === "sharpness") return withCorrection(`contrast(${1 + 0.3 * intensity}) saturate(${1 + 0.15 * intensity})`);
  if (effect === "exposure") return withCorrection(`brightness(${1 + 0.4 * intensity})`);
  if (effect === "temperature") return withCorrection(`sepia(${0.25 * intensity}) saturate(${1 + 0.25 * intensity})`);
  if (effect === "hue") return withCorrection(`hue-rotate(${45 * intensity}deg)`);
  if (effect === "glow") return withCorrection(`drop-shadow(0 0 ${12 * intensity}px rgba(255,255,255,${0.75 * intensity}))`);
  if (effect === "pixelation") return withCorrection(`contrast(${1 + 0.15 * intensity}) saturate(${1 + 0.1 * intensity})`);
  if (effect === "mosaic") return withCorrection(`blur(${1 * intensity}px) contrast(${1 + 0.25 * intensity}) saturate(${1 + 0.15 * intensity})`);
  if (effect === "noise") return withCorrection(`contrast(${1 + 0.2 * intensity}) brightness(${1 + 0.02 * intensity})`);
  if (effect === "film-grain") return withCorrection(`contrast(${1 + 0.18 * intensity}) saturate(${1 - 0.1 * intensity}) sepia(${0.05 * intensity})`);
  if (effect === "rgb-split") return withCorrection(`saturate(${1 + 0.35 * intensity}) hue-rotate(${2 * intensity}deg)`);
  if (effect === "glitch") return withCorrection(`contrast(${1 + 0.35 * intensity}) saturate(${1 + 0.5 * intensity}) hue-rotate(${8 * intensity}deg)`);
  if (effect === "light-leak") return withCorrection(`brightness(${1 + 0.12 * intensity}) sepia(${0.18 * intensity}) saturate(${1 + 0.35 * intensity})`);
  if (effect === "chromatic-aberration") return withCorrection(`saturate(${1 + 0.3 * intensity}) hue-rotate(${4 * intensity}deg)`);
  if (effect === "highlights") return withCorrection(`brightness(${1 + 0.1 * intensity}) contrast(${1 - 0.1 * intensity})`);
  if (effect === "shadows") return withCorrection(`brightness(${1 - 0.1 * intensity}) contrast(${1 - 0.1 * intensity})`);
  if (effect === "gamma") return withCorrection(`brightness(${1 + 0.3 * intensity})`);
  return withCorrection(`saturate(${1 + 0.6 * intensity})`);
}

export function normalizeCrop(crop?: CropRect): CropRect {
  if (!crop) return { x: 0, y: 0, width: 1, height: 1 };
  const x = Math.max(0, Math.min(0.999, Number.isFinite(crop.x) ? crop.x : 0));
  const y = Math.max(0, Math.min(0.999, Number.isFinite(crop.y) ? crop.y : 0));
  const width = Math.max(0.001, Math.min(1 - x, Number.isFinite(crop.width) ? crop.width : 1));
  const height = Math.max(0.001, Math.min(1 - y, Number.isFinite(crop.height) ? crop.height : 1));
  return { x, y, width, height };
}

const COMPOSITE_MODES: readonly GlobalCompositeOperation[] = ["source-over", "source-in", "source-out", "source-atop", "destination-over", "destination-in", "destination-out", "destination-atop", "lighter", "copy", "xor", "multiply", "screen", "overlay", "darken", "lighten", "color-dodge", "color-burn", "hard-light", "soft-light", "difference", "exclusion", "hue", "saturation", "color", "luminosity"];

/** Persisted drafts may contain an unsupported blend-mode string; fail closed. */
export function normalizeBlendMode(mode?: GlobalCompositeOperation): GlobalCompositeOperation {
  return mode && COMPOSITE_MODES.includes(mode) ? mode : "source-over";
}

/** Draw image layers in list order between video and text. Coordinates are normalized. */
export function renderOverlayFrame(context: CanvasRenderingContext2D, overlay: VisualOverlay, time: number, width: number, height: number, draw: (x: number, y: number, width: number, height: number, crop: CropRect) => void, opacityMultiplier = 1) {
  const value = (field: "x" | "y" | "width" | "height" | "rotation" | "opacity", base: number) => prepareKeyframes(overlay.keyframes?.[field] ?? [], base)(time);
  context.save();
  try {
    context.globalCompositeOperation = normalizeBlendMode(overlay.blendMode);
    const effectAmount = prepareKeyframes(overlay.effectKeyframes ?? [], overlay.effectAmount ?? 1)(time);
    const clipFraction = overlay.end > overlay.start ? Math.max(0, Math.min(1, (time - overlay.start) / (overlay.end - overlay.start))) : 0;
    const effect = [effectCss(overlay.effect ?? "none", effectAmount, resolveColorAdjustments(overlay.adjustments, overlay.adjustmentKeyframes, time)), ...(overlay.effectStack ?? []).filter(item => item.enabled !== false && clipFraction >= (item.start ?? 0) && clipFraction <= (item.end ?? 1)).map(item => effectCss(item.effect, item.amount))].filter(Boolean).join(" ");
    if (effect) context.filter = [context.filter === "none" ? "" : context.filter, effect].filter(Boolean).join(" ");
    const fadeMultiplier = overlay.effect === "fade" ? 1 - Math.max(0, Math.min(1, effectAmount)) : 1;
    context.globalAlpha *= Math.max(0, Math.min(1, value("opacity", overlay.opacity ?? 1))) * fadeMultiplier * Math.max(0, Math.min(1, opacityMultiplier));
    const x = value("x", overlay.x) * width, y = value("y", overlay.y) * height, w = value("width", overlay.width) * width, h = value("height", overlay.height) * height;
    const anchorX = Math.max(0, Math.min(1, overlay.anchorX ?? 0.5)), anchorY = Math.max(0, Math.min(1, overlay.anchorY ?? 0.5));
    context.translate(x + w * anchorX, y + h * anchorY);
    context.rotate((value("rotation", overlay.rotation ?? 0) * Math.PI) / 180);
    const effectScale = overlay.effect === "zoom" ? 1 + 0.2 * Math.max(0, Math.min(1, effectAmount)) : 1;
    const effectMirror = overlay.effect === "mirror";
    context.scale((overlay.flipX ? -1 : 1) * (effectMirror ? -1 : 1) * effectScale, (overlay.flipY ? -1 : 1) * effectScale);
    if (overlay.mask === "rectangle") {
      context.beginPath();
      context.rect(-w * anchorX, -h * anchorY, w, h);
      context.clip();
    } else if (overlay.mask === "linear") {
      const progress = Math.max(0, Math.min(1, Number.isFinite(overlay.maskProgress ?? 0.5) ? (overlay.maskProgress ?? 0.5) : 0.5));
      context.beginPath();
      context.rect(overlay.maskInvert ? (-w * anchorX + w * progress) : -w * anchorX, -h * anchorY, w * (overlay.maskInvert ? 1 - progress : progress), h);
      context.clip();
    } else if (overlay.mask === "circle" || overlay.mask === "ellipse") {
      context.beginPath();
      context.ellipse(w * (0.5 - anchorX), h * (0.5 - anchorY), Math.abs(w) / 2, Math.abs(h) / 2, 0, 0, Math.PI * 2);
      context.clip();
    } else if (overlay.mask === "rounded") {
      context.beginPath();
      const radius = Math.min(Math.abs(w), Math.abs(h)) * 0.16;
      const left = -w * anchorX, top = -h * anchorY, right = left + w, bottom = top + h;
      context.moveTo(left + radius, top);
      context.lineTo(right - radius, top);
      context.quadraticCurveTo(right, top, right, top + radius);
      context.lineTo(right, bottom - radius);
      context.quadraticCurveTo(right, bottom, right - radius, bottom);
      context.lineTo(left + radius, bottom);
      context.quadraticCurveTo(left, bottom, left, bottom - radius);
      context.lineTo(left, top + radius);
      context.quadraticCurveTo(left, top, left + radius, top);
      context.closePath();
      context.clip();
    } else if (overlay.mask === "hexagon" || overlay.mask === "diamond") {
      const points = overlay.mask === "diamond" ? 4 : 6;
      const left = -w * anchorX, top = -h * anchorY;
      context.beginPath();
      for (let index = 0; index < points; index += 1) {
        const angle = -Math.PI / 2 + (index * Math.PI * 2) / points;
        const px = (left + w / 2) + Math.cos(angle) * Math.abs(w) / 2;
        const py = (top + h / 2) + Math.sin(angle) * Math.abs(h) / 2;
        if (index === 0) context.moveTo(px, py); else context.lineTo(px, py);
      }
      context.closePath();
      context.clip();
    }
    const feather = Math.max(0, Math.min(24, Number.isFinite(overlay.maskFeather ?? 0) ? (overlay.maskFeather ?? 0) : 0));
    if (feather > 0) context.filter = [context.filter === "none" ? "" : context.filter, `blur(${feather}px)`].filter(Boolean).join(" ");
    if (overlay.shape) {
      const color = overlay.shapeColor ?? "#ec4899";
      context.strokeStyle = color;
      context.fillStyle = color;
      context.lineWidth = Math.max(1, Math.min(24, Math.abs(w) * 0.04));
      const left = -w * anchorX, top = -h * anchorY;
      if (overlay.shape === "circle") {
        context.beginPath();
        context.ellipse(left + w / 2, top + h / 2, Math.abs(w) / 2, Math.abs(h) / 2, 0, 0, Math.PI * 2);
        context.fill();
      } else if (overlay.shape === "line" || overlay.shape === "arrow") {
        context.beginPath();
        context.moveTo(left, top + h / 2);
        context.lineTo(left + w, top + h / 2);
        context.stroke();
        if (overlay.shape === "arrow") {
          const head = Math.max(6, Math.min(32, Math.abs(w) * 0.16));
          context.beginPath();
          context.moveTo(left + w, top + h / 2);
          context.lineTo(left + w - head, top + h / 2 - head / 2);
          context.lineTo(left + w - head, top + h / 2 + head / 2);
          context.closePath();
          context.fill();
        }
      } else if (overlay.shape === "rounded" && typeof context.roundRect === "function") {
        context.beginPath();
        context.roundRect(left, top, w, h, Math.min(Math.abs(w), Math.abs(h)) * 0.16);
        context.fill();
      } else if (overlay.shape === "diamond" || overlay.shape === "star" || overlay.shape === "burst") {
        const points = overlay.shape === "diamond" ? 4 : overlay.shape === "star" ? 10 : 16;
        context.beginPath();
        for (let index = 0; index < points; index += 1) {
          const angle = -Math.PI / 2 + (index * Math.PI * 2) / points;
          const radius = overlay.shape === "star" && index % 2 === 1 ? 0.46 : overlay.shape === "burst" && index % 2 === 1 ? 0.72 : 1;
          const px = left + w / 2 + Math.cos(angle) * Math.abs(w) / 2 * radius;
          const py = top + h / 2 + Math.sin(angle) * Math.abs(h) / 2 * radius;
          if (index === 0) context.moveTo(px, py); else context.lineTo(px, py);
        }
        context.closePath();
        context.fill();
      } else context.fillRect(left, top, w, h);
    } else draw(-w * anchorX, -h * anchorY, w, h, normalizeCrop(overlay.crop));
  } finally { context.restore(); }
}

export function renderOverlays(context: CanvasRenderingContext2D, overlays: readonly VisualOverlay[], time: number, width: number, height: number, source: (overlay: VisualOverlay) => CanvasImageSource | null, opacityFor: (id: string) => number = () => 1) {
  for (const overlay of overlays) {
    if (time < overlay.start || time >= overlay.end) continue;
    const image = overlay.shape ? null : source(overlay);
    if (image || overlay.shape) {
      renderOverlayFrame(context, overlay, time, width, height, (x, y, w, h, crop) => {
        if (!image) return;
        const Video = (globalThis as { HTMLVideoElement?: typeof HTMLVideoElement }).HTMLVideoElement;
        const Image = (globalThis as { HTMLImageElement?: typeof HTMLImageElement }).HTMLImageElement;
        const sourceWidth = Video && image instanceof Video ? image.videoWidth : Image && image instanceof Image ? image.naturalWidth : Number((image as ImageBitmap).width) || 0;
        const sourceHeight = Video && image instanceof Video ? image.videoHeight : Image && image instanceof Image ? image.naturalHeight : Number((image as ImageBitmap).height) || 0;
        if (overlay.chromaKey && sourceWidth > 0 && sourceHeight > 0) {
          const keyWidth = Math.max(1, Math.round(crop.width * sourceWidth));
          const keyHeight = Math.max(1, Math.round(crop.height * sourceHeight));
          const Offscreen = (globalThis as { OffscreenCanvas?: typeof OffscreenCanvas }).OffscreenCanvas;
          const scratch = Offscreen ? new Offscreen(keyWidth, keyHeight) : (context.canvas.ownerDocument?.createElement("canvas") ?? null);
          if (scratch) {
            scratch.width = keyWidth;
            scratch.height = keyHeight;
            const scratchContext = scratch.getContext("2d");
            if (scratchContext && "getImageData" in scratchContext) {
              scratchContext.drawImage(image, crop.x * sourceWidth, crop.y * sourceHeight, crop.width * sourceWidth, crop.height * sourceHeight, 0, 0, keyWidth, keyHeight);
              const pixels = scratchContext.getImageData(0, 0, keyWidth, keyHeight);
              applyChromaKey(pixels.data, overlay.chromaKey);
              scratchContext.putImageData(pixels, 0, 0);
              context.drawImage(scratch as CanvasImageSource, x, y, w, h);
            } else context.drawImage(image, crop.x * sourceWidth, crop.y * sourceHeight, crop.width * sourceWidth, crop.height * sourceHeight, x, y, w, h);
          } else context.drawImage(image, crop.x * sourceWidth, crop.y * sourceHeight, crop.width * sourceWidth, crop.height * sourceHeight, x, y, w, h);
        } else if (sourceWidth > 0 && sourceHeight > 0 && (crop.x || crop.y || crop.width !== 1 || crop.height !== 1)) context.drawImage(image, crop.x * sourceWidth, crop.y * sourceHeight, crop.width * sourceWidth, crop.height * sourceHeight, x, y, w, h);
        else context.drawImage(image, x, y, w, h);
      }, opacityFor(overlay.id));
    }
  }
}
