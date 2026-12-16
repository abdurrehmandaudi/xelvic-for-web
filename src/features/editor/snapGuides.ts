/** Snap a normalized canvas coordinate to the nearest guide within a tolerance. */
export function snapToGuide(value: number, targets: readonly number[], tolerance = 0.02): number {
  if (!Number.isFinite(value) || !Number.isFinite(tolerance) || tolerance < 0) return value;
  let best = value;
  let distance = tolerance;
  for (const target of targets) {
    if (!Number.isFinite(target)) continue;
    const nextDistance = Math.abs(value - target);
    if (nextDistance <= distance) {
      best = target;
      distance = nextDistance;
    }
  }
  return best;
}

export function snapBoxPosition(
  x: number,
  y: number,
  width: number,
  height: number,
  tolerance = 0.02,
): { x: number; y: number } {
  return {
    x: snapToGuide(x, [0, Math.max(0, (1 - width) / 2), Math.max(0, 1 - width)], tolerance),
    y: snapToGuide(y, [0, Math.max(0, (1 - height) / 2), Math.max(0, 1 - height)], tolerance),
  };
}
