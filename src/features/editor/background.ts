/** Paint a persisted canvas background in both live preview and export. */
export function paintBackground(context: CanvasRenderingContext2D, value: string | undefined, width: number, height: number): void {
  const background = value?.trim() || "#000000";
  if (background === "blur-video") {
    context.fillStyle = "#000000";
    context.fillRect(0, 0, width, height);
    return;
  }
  if (background.startsWith("data:image/")) {
    const cache = backgroundImageCache;
    let image = cache.get(background);
    if (!image) {
      image = new Image();
      image.decoding = "async";
      image.src = background;
      cache.set(background, image);
      while (cache.size > BACKGROUND_CACHE_LIMIT) {
        const oldest = cache.keys().next().value;
        if (oldest === undefined) break;
        cache.delete(oldest);
      }
    } else {
      // Refresh hits so the active background is least-recently-used last;
      // otherwise a frequently previewed image can be evicted while the user
      // cycles through other persisted backgrounds.
      cache.delete(background);
      cache.set(background, image);
    }
    if (image.complete && image.naturalWidth > 0 && image.naturalHeight > 0) {
      const scale = Math.max(width / image.naturalWidth, height / image.naturalHeight);
      const drawWidth = image.naturalWidth * scale, drawHeight = image.naturalHeight * scale;
      context.drawImage(image, (width - drawWidth) / 2, (height - drawHeight) / 2, drawWidth, drawHeight);
      return;
    }
  }
  const gradient = /^linear-gradient\(\s*(-?\d+(?:\.\d+)?)deg\s*,\s*(#[0-9a-f]{6})\s*,\s*(#[0-9a-f]{6})\s*\)$/i.exec(background);
  if (gradient) {
    const angle = (Number(gradient[1]) * Math.PI) / 180;
    const length = Math.abs(width * Math.cos(angle)) + Math.abs(height * Math.sin(angle));
    const cx = width / 2, cy = height / 2;
    const dx = Math.cos(angle) * length / 2, dy = Math.sin(angle) * length / 2;
    const fill = context.createLinearGradient(cx - dx, cy - dy, cx + dx, cy + dy);
    fill.addColorStop(0, gradient[2]);
    fill.addColorStop(1, gradient[3]);
    context.fillStyle = fill;
  } else {
    context.fillStyle = background;
  }
  context.fillRect(0, 0, width, height);
}

// Background images are persisted as data URLs. Keep only a small insertion-
// ordered window so repeatedly trying covers/backgrounds cannot retain every
// decoded image for the lifetime of the editor.
const BACKGROUND_CACHE_LIMIT = 8;
const backgroundImageCache = new Map<string, HTMLImageElement>();

export function clearBackgroundImageCache(): void {
  backgroundImageCache.clear();
}
