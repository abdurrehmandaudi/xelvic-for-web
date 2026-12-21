import { describe, expect, it } from "vitest";
import { cacheWaveform, cachedWaveform, cachedWaveformPeakAt, extractWaveform, validateWaveformSample, waveformCacheKey, waveformPeakAt, WaveformAccumulator } from "./waveform";

describe("waveform peak aggregation", () => {
  it("places real samples in time bins and merges channels by peak", () => {
    const waveform = new WaveformAccumulator(2, 4);
    waveform.add(Float32Array.from([0.1, -0.8, 0.2, 0.4]), 0, 2);
    waveform.add(Float32Array.from([0.5, 0.3]), 1, 2);
    expect(Array.from(waveform.peaks)).toEqual([expect.closeTo(0.1), expect.closeTo(0.8), expect.closeTo(0.5), expect.closeTo(0.4)]);
  });
  it("clips out-of-range timestamps and sanitizes samples", () => {
    const waveform = new WaveformAccumulator(1, 2);
    waveform.add(Float32Array.from([0.3, NaN, -2, 0.6]), -0.5, 2);
    expect(Array.from(waveform.peaks)).toEqual([0, 1]);
    expect(() => new WaveformAccumulator(0, 10)).toThrow(RangeError);
    expect(() => new WaveformAccumulator(1, 8193)).toThrow(RangeError);
  });
  it("rejects empty, fractional, or non-finite decoder channel metadata", () => {
    expect(() => validateWaveformSample(0, 48_000)).toThrow("Unsupported audio sample layout");
    expect(() => validateWaveformSample(2.5, 48_000)).toThrow("Unsupported audio sample layout");
    expect(() => validateWaveformSample(2, Number.NaN)).toThrow("Unsupported audio sample layout");
    expect(() => validateWaveformSample(2, 48_000)).not.toThrow();
  });
  it("rejects immediately if cancellation was already requested", async () => {
    const controller = new AbortController();
    controller.abort();
    await expect(extractWaveform(new Blob([]), { signal: controller.signal })).rejects.toMatchObject({ name: "AbortError" });
  });
  it("keys and clones cached file peaks without sharing mutable PCM", () => {
    const file = new File([new Uint8Array([1, 2])], "voice.wav", { type: "audio/wav", lastModified: 7 });
    const other = new File([new Uint8Array([1, 2])], "voice.wav", { type: "audio/wav", lastModified: 8 });
    expect(waveformCacheKey(file, 4)).not.toBe(waveformCacheKey(other, 4));
    const peaks = Float32Array.from([0.2, 0.7]);
    cacheWaveform(file, { peaks, duration: 2, startTime: 0 }, 2);
    peaks[0] = 1;
    const cached = cachedWaveform(file, 2);
    expect(cached?.peaks[0]).toBeCloseTo(0.2);
    expect(cached?.peaks[1]).toBeCloseTo(0.7);
    if (cached) cached.peaks[1] = 0;
    expect(cachedWaveform(file, 2)?.peaks[1]).toBeCloseTo(0.7);
    expect(waveformPeakAt({ peaks: Float32Array.from([0.1, 0.8]), duration: 2, startTime: 0 }, 1.2)).toBeCloseTo(0.8);
    expect(waveformPeakAt({ peaks: Float32Array.from([0.1]), duration: 1, startTime: 0 }, -1)).toBeCloseTo(0.1);
    expect(cachedWaveformPeakAt(file, 1, 2)).toBeCloseTo(0.7);
  });

  it("does not reuse a waveform for different files with identical metadata", () => {
    const first = new File(["one"], "same.wav", { type: "audio/wav", lastModified: 1 });
    const second = new File(["two"], "same.wav", { type: "audio/wav", lastModified: 1 });
    cacheWaveform(first, { peaks: Float32Array.from([0.1]), duration: 1, startTime: 0 }, 1);
    expect(cachedWaveform(second, 1)).toBeNull();
  });

  it("keeps a recently-read waveform hot during LRU eviction", () => {
    const files = Array.from({ length: 26 }, (_, index) => new File([String(index)], `cache-${index}.wav`, { type: "audio/wav", lastModified: index }));
    for (const file of files.slice(0, 24)) cacheWaveform(file, { peaks: Float32Array.from([0.5]), duration: 1, startTime: 0 }, 1);
    expect(cachedWaveform(files[0], 1)).not.toBeNull();
    cacheWaveform(files[24], { peaks: Float32Array.from([0.6]), duration: 1, startTime: 0 }, 1);
    expect(cachedWaveform(files[0], 1)).not.toBeNull();
    expect(cachedWaveform(files[1], 1)).toBeNull();
  });
});
