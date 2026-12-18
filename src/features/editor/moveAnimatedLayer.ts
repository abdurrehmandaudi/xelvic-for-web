import { prepareKeyframes, type NumberKeyframe } from "./keyframes";
import type { Layer, VisualOverlay } from "./doc";

/** Clamp one shared movement so a selection retains its internal timing. */
export function selectionMoveDelta(starts: readonly number[], requestedDelta: number): number {
  if (!starts.length || !Number.isFinite(requestedDelta) || starts.some(start => !Number.isFinite(start) || start < 0)) return 0;
  return Math.max(requestedDelta, -Math.min(...starts));
}

/** Trim within the project and available audio source without shifting automation. */
export function trimAudioLayer(layer: Layer, edge: "start" | "end", delta: number, projectEnd: number, sourceDuration?: number): Layer {
  const minimum = 0.05;
  const sourceStart = Math.max(0, layer.sourceStart ?? 0);
  if (edge === "start") {
    const change = Math.max(-Math.min(layer.at, sourceStart), Math.min(delta, Math.max(0, layer.seconds - minimum)));
    return { ...layer, sourceStart: sourceStart + change, at: layer.at + change, seconds: layer.seconds - change };
  }
  const available = Math.max(0, (sourceDuration ?? layer.sourceDuration ?? sourceStart + layer.seconds) - sourceStart);
  const maximum = Math.max(0, Math.min(projectEnd - layer.at, available));
  return { ...layer, seconds: Math.min(maximum, Math.max(Math.min(minimum, maximum), layer.seconds + delta)) };
}

/** Keyframe times are project-relative, so move them with their layer. */
export function moveAudioLayer(layer: Layer, at: number): Layer {
  const next = Math.max(0, at);
  const delta = next - layer.at;
  return { ...layer, at: next, keyframes: layer.keyframes?.map(frame => ({ ...frame, time: frame.time + delta })), panKeyframes: layer.panKeyframes?.map(frame => ({ ...frame, time: frame.time + delta })) };
}

/** Split an audio layer while keeping gain/pan automation continuous at the cut. */
export function splitAudioLayer(layer: Layer, splitAt: number): [Layer, Layer] | null {
  const offset = splitAt - layer.at;
  if (!Number.isFinite(splitAt) || offset < 0.05 || layer.seconds - offset < 0.05) return null;
  const partition = (frames: NumberKeyframe[] | undefined, base: number): [NumberKeyframe[] | undefined, NumberKeyframe[] | undefined] => {
    if (!frames?.length) return [frames, frames];
    const evaluator = prepareKeyframes(frames, base);
    const exact = frames.find(frame => Math.abs(frame.time - splitAt) < 1e-9) ?? { time: splitAt, value: evaluator(splitAt), interpolation: "linear" as const };
    return [
      [...frames.filter(frame => frame.time < splitAt), exact].sort((a, b) => a.time - b.time),
      [exact, ...frames.filter(frame => frame.time > splitAt)].sort((a, b) => a.time - b.time),
    ];
  };
  const [gainFirst, gainSecond] = partition(layer.keyframes, layer.gain);
  const [panFirst, panSecond] = partition(layer.panKeyframes, layer.pan ?? 0);
  // Keep edge fades attached to the original media boundaries.  Copying the
  // full layer metadata to both segments would apply the same fade-in/out
  // twice and audibly dip the split point.
  const first = { ...layer, seconds: offset, fadeOut: 0, keyframes: gainFirst, panKeyframes: panFirst };
  const second = { ...layer, id: `${layer.id}-split`, at: splitAt, sourceStart: (layer.sourceStart ?? 0) + offset, seconds: Math.max(0.001, layer.seconds - offset), fadeIn: 0, keyframes: gainSecond, panKeyframes: panSecond };
  return [first, second];
}

export function moveVisualLayer(layer: VisualOverlay, start: number): VisualOverlay {
  const next = Math.max(0, start);
  const delta = next - layer.start;
  const keyframes = layer.keyframes && Object.fromEntries(Object.entries(layer.keyframes).map(([field, frames]) => [field, frames?.map(frame => ({ ...frame, time: frame.time + delta }))]));
  return { ...layer, start: next, end: layer.end + delta, keyframes };
}
