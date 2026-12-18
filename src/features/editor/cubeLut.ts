export interface CubeLut {
  title?: string;
  size: number;
  /** RGB triplets in blue-major .cube order, normalized to 0..1. */
  values: number[];
}

function number(value: string, label: string): number {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) throw new Error(`Invalid ${label} in LUT.`);
  return parsed;
}

/** Parse a standard 3D .cube file (DOMAIN_* is accepted and normalized). */
export function parseCubeLut(text: string): CubeLut {
  let size = 0;
  let title: string | undefined;
  let domainMin = [0, 0, 0];
  let domainMax = [1, 1, 1];
  const values: number[] = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.replace(/#.*/, "").trim();
    if (!line) continue;
    const parts = line.split(/\s+/);
    const key = parts[0].toUpperCase();
    if (key === "TITLE") { title = raw.slice(raw.indexOf(parts[1] ?? "") ).trim().replace(/^"|"$/g, "") || undefined; continue; }
    if (key === "LUT_1D_SIZE") throw new Error("1D .cube LUTs are not supported; provide a 3D LUT.");
    if (key === "LUT_3D_SIZE") { size = number(parts[1] ?? "", "LUT_3D_SIZE"); if (!Number.isInteger(size) || size < 2 || size > 64) throw new Error("LUT_3D_SIZE must be an integer from 2 to 64."); continue; }
    if (key === "DOMAIN_MIN" || key === "DOMAIN_MAX") {
      const target = [number(parts[1] ?? "", key), number(parts[2] ?? "", key), number(parts[3] ?? "", key)];
      if (key === "DOMAIN_MIN") domainMin = target; else domainMax = target;
      continue;
    }
    if (parts.length === 3 && parts.every(item => /^[-+0-9.eE]+$/.test(item))) values.push(...parts.map(item => number(item, "LUT value")));
  }
  if (!size) throw new Error("LUT_3D_SIZE is missing.");
  if (values.length !== size * size * size * 3) throw new Error(`LUT contains ${values.length / 3} entries; expected ${size ** 3}.`);
  const span = domainMax.map((max, index) => max - domainMin[index]);
  if (span.some(item => !Number.isFinite(item) || item <= 0)) throw new Error("LUT domain is invalid.");
  return { title, size, values: values.map((value, index) => Math.max(0, Math.min(1, (value - domainMin[index % 3]) / span[index % 3]))) };
}

function tableIndex(size: number, r: number, g: number, b: number): number { return ((b * size + g) * size + r) * 3; }

/** Apply a parsed LUT in-place using trilinear interpolation. */
export function applyCubeLut(data: Uint8ClampedArray, lut: CubeLut): void {
  if (data.length % 4 !== 0 || !Number.isInteger(lut.size) || lut.size < 2 || lut.values.length !== lut.size ** 3 * 3) throw new RangeError("Invalid LUT image data.");
  const max = lut.size - 1;
  const sample = (r: number, g: number, b: number, channel: number) => lut.values[tableIndex(lut.size, r, g, b) + channel];
  for (let index = 0; index < data.length; index += 4) {
    const coordinates = [data[index] / 255 * max, data[index + 1] / 255 * max, data[index + 2] / 255 * max];
    const low = coordinates.map(Math.floor), high = coordinates.map(value => Math.min(max, Math.ceil(value))), weight = coordinates.map((value, axis) => value - low[axis]);
    for (let channel = 0; channel < 3; channel += 1) {
      let result = 0;
      for (let bz = 0; bz < 2; bz += 1) for (let gy = 0; gy < 2; gy += 1) for (let rx = 0; rx < 2; rx += 1) {
        const factor = (rx ? weight[0] : 1 - weight[0]) * (gy ? weight[1] : 1 - weight[1]) * (bz ? weight[2] : 1 - weight[2]);
        result += sample(rx ? high[0] : low[0], gy ? high[1] : low[1], bz ? high[2] : low[2], channel) * factor;
      }
      data[index + channel] = Math.round(Math.max(0, Math.min(1, result)) * 255);
    }
  }
}
