/**
 * Normalize a persisted/editor canvas aspect ratio.
 *
 * Canvas ratio is user-editable and also comes from legacy drafts, so the
 * editor must not allow NaN, infinities or extreme values to reach the
 * preview/export geometry. `undefined` means use the source aspect.
 */
export function normalizeCanvasRatio(value: unknown): number | undefined {
  if (typeof value !== "number" || !Number.isFinite(value)) return undefined;
  if (value < 0.1 || value > 10) return undefined;
  return value;
}

