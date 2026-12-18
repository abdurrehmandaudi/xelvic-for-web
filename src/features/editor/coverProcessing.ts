export type CoverAspect = "source" | "1:1" | "16:9" | "9:16";
export type CoverFilter = "none" | "grayscale" | "sepia" | "contrast";

export function coverCropRect(width: number, height: number, aspect: CoverAspect): { x: number; y: number; width: number; height: number } {
  const safeWidth = Number.isFinite(width) && width > 0 ? width : 1;
  const safeHeight = Number.isFinite(height) && height > 0 ? height : 1;
  const target = aspect === "1:1" ? 1 : aspect === "16:9" ? 16 / 9 : aspect === "9:16" ? 9 / 16 : safeWidth / safeHeight;
  const source = safeWidth / safeHeight;
  if (Math.abs(target - source) < 0.0001) return { x: 0, y: 0, width: safeWidth, height: safeHeight };
  if (source > target) {
    const cropWidth = safeHeight * target;
    return { x: (safeWidth - cropWidth) / 2, y: 0, width: cropWidth, height: safeHeight };
  }
  const cropHeight = safeWidth / target;
  return { x: 0, y: (safeHeight - cropHeight) / 2, width: safeWidth, height: cropHeight };
}

/** Center-crop a custom cover in the browser; source aspect is a no-op. */
export async function cropCover(file: File, aspect: CoverAspect, filter: CoverFilter = "none", text = ""): Promise<File> {
  if (aspect === "source" && filter === "none" && !text.trim()) return file;
  if (typeof createImageBitmap !== "function" || typeof document === "undefined") throw new Error("This browser cannot crop cover images.");
  const bitmap = await createImageBitmap(file);
  try {
    const rect = coverCropRect(bitmap.width, bitmap.height, aspect);
    const maxSide = 1600;
    const scale = Math.min(1, maxSide / Math.max(rect.width, rect.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(2, Math.round(rect.width * scale));
    canvas.height = Math.max(2, Math.round(rect.height * scale));
    const context = canvas.getContext("2d");
    if (!context) throw new Error("This browser could not prepare the cover crop.");
    context.filter = filter === "grayscale" ? "grayscale(1)" : filter === "sepia" ? "sepia(0.85)" : filter === "contrast" ? "contrast(1.25)" : "none";
    context.drawImage(bitmap, rect.x, rect.y, rect.width, rect.height, 0, 0, canvas.width, canvas.height);
    const label = text.trim().slice(0, 120);
    if (label) {
      const size = Math.max(24, Math.round(canvas.width / 18));
      context.filter = "none";
      context.font = `700 ${size}px Manrope, sans-serif`;
      context.textAlign = "center";
      context.textBaseline = "middle";
      const y = canvas.height - size * 1.5;
      context.fillStyle = "rgba(0,0,0,0.55)";
      context.fillRect(0, y - size, canvas.width, size * 2);
      context.fillStyle = "#ffffff";
      context.fillText(label, canvas.width / 2, y, canvas.width - size * 2);
    }
    const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob(value => value ? resolve(value) : reject(new Error("This browser could not encode the cover crop.")), "image/jpeg", 0.92));
    return new File([blob], file.name.replace(/\.[^.]+$/, "") + ".jpg", { type: "image/jpeg", lastModified: file.lastModified });
  } finally {
    bitmap.close();
  }
}
