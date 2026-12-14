/** Intersect planar PCM with the export window on the output sample grid. */
export function sliceAudioRange(data: Float32Array, channels: number, rate: number, blockStartFrame: number, rangeStart: number, rangeEnd: number): { data: Float32Array; timestamp: number; projectTime: number } | null {
  if (!Number.isInteger(channels) || channels < 1 || data.length % channels || !Number.isInteger(rate) || rate < 1 || !Number.isSafeInteger(blockStartFrame) || !Number.isFinite(rangeStart) || !Number.isFinite(rangeEnd) || rangeEnd <= rangeStart) throw new RangeError("Invalid audio range.");
  const count = data.length / channels;
  const rangeFirst = Math.ceil(rangeStart * rate - 1e-8);
  const rangeLast = Math.ceil(rangeEnd * rate - 1e-8);
  const first = Math.max(blockStartFrame, rangeFirst);
  const last = Math.min(blockStartFrame + count, rangeLast);
  if (last <= first) return null;
  const frames = last - first;
  const offset = first - blockStartFrame;
  const output = new Float32Array(frames * channels);
  for (let channel = 0; channel < channels; channel++) output.set(data.subarray(channel * count + offset, channel * count + offset + frames), channel * frames);
  return { data: output, timestamp: (first - rangeFirst) / rate, projectTime: first / rate };
}
