import type { CompositionFrame, ResolvedCompositionClip } from "./composition";

export interface TransitionVisualState {
  opacity: ReadonlyMap<string, number>;
  motion: ReadonlyMap<string, { x: number; y: number; scale: number; rotation: number; blur: number }>;
  overlay: { opacity: number; color: string } | null;
}

/** Extracts the shared visual transition result used by preview and export. */
export function transitionVisualState(frame: CompositionFrame): TransitionVisualState {
  const opacity = new Map<string, number>();
  const motion = new Map<string, { x: number; y: number; scale: number; rotation: number; blur: number }>();
  let overlay: { opacity: number; color: string } | null = null;
  const visit = (layer: ResolvedCompositionClip) => {
    opacity.set(layer.clip.id, Math.max(0, Math.min(1, layer.opacity)));
    motion.set(layer.clip.id, { x: layer.transitionOffsetX ?? 0, y: layer.transitionOffsetY ?? 0, scale: layer.transitionScale ?? 1, rotation: layer.transitionRotation ?? 0, blur: layer.transitionBlur ?? 0 });
    if (layer.transitionOverlay && (!overlay || layer.transitionOverlay.opacity > overlay.opacity)) {
      overlay = { ...layer.transitionOverlay };
    }
  };
  frame.visuals.forEach(visit);
  return { opacity, motion, overlay };
}
