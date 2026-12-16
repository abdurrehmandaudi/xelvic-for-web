import { describe, expect, it } from "vitest";
import { clipPcm, mixPlanarStereo, openOfflineLayers } from "./offlineAudioMixer";
import { audioEnvelope } from "./audioEnvelope";
import type { Input } from "mediabunny";
import type { Layer } from "./doc";

describe("offline audio block mixing", () => {
  it("sums stereo tracks at their scheduled offsets with gain and fades", () => {
    const data = new Float32Array(8);
    const envelope = audioEnvelope(4, 0.5, 2, 0);
    mixPlanarStereo(data, [Float32Array.from([1, 1, 1]), Float32Array.from([0.5, 0.5, 0.5])], 1, 0, i => envelope.valueAt(i - 1));
    expect([...data]).toEqual([0, 0, 0.25, 0.5, 0, 0, 0.125, 0.25]);
  });
  it("clips after summing, so layer order does not change the mix", () => {
    const data = Float32Array.from([0.8, 0.8]);
    mixPlanarStereo(data, [Float32Array.from([0.7]), Float32Array.from([0.7])], 0, 0, () => 1);
    mixPlanarStereo(data, [Float32Array.from([-0.6]), Float32Array.from([-0.6])], 0, 0, () => 1);
    clipPcm(data);
    expect(data[0]).toBeCloseTo(0.9);
    expect(data[1]).toBeCloseTo(0.9);
  });
  it("rejects mismatched channels", () => {
    expect(() => mixPlanarStereo(new Float32Array(4), [new Float32Array(2)], 0, 0, () => 1)).toThrow();
  });
  it("rejects non-finite automation gains before they poison PCM", () => {
    expect(() => mixPlanarStereo(new Float32Array(2), [Float32Array.from([1]), Float32Array.from([1])], 0, 0, () => Number.NaN)).toThrow(/gain must be finite/);
  });
  it("applies master gain to the complete sum before limiting", () => {
    const data = Float32Array.from([1.5, -1.5, 0.5, -0.5]);
    clipPcm(data, 0.5);
    expect([...data]).toEqual([0.75, -0.75, 0.25, -0.25]);
    expect(() => clipPcm(data, NaN)).toThrow();
  });
});

it("mixes more than eight overlapping layers and releases decoders outside their active intervals", async () => {
  let opened = 0, disposed = 0;
  class FakeInput {
    constructor() { opened += 1; }
    async getPrimaryAudioTrack() { return { canDecode: async () => true }; }
    async getFirstTimestamp() { return 0; }
    dispose() { disposed += 1; }
  }
  class FakeSink {
    async *samples() {
      yield { timestamp: 0, duration: 1, numberOfChannels: 1, numberOfFrames: 10, sampleRate: 10,
        copyTo(target: Float32Array) { target.fill(0.05); }, close() {} };
    }
  }
  const media = { Input: FakeInput, BlobSource: class {}, AudioSampleSink: FakeSink, ALL_FORMATS: [] } as unknown as typeof import("mediabunny");
  const layer = (id: string, at: number): Layer => ({ id, file: new File([], `${id}.wav`), url: `blob:${id}`, gain: 1, at, seconds: 1 });
  const inputs = new Set<Input>();
  const mixer = await openOfflineLayers(media, [...Array.from({ length: 9 }, (_, i) => layer(`${i}`, 0)), layer("later", 2)], inputs, () => {});
  expect(opened).toBe(0);
  const first = new Float32Array(10);
  await mixer.mix(first, 0, 10);
  expect(first[0]).toBeCloseTo(0.45);
  expect(opened).toBe(9);
  expect(inputs.size).toBe(9);
  await mixer.mix(new Float32Array(10), 0.5, 10);
  expect(disposed).toBe(9);
  expect(inputs.size).toBe(0);
  const later = new Float32Array(10);
  await mixer.mix(later, 2, 10);
  expect(later[0]).toBeCloseTo(0.05);
  expect(opened).toBe(10);
  await mixer.close();
  expect(disposed).toBe(10);
  expect(inputs.size).toBe(0);
});

it("releases already-opened and failed inputs after a decoder error", async () => {
  let opened = 0, disposed = 0;
  class FakeInput {
    readonly index = opened++;
    async getPrimaryAudioTrack() { return { canDecode: async () => this.index === 0 }; }
    async getFirstTimestamp() { return 0; }
    dispose() { disposed++; }
  }
  class FakeSink {
    async *samples() {
      yield { timestamp: 0, duration: 1, numberOfChannels: 1, numberOfFrames: 10, sampleRate: 10,
        copyTo(target: Float32Array) { target.fill(0.05); }, close() {} };
    }
  }
  const media = { Input: FakeInput, BlobSource: class {}, AudioSampleSink: FakeSink, ALL_FORMATS: [] } as unknown as typeof import("mediabunny");
  const layer = (id: string): Layer => ({ id, file: new File([], `${id}.wav`), url: "", gain: 1, at: 0, seconds: 1 });
  const inputs = new Set<Input>();
  const mixer = await openOfflineLayers(media, [layer("first"), layer("bad")], inputs, () => {});
  try { await expect(mixer.mix(new Float32Array(10), 0, 10)).rejects.toThrow("bad.wav"); }
  finally { await mixer.close(); }
  expect(disposed).toBe(2);
  expect(inputs.size).toBe(0);
});

it("keeps delayed container audio aligned to its project start", async () => {
  class FakeInput {
    async getPrimaryAudioTrack() { return { canDecode: async () => true }; }
    async getFirstTimestamp() { return 2; }
    dispose() {}
  }
  class FakeSink {
    async *samples() {
      yield { timestamp: 2, duration: 1, numberOfChannels: 1, numberOfFrames: 10, sampleRate: 10,
        copyTo(target: Float32Array) { target.fill(0.75); }, close() {} };
    }
  }
  const media = { Input: FakeInput, BlobSource: class {}, AudioSampleSink: FakeSink, ALL_FORMATS: [] } as unknown as typeof import("mediabunny");
  const layer: Layer = { id: "delayed", file: new File([], "delayed.wav"), url: "", gain: 1, at: 1, seconds: 1 };
  const mixer = await openOfflineLayers(media, [layer], new Set<Input>(), () => {});
  const before = new Float32Array(10);
  await mixer.mix(before, 0, 10);
  expect(Math.max(...before)).toBe(0);
  const aligned = new Float32Array(10);
  await mixer.mix(aligned, 1, 10);
  expect(aligned[0]).toBeCloseTo(0.75);
  await mixer.close();
});

it("skips an optional overlay audio track that cannot be decoded", async () => {
  let disposed = 0;
  class FakeInput {
    async getPrimaryAudioTrack() { throw new Error("unsupported optional audio"); }
    dispose() { disposed += 1; }
  }
  const media = { Input: FakeInput, BlobSource: class {}, AudioSampleSink: class {}, ALL_FORMATS: [] } as unknown as typeof import("mediabunny");
  const layer: Layer = { id: "overlay", file: new File([], "overlay.mp4"), url: "", gain: 1, at: 0, seconds: 1, optionalAudio: true };
  const inputs = new Set<Input>();
  const mixer = await openOfflineLayers(media, [layer], inputs, () => {});
  const block = new Float32Array(10);
  await mixer.mix(block, 0, 10);
  expect([...block].every(value => value === 0)).toBe(true);
  expect(disposed).toBe(1);
  await mixer.close();
});
