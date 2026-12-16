import type { AudioSample, AudioSampleSink, Input } from "mediabunny";
import { audioEnvelope } from "./audioEnvelope";
import { prepareLayerGain, prepareLayerPan } from "./layerGain";
import type { Layer } from "./doc";

type Media = typeof import("mediabunny");

/** Add an interleaved-in-time planar stereo block, with clipping at ±1. */
export function mixPlanarStereo(base: Float32Array, addition: readonly Float32Array[], first: number, offset: number, gain: (index: number) => number): void {
  const frames = base.length / 2;
  if (!Number.isInteger(frames) || addition.length !== 2 || addition[0].length !== addition[1].length || first < 0 || offset < 0) throw new RangeError("Invalid audio block.");
  const count = Math.min(frames - first, addition[0].length - offset);
  for (let i = 0; i < count; i += 1) {
    const factor = gain(first + i);
    // A malformed automation curve must fail before it contaminates the
    // entire encoded track with NaNs.  The encoder otherwise accepts the
    // poisoned PCM and produces a file whose audio silently disappears.
    if (!Number.isFinite(factor)) throw new RangeError("Audio gain must be finite.");
    for (let channel = 0; channel < 2; channel += 1) {
      const index = channel * frames + first + i;
      base[index] += (addition[channel][offset + i] || 0) * factor;
    }
  }
}

/** Clips once after all tracks are summed, avoiding order-dependent mixing. */
export function clipPcm(data: Float32Array, masterGain = 1): void {
  if (!Number.isFinite(masterGain) || masterGain < 0 || masterGain > 1) throw new RangeError("Invalid master gain.");
  for (let i = 0; i < data.length; i += 1) data[i] = Math.max(-1, Math.min(1, data[i] * masterGain));
}

class LayerCursor {
  private current: AudioSample | null = null;
  private ended = false;
  private readonly gainAt;
  private readonly panAt;

  constructor(private readonly layer: Layer, private readonly origin: number, private readonly iterator: AsyncGenerator<AudioSample, void, unknown>) {
    this.gainAt = prepareLayerGain(layer);
    this.panAt = prepareLayerPan(layer);
  }

  async mix(block: Float32Array, timestamp: number, rate: number, checkAbort: () => void): Promise<void> {
    const frames = block.length / 2;
    let offset = Math.max(0, Math.ceil((this.layer.at - timestamp) * rate - 1e-7));
    const limit = Math.min(frames, Math.ceil((this.layer.at + this.layer.seconds - timestamp) * rate - 1e-7));
    while (offset < limit && !this.ended) {
      checkAbort();
      const sourceTime = this.origin + (this.layer.sourceStart ?? 0) + timestamp + offset / rate - this.layer.at;
      while (!this.ended && (!this.current || sourceTime >= this.current.timestamp + this.current.duration - 1e-9)) {
        this.current?.close(); this.current = null;
        const next = await this.iterator.next();
        if (next.done) this.ended = true; else this.current = next.value;
      }
      const sample = this.current;
      if (!sample) break;
      if (sample.numberOfChannels < 1 || sample.numberOfChannels > 2 || sample.sampleRate <= 0) throw new Error("Only mono and stereo added audio is supported.");
      if (sourceTime < sample.timestamp) {
        offset = Math.min(limit, Math.max(offset + 1, Math.ceil((sample.timestamp - this.origin - (this.layer.sourceStart ?? 0) + this.layer.at - timestamp) * rate - 1e-7)));
        continue;
      }
      const last = Math.min(limit, Math.ceil((sample.timestamp + sample.duration - this.origin - (this.layer.sourceStart ?? 0) + this.layer.at - timestamp) * rate - 1e-7));
      if (last <= offset) { offset += 1; continue; }
      // Limit each copy regardless of encoded packet size. Nearest-sample
      // mapping is fast and bounded but does not provide high-quality SRC.
      const end = Math.min(last, offset + 4096);
      const sourceFirst = Math.max(0, Math.floor((sourceTime - sample.timestamp) * sample.sampleRate + 1e-7));
      const sourceLast = Math.min(sample.numberOfFrames, Math.ceil((this.origin + (this.layer.sourceStart ?? 0) + timestamp + (end - 1) / rate - this.layer.at - sample.timestamp) * sample.sampleRate + 1e-7) + 1);
      const sourceCount = sourceLast - sourceFirst;
      if (sourceCount <= 0) { offset = end; continue; }
      if (sourceCount > 16384) throw new Error("Audio sample rate is unsupported.");
      const planes = Array.from({ length: sample.numberOfChannels }, (_, channel) => {
        const data = new Float32Array(sourceCount);
        sample.copyTo(data, { planeIndex: channel, format: "f32-planar", frameOffset: sourceFirst, frameCount: sourceCount });
        return data;
      });
      if (planes.length === 1) planes.push(planes[0]);
      const mapped = [new Float32Array(end - offset), new Float32Array(end - offset)];
      for (let i = offset; i < end; i += 1) {
        const t = this.origin + (this.layer.sourceStart ?? 0) + timestamp + i / rate - this.layer.at;
        const sourceIndex = Math.max(0, Math.min(sourceCount - 1, Math.floor((t - sample.timestamp) * sample.sampleRate + 1e-7) - sourceFirst));
        mapped[0][i - offset] = planes[0][sourceIndex]; mapped[1][i - offset] = planes[1][sourceIndex];
      }
      const pan = this.panAt(timestamp + offset / rate);
      const left = pan > 0 ? 1 - pan : 1;
      const right = pan < 0 ? 1 + pan : 1;
      for (let i = 0; i < mapped[0].length; i += 1) { mapped[0][i] *= left; mapped[1][i] *= right; }
      mixPlanarStereo(block, mapped, offset, 0, i => this.gainAt(timestamp + i / rate));
      offset = end;
    }
  }

  async close(): Promise<void> { this.current?.close(); this.current = null; await this.iterator.return(); }
}

/** Open bounded decoder streams; inputs are owned and disposed by caller. */
export async function openOfflineLayers(media: Media, layers: readonly Layer[], inputs: Set<Input>, checkAbort: () => void, masterGain = 1): Promise<{ mix: (block: Float32Array, timestamp: number, rate: number) => Promise<void>; close: () => Promise<void> }> {
  const entries: { layer: Layer; cursor?: LayerCursor; input?: Input; finished: boolean }[] = layers.map(layer => {
    checkAbort();
    if (!Number.isFinite(layer.at) || layer.at < 0 || !Number.isFinite(layer.sourceStart ?? 0) || (layer.sourceStart ?? 0) < 0) throw new Error("Invalid audio layer start.");
    if (!Number.isFinite(layer.pan ?? 0) || (layer.pan ?? 0) < -1 || (layer.pan ?? 0) > 1) throw new Error("Invalid audio layer pan.");
    audioEnvelope(layer.seconds, layer.gain, layer.fadeIn, layer.fadeOut);
    return { layer, finished: false };
  });
  const release = async (entry: typeof entries[number]) => {
    try { await entry.cursor?.close(); }
    finally {
      entry.cursor = undefined;
      if (entry.input) { entry.input.dispose(); inputs.delete(entry.input); entry.input = undefined; }
      entry.finished = true;
    }
  };
  return {
    mix: async (block, timestamp, rate) => {
      const blockEnd = timestamp + block.length / 2 / rate;
      for (const entry of entries) {
        const { layer } = entry;
        if (entry.finished) continue;
        if (timestamp >= layer.at + layer.seconds) { await release(entry); continue; }
        if (blockEnd <= layer.at) continue;
        checkAbort();
        if (!entry.cursor) {
          try {
            const input = new media.Input({ source: new media.BlobSource(layer.file), formats: media.ALL_FORMATS });
            entry.input = input;
            inputs.add(input);
            const track = await input.getPrimaryAudioTrack();
            if (!track && layer.optionalAudio) { await release(entry); continue; }
            if (!track || !(await track.canDecode())) {
              if (layer.optionalAudio) { await release(entry); continue; }
              throw new Error(`The audio track ${layer.file.name} cannot be decoded.`);
            }
            // Container origin preserves delayed audio relative to its video.
            const origin = await input.getFirstTimestamp();
            const sink: AudioSampleSink = new media.AudioSampleSink(track);
            entry.cursor = new LayerCursor(layer, origin, sink.samples(origin + (layer.sourceStart ?? 0), origin + (layer.sourceStart ?? 0) + layer.seconds));
          } catch (error) {
            if (layer.optionalAudio) { await release(entry); continue; }
            throw error;
          }
        }
        await entry.cursor.mix(block, timestamp, rate, checkAbort);
        if (blockEnd >= layer.at + layer.seconds) await release(entry);
      }
      clipPcm(block, masterGain);
    },
    close: async () => {
      // A broken decoder must not prevent the remaining inputs from closing.
      const results = await Promise.allSettled(entries.map(entry => release(entry)));
      const failed = results.find((result): result is PromiseRejectedResult => result.status === "rejected");
      if (failed) throw failed.reason;
    },
  };
}
