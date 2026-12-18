export function studioLayout(ratio: number) {
  if (Math.abs(1 - ratio) < 0.01) return "square";
  return ratio < 1 ? "portrait" : "landscape";
}

export const studioRatios = [
  ["16:9", 16 / 9], ["9:16", 9 / 16], ["1:1", 1], ["4:5", 4 / 5],
  ["4:3", 4 / 3], ["3:4", 3 / 4], ["21:9", 21 / 9],
] as const;

export function ratioLabel(ratio: number) {
  return studioRatios.find(([, value]) => Math.abs(ratio - value) < 0.005)?.[0] ?? ratio.toFixed(2) + ":1";
}
