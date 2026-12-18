/** Peak amplitudes across equally spaced time bins, built from real PCM frames. */
export class WaveformAccumulator {
  readonly peaks: Float32Array;
  constructor(readonly duration: number, bins: number) {
    if (!Number.isFinite(duration) || duration <= 0 || !Number.isInteger(bins) || bins < 1 || bins > 8192) {
      throw new RangeError("Waveform requires a positive duration and 1–8192 bins.");
    }
    this.peaks = new Float32Array(bins);
  }
  /** Merge one planar channel. Overlapping channels and packets retain the largest absolute peak. */
  add(samples: Float32Array, startSeconds: number, sampleRate: number): void {
    if (!Number.isFinite(startSeconds) || !Number.isFinite(sampleRate) || sampleRate <= 0) throw new RangeError("Invalid audio timing.");
    const scale = this.peaks.length / this.duration;
    for (let frame = 0; frame < samples.length; frame += 1) {
      const time = startSeconds + frame / sampleRate;
      if (time < 0 || time >= this.duration) continue;
      const index = Math.min(this.peaks.length - 1, Math.floor(time * scale));
      const value = Math.abs(samples[frame]);
      if (Number.isFinite(value) && value > this.peaks[index]) this.peaks[index] = Math.min(1, value);
    }
  }
}

export interface WaveformResult { peaks: Float32Array; duration: number; startTime: number }
export interface WaveformOptions { bins?: number; signal?: AbortSignal; onProgress?: (fraction: number) => void }

/** Validate decoder sample metadata before allocating/copying PCM planes. */
export function validateWaveformSample(numberOfChannels: number, sampleRate: number): void {
  if (!Number.isInteger(numberOfChannels) || numberOfChannels < 1 || numberOfChannels > 32 || !Number.isFinite(sampleRate) || sampleRate <= 0) {
    throw new Error("Unsupported audio sample layout.");
  }
}

const WAVEFORM_CACHE_LIMIT = 24;
const waveformCache = new Map<string, WaveformResult>();
const blobIdentity = new WeakMap<object, number>();
let nextBlobIdentity = 1;

/** Stable identity for a local file; names alone are not sufficient after replacement. */
export function waveformCacheKey(file: Blob, bins = 1024): string {
  const candidate = file as Blob & { name?: string; lastModified?: number };
  let identity = blobIdentity.get(file);
  if (identity === undefined) {
    identity = nextBlobIdentity++;
    blobIdentity.set(file, identity);
  }
  return [identity, candidate.name ?? "", file.size, candidate.lastModified ?? 0, file.type, bins].join("|");
}

export function cachedWaveform(file: Blob, bins = 1024): WaveformResult | null {
  const key = waveformCacheKey(file, bins);
  const result = waveformCache.get(key);
  if (!result) return null;
  // Reads participate in the LRU policy: a waveform visible in the editor
  // should remain hot even when many other tracks are decoded afterwards.
  waveformCache.delete(key);
  waveformCache.set(key, result);
  return { ...result, peaks: result.peaks.slice() };
}

export function cacheWaveform(file: Blob, result: WaveformResult, bins = result.peaks.length): void {
  const key = waveformCacheKey(file, bins);
  waveformCache.delete(key);
  waveformCache.set(key, { ...result, peaks: result.peaks.slice() });
  while (waveformCache.size > WAVEFORM_CACHE_LIMIT) {
    const oldest = waveformCache.keys().next().value;
    if (oldest === undefined) break;
    waveformCache.delete(oldest);
  }
}

/** Read the cached peak nearest a file-local time without exposing cache storage. */
export function waveformPeakAt(result: WaveformResult, time: number): number {
  if (!result.peaks.length || !Number.isFinite(time) || result.duration <= 0) return 0;
  const position = Math.max(0, Math.min(0.999999, time / result.duration));
  return result.peaks[Math.min(result.peaks.length - 1, Math.floor(position * result.peaks.length))] ?? 0;
}

/** Allocation-free peak lookup for render-loop consumers such as the mixer meter. */
export function cachedWaveformPeakAt(file: Blob, time: number, bins = 1024): number | null {
  const result = waveformCache.get(waveformCacheKey(file, bins));
  return result ? waveformPeakAt(result, time) : null;
}

/**
 * Decode the primary audio track incrementally using the installed MediaBunny
 * WebCodecs pipeline. Only one small PCM channel chunk and the output bins are
 * held by this function; it does not decode the entire file into an AudioBuffer.
 * The decoder may buffer packets internally. It must be run in a browser that
 * supports the source codec. A 30-minute recording still requires a full decode.
 */
export async function extractWaveform(file: Blob, options: WaveformOptions = {}): Promise<WaveformResult> {
  const signal = options.signal;
  const abortError = () => new DOMException("Waveform extraction stopped.", "AbortError");
  if (signal?.aborted) throw abortError();
  const { Input, BlobSource, ALL_FORMATS, AudioSampleSink } = await import("mediabunny");
  if (signal?.aborted) throw abortError();
  const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS });
  const abort = () => input.dispose();
  signal?.addEventListener("abort", abort, { once: true });
  try {
    const track = await input.getPrimaryAudioTrack();
    if (!track) throw new Error("This file has no audio track.");
    if (!(await track.canDecode())) throw new Error("This browser cannot decode the audio format.");
    const startTime = await input.getFirstTimestamp([track]);
    const endTime = await input.computeDuration([track]);
    const duration = endTime - startTime;
    const output = new WaveformAccumulator(duration, options.bins ?? 1024);
    const sink = new AudioSampleSink(track);
    let chunks = 0;
    for await (const sample of sink.samples()) {
      try {
        if (signal?.aborted) throw abortError();
        validateWaveformSample(sample.numberOfChannels, sample.sampleRate);
        const CHUNK_FRAMES = 16384;
        for (let offset = 0; offset < sample.numberOfFrames; offset += CHUNK_FRAMES) {
          if (signal?.aborted) throw abortError();
          const size = Math.min(CHUNK_FRAMES, sample.numberOfFrames - offset);
          const pcm = new Float32Array(size);
          for (let channel = 0; channel < sample.numberOfChannels; channel += 1) {
            sample.copyTo(pcm, { planeIndex: channel, format: "f32-planar", frameOffset: offset, frameCount: size });
            output.add(pcm, sample.timestamp - startTime + offset / sample.sampleRate, sample.sampleRate);
          }
          if (++chunks % 64 === 0) await new Promise<void>((resolve) => setTimeout(resolve, 0));
        }
        options.onProgress?.(Math.max(0, Math.min(1, (sample.timestamp + sample.duration - startTime) / duration)));
      } finally { sample.close(); }
    }
    if (signal?.aborted) throw abortError();
    options.onProgress?.(1);
    return { peaks: output.peaks, duration, startTime };
  } catch (error) {
    if (signal?.aborted) throw abortError();
    throw error;
  } finally {
    signal?.removeEventListener("abort", abort);
    input.dispose();
  }
}
