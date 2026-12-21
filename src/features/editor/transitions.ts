/** Visual transition parameters, independent of any particular canvas renderer. */
export type TransitionKind = "dissolve" | "cross-dissolve" | "fade" | "dip-black" | "dip-white" | "slide-left" | "slide-right" | "slide-up" | "slide-down" | "zoom-in" | "zoom-out" | "blur" | "push" | "spin" | "wipe" | "flash";
export interface TransitionMix { outgoing: number; incoming: number; overlay: number; overlayColor: string }

export interface TransitionDropTarget { id: string }

/** Order a transition pair by project time rather than storage-array order. */
export function orderTransitionPair<T extends { id: string; start: number }>(left: T, right: T): [T, T] {
  if (!Number.isFinite(left.start) || !Number.isFinite(right.start)) throw new RangeError("Transition clip starts must be finite.");
  if (typeof left.id !== "string" || typeof right.id !== "string" || !left.id.trim() || !right.id.trim()) throw new Error("Transition clip IDs must be non-empty strings.");
  if (left.start < right.start || (left.start === right.start && left.id.localeCompare(right.id) <= 0)) return [left, right];
  return [right, left];
}

/** Resolve the clip pair targeted by a transition-library drop. */
export function transitionDropPair(clientX: number, left: number, width: number, clip: TransitionDropTarget, previous?: TransitionDropTarget, next?: TransitionDropTarget): { outgoingId: string; incomingId: string } | null {
  if (![clientX, left, width].every(Number.isFinite) || width <= 0 || clientX < left || clientX > left + width || (!previous && !next)) return null;
  const before = previous !== undefined && clientX - left < width / 2;
  const outgoing = before ? previous : clip;
  const incoming = before ? clip : next;
  // A drag payload can be synthetic or stale; never manufacture a transition
  // with blank endpoint IDs because the normalized project validator cannot
  // recover the intended clips later.
  if (typeof outgoing?.id !== "string" || typeof incoming?.id !== "string" || !outgoing.id.trim() || !incoming.id.trim()) return null;
  return { outgoingId: outgoing.id, incomingId: incoming.id };
}

/**
 * Compute the two layer opacities for a transition. The returned values are
 * evaluated at project time by preview and export callers alike. A caller must
 * ensure both sources have enough handles before starting the transition.
 */
export function transitionMix(kind: TransitionKind, progress: number): TransitionMix {
  if (!Number.isFinite(progress)) throw new RangeError("Transition progress must be finite.");
  const t = Math.max(0, Math.min(1, progress));
  if (kind === "dissolve" || kind === "cross-dissolve") return { outgoing: 1, incoming: t, overlay: 0, overlayColor: "#000000" };
  if (kind === "slide-left" || kind === "slide-right" || kind === "slide-up" || kind === "slide-down" || kind === "zoom-in" || kind === "zoom-out" || kind === "blur" || kind === "push" || kind === "spin" || kind === "wipe") {
    return { outgoing: 1, incoming: 1, overlay: 0, overlayColor: "#000000" };
  }
  if (kind === "flash") return { outgoing: 1, incoming: 1, overlay: 1 - Math.abs(2 * t - 1), overlayColor: "#ffffff" };
  if (kind === "fade") return { outgoing: t < 0.5 ? 1 : 0, incoming: t < 0.5 ? 0 : 1, overlay: 1 - Math.abs(2 * t - 1), overlayColor: "#000000" };
  if (kind !== "dip-black" && kind !== "dip-white") throw new RangeError("Unsupported transition.");
  return {
    outgoing: t < 0.5 ? 1 : 0,
    incoming: t < 0.5 ? 0 : 1,
    overlay: 1 - Math.abs(2 * t - 1),
    overlayColor: kind === "dip-white" ? "#ffffff" : "#000000",
  };
}

/** Clamp a transition to the time available in both source clips. */
export function transitionDuration(requested: number, outgoingAvailable: number, incomingAvailable: number): number {
  if (![requested, outgoingAvailable, incomingAvailable].every(Number.isFinite)) throw new RangeError("Transition lengths must be finite.");
  return Math.max(0, Math.min(requested, outgoingAvailable, incomingAvailable));
}

/** Return a validated transition window rebased to the end of two clips' overlap. */
export function fitTransitionWindow(requested: number, outgoingStart: number, outgoingDuration: number, incomingStart: number, incomingDuration: number): { start: number; duration: number } | null {
  if (![requested, outgoingStart, outgoingDuration, incomingStart, incomingDuration].every(Number.isFinite)) throw new RangeError("Transition window values must be finite.");
  const overlapStart = Math.max(outgoingStart, incomingStart);
  const overlapEnd = Math.min(outgoingStart + outgoingDuration, incomingStart + incomingDuration);
  const overlap = Math.max(0, overlapEnd - overlapStart);
  const duration = transitionDuration(Math.max(0.01, requested), Math.min(outgoingDuration, overlap), Math.min(incomingDuration, overlap));
  return duration > 0 ? { start: overlapEnd - duration, duration } : null;
}
