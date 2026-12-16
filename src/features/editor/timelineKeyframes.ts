import type { CompositionClip } from "./composition";
import type { Layer, VisualOverlay } from "./doc";

function finiteKeyframeTimes(frames: ReadonlyArray<{ time: number }>[]): number[] {
  return [...new Set(frames.flatMap(items => items).map(frame => frame.time).filter(time => Number.isFinite(time)))].sort((a, b) => a - b);
}

/** All automation lanes that can be authored on a normalized composition clip. */
export function compositionKeyframeTimes(clip: CompositionClip): number[] {
  return finiteKeyframeTimes([
    clip.transform.x.keyframes ?? [], clip.transform.y.keyframes ?? [],
    clip.transform.width.keyframes ?? [], clip.transform.height.keyframes ?? [],
    clip.transform.rotation.keyframes ?? [], clip.transform.opacity.keyframes ?? [],
    clip.volume.keyframes ?? [], clip.pan?.keyframes ?? [], clip.effectAmount?.keyframes ?? [],
    ...Object.values(clip.adjustmentKeyframes ?? {}).map(frames => frames ?? []),
  ]);
}

/** Automation markers for a legacy/imported visual overlay row. */
export function overlayKeyframeTimes(layer: VisualOverlay): number[] {
  return finiteKeyframeTimes([
    ...Object.values(layer.keyframes ?? {}).map(frames => frames ?? []),
    layer.effectKeyframes ?? [],
    ...Object.values(layer.adjustmentKeyframes ?? {}).map(frames => frames ?? []),
  ]);
}

/** Gain/pan automation markers for a legacy/imported audio row. */
export function audioKeyframeTimes(layer: Layer): number[] {
  return finiteKeyframeTimes([layer.keyframes ?? [], layer.panKeyframes ?? []]);
}
