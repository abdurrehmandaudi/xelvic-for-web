import type { NumberKeyframe } from "./keyframes";

/** Return a safe linear gain that leaves headroom below digital full scale. */
export function normalizationGain(peak: number, target = 0.9): number {
  if (!Number.isFinite(peak) || peak <= 0) return 1;
  if (!Number.isFinite(target) || target <= 0 || target > 1) throw new RangeError("Normalization target must be in (0, 1].");
  return Math.max(0, Math.min(1, target / peak));
}

/**
 * Apply a normalization multiplier to gain automation without discarding the
 * user's authored curve. Normalization changes the source level, so every
 * absolute gain point must be scaled by the same factor as the base gain.
 */
export function scaleGainKeyframes(keyframes: readonly NumberKeyframe[] | undefined, factor: number): NumberKeyframe[] | undefined {
  if (!keyframes?.length) return undefined;
  if (!Number.isFinite(factor) || factor < 0) throw new RangeError("Gain normalization factor must be finite and non-negative.");
  return keyframes.map(frame => ({ ...frame, value: frame.value * factor }));
}

/** Find the absolute peak across decoded mono/stereo channel data. */
export function audioBufferPeak(buffer: Pick<AudioBuffer, "numberOfChannels" | "length" | "getChannelData">): number {
  let peak = 0;
  for (let channel = 0; channel < buffer.numberOfChannels; channel += 1) {
    const data = buffer.getChannelData(channel);
    for (let index = 0; index < Math.min(buffer.length, data.length); index += 1) peak = Math.max(peak, Math.abs(data[index]));
  }
  return peak;
}
