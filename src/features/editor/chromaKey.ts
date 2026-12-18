export interface ChromaKeyOptions { color: string; tolerance: number; softness: number }

function parseColor(value: string): [number, number, number] | null {
  const match = /^#?([\da-f]{6})$/i.exec(value.trim());
  if (!match) return null;
  return [Number.parseInt(match[1].slice(0, 2), 16), Number.parseInt(match[1].slice(2, 4), 16), Number.parseInt(match[1].slice(4, 6), 16)];
}

/** Remove pixels near a key colour, with a bounded soft edge. */
export function applyChromaKey(data: Uint8ClampedArray, options: ChromaKeyOptions): void {
  if (data.length % 4 !== 0) throw new RangeError("Chroma-key data must contain RGBA pixels.");
  const key = parseColor(options.color);
  if (!key) throw new RangeError("Chroma-key colour must be a six-digit hex value.");
  const tolerance = Math.max(0, Math.min(1, Number.isFinite(options.tolerance) ? options.tolerance : 0));
  const softness = Math.max(0.0001, Math.min(1, Number.isFinite(options.softness) ? options.softness : 0.1));
  const threshold = tolerance * 441.67295593;
  const edge = softness * 441.67295593;
  for (let index = 0; index < data.length; index += 4) {
    const distance = Math.hypot(data[index] - key[0], data[index + 1] - key[1], data[index + 2] - key[2]);
    const alpha = distance <= threshold ? 0 : distance >= threshold + edge ? 255 : Math.round(255 * (distance - threshold) / edge);
    data[index + 3] = Math.min(data[index + 3], alpha);
  }
}
