export type PreviewQuality = "draft" | "balanced" | "full";

/**
 * Choose an even internal canvas size for live preview only. Export always
 * uses the requested project dimensions, so this control cannot change the
 * published file's resolution.
 */
export function previewDimensions(width: number, height: number, quality: PreviewQuality): { width: number; height: number } {
  const scale = quality === "draft" ? 0.5 : quality === "balanced" ? 0.75 : 1;
  const safeWidth = Math.max(2, Math.round(width * scale));
  const safeHeight = Math.max(2, Math.round(height * scale));
  return { width: safeWidth % 2 ? safeWidth - 1 : safeWidth, height: safeHeight % 2 ? safeHeight - 1 : safeHeight };
}
