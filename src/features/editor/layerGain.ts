import { audioEnvelope } from "./audioEnvelope";
import { prepareKeyframes } from "./keyframes";
import type { Layer } from "./doc";

/** Gain at project time, combining automation and fades without dividing by base gain. */
export function prepareLayerGain(layer: Layer, master = 1): (projectTime: number) => number {
  const fade = audioEnvelope(layer.seconds, 1, layer.fadeIn, layer.fadeOut);
  const gain = prepareKeyframes(layer.keyframes ?? [], Math.max(0, layer.gain));
  return time => master * fade.valueAt(time - layer.at) * Math.max(0, gain(time));
}

/** Stereo pan at project time, combining the scalar fallback with automation. */
export function prepareLayerPan(layer: Layer): (projectTime: number) => number {
  const pan = prepareKeyframes(layer.panKeyframes ?? [], Math.max(-1, Math.min(1, layer.pan ?? 0)));
  return time => Math.max(-1, Math.min(1, pan(time)));
}

/** Schedule bounded curves for live playback; 20 ms samples bound memory on long clips. */
export function scheduleLayerGain(param: AudioParam, layer: Layer, master: number, offset: number, startTime: number, duration: number, multiplier: (projectTime: number) => number = () => 1): void {
  const gainAt = prepareLayerGain(layer, master);
  const chunkSeconds = 30;
  for (let elapsed = 0; elapsed < duration; elapsed += chunkSeconds) {
    const length = Math.min(chunkSeconds, duration - elapsed);
    const count = Math.max(2, Math.ceil(length * 50) + 1);
    const curve = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      const projectTime = layer.at + offset + elapsed + length * i / (count - 1);
      const factor = multiplier(projectTime);
      if (!Number.isFinite(factor) || factor < 0) throw new RangeError("Audio ducking gain must be finite and non-negative.");
      curve[i] = gainAt(projectTime) * factor;
    }
    param.setValueCurveAtTime(curve, startTime + elapsed, length);
  }
}

/** Schedule project-time pan automation for live preview playback. */
export function scheduleLayerPan(param: AudioParam, layer: Layer, offset: number, startTime: number, duration: number): void {
  const panAt = prepareLayerPan(layer);
  const chunkSeconds = 30;
  for (let elapsed = 0; elapsed < duration; elapsed += chunkSeconds) {
    const length = Math.min(chunkSeconds, duration - elapsed);
    const count = Math.max(2, Math.ceil(length * 50) + 1);
    const curve = new Float32Array(count);
    for (let i = 0; i < count; i += 1) curve[i] = panAt(layer.at + offset + elapsed + length * i / (count - 1));
    param.setValueCurveAtTime(curve, startTime + elapsed, length);
  }
}
