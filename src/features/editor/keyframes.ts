/** Interpolation from this keyframe to the next. Times use project seconds. */
export type KeyframeInterpolation = "linear" | "ease-in" | "ease-out" | "ease-in-out" | "hold";

export interface NumberKeyframe {
  time: number;
  value: number;
  interpolation: KeyframeInterpolation;
}

/** Convert interval progress to eased progress. The result is always in [0, 1]. */
export function easeKeyframe(progress: number, easing: KeyframeInterpolation): number {
  if (!Number.isFinite(progress)) throw new RangeError("Keyframe progress must be finite.");
  const t = Math.max(0, Math.min(1, progress));
  switch (easing) {
    case "hold": return t < 1 ? 0 : 1;
    case "ease-in": return t * t;
    case "ease-out": return 1 - (1 - t) * (1 - t);
    case "ease-in-out": return t < 0.5 ? 2 * t * t : 1 - ((-2 * t + 2) ** 2) / 2;
    case "linear": return t;
  }
}

/**
 * Evaluate one numeric property, clamping before the first and after the last
 * keyframe. Input order is immaterial. Equal timestamps resolve to the last
 * supplied keyframe, so editing an existing point never makes a zero interval.
 * Returns the base value for an empty track; invalid numeric data is rejected.
 * Rotation uses the supplied numeric values without implicit angle wrapping.
 */
export function prepareKeyframes(keyframes: readonly NumberKeyframe[], baseValue: number): (time: number) => number {
  if (!Number.isFinite(baseValue)) throw new RangeError("Keyframe base value must be finite.");
  const byTime = new Map<number, NumberKeyframe>();
  for (const frame of keyframes) {
    if (!Number.isFinite(frame.time) || !Number.isFinite(frame.value)) throw new RangeError("Keyframe time and value must be finite.");
    if (!["linear", "ease-in", "ease-out", "ease-in-out", "hold"].includes(frame.interpolation)) throw new RangeError("Unsupported keyframe interpolation.");
    byTime.set(frame.time, { ...frame });
  }
  const ordered = [...byTime.values()].sort((a, b) => a.time - b.time);
  return (time: number) => {
    if (!Number.isFinite(time)) throw new RangeError("Keyframe time must be finite.");
    if (!ordered.length) return baseValue;
    if (time <= ordered[0].time) return ordered[0].value;
    const last = ordered[ordered.length - 1];
    if (time >= last.time) return last.value;
    let low = 0;
    let high = ordered.length - 1;
    while (high - low > 1) {
      const middle = Math.floor((low + high) / 2);
      if (ordered[middle].time <= time) low = middle;
      else high = middle;
    }
    const from = ordered[low];
    const to = ordered[high];
    const progress = easeKeyframe((time - from.time) / (to.time - from.time), from.interpolation);
    return from.value + (to.value - from.value) * progress;
  };
}

/** For repeated frame evaluation prefer prepareKeyframes, which sorts only once. */
export function evaluateKeyframes(keyframes: readonly NumberKeyframe[], time: number, baseValue: number): number {
  return prepareKeyframes(keyframes, baseValue)(time);
}
