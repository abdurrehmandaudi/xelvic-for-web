/**
 * Select a lightweight preview source when one is supplied by the ingest
 * pipeline. Export deliberately continues to use `url` so proxy media can
 * never leak into the deterministic output path.
 */
export function previewMediaUrl(item: { url: string; previewUrl?: string }): string {
  return item.previewUrl?.trim() || item.url;
}

export function shouldFallbackPreview(item: { url: string; previewUrl?: string }, current: string): boolean {
  return Boolean(item.previewUrl?.trim() && current === item.previewUrl && item.url !== current);
}
