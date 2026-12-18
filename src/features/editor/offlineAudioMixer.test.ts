import { describe, expect, it } from "vitest";
import { clipPcm, mixPlanarStereo, openOfflineLayers, validateOfflineLayer } from "./offlineAudioMixer";
import { audioEnvelope } from "./audioEnvelope";
import type { Input } from "mediabunny";
import type { Layer } from "./doc";

describe("offline audio block mixing", () => {
  it("rejects malformed layer timing before decoder setup", () => {
    const layer: Layer = { id: "bad", file: new File([], "bad.wav"), url: "", gain: 1, at: 0, seconds: 2, sourceStart: 1, sourceDuration: 2 };
    expect(() => validateOfflineLayer(layer)).toThrow(/source range/);
    expect(() => validateOfflineLayer({ ...layer, sourceDuration: undefined, seconds: 0 })).toThrow(/timing/);
  });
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

it("rejects an invalid master gain before opening decoder inputs", async () => {
  let opened = 0;
  class FakeInput { constructor() { opened += 1; } }
  const media = { Input: FakeInput, BlobSource: class {}, AudioSampleSink: class {}, ALL_FORMATS: [] } as unknown as typeof import("mediabunny");
  const layer: Layer = { id: "preflight", file: new File([], "preflight.wav"), url: "", gain: 1, at: 0, seconds: 1 };
  await expect(openOfflineLayers(media, [layer], new Set<Input>(), () => {}, Number.NaN)).rejects.toThrow(/master gain/);
  expect(opened).toBe(0);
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

it("duplicates mono planes before stateful audio processing", async () => {
  class FakeInput {
    async getPrimaryAudioTrack() { return { canDecode: async () => true }; }
    async getFirstTimestamp() { return 0; }
    dispose() {}
  }
  class FakeSink {
    async *samples() {
      yield { timestamp: 0, duration: 0.4, numberOfChannels: 1, numberOfFrames: 4, sampleRate: 10,
        copyTo(target: Float32Array) { target.fill(0.8); }, close() {} };
    }
  }
  const media = { Input: FakeInput, BlobSource: class {}, AudioSampleSink: FakeSink, ALL_FORMATS: [] } as unknown as typeof import("mediabunny");
  const layer: Layer = { id: "mono-dsp", file: new File([], "mono.wav"), url: "", gain: 1, at: 0, seconds: 0.4, processing: { low: 1 } };
  const mixer = await openOfflineLayers(media, [layer], new Set<Input>(), () => {});
  const block = new Float32Array(8);
  await mixer.mix(block, 0, 10);
  expect([...block.slice(0, 4)]).toEqual([...block.slice(4)]);
  await mixer.close();
});

it("rejects a malformed non-finite audio timestamp origin", async () => {
  class FakeInput {
    async getPrimaryAudioTrack() { return { canDecode: async () => true }; }
    async getFirstTimestamp() { return Number.NaN; }
    dispose() {}
  }
  const media = { Input: FakeInput, BlobSource: class {}, AudioSampleSink: class {}, ALL_FORMATS: [] } as unknown as typeof import("mediabunny");
  const layer: Layer = { id: "bad-origin", file: new File([], "bad-origin.wav"), url: "", gain: 1, at: 0, seconds: 1 };
  const mixer = await openOfflineLayers(media, [layer], new Set<Input>(), () => {});
  await expect(mixer.mix(new Float32Array(10), 0, 10)).rejects.toThrow(/invalid timestamp origin/);
  await mixer.close();
});

it("applies pan automation per output frame instead of per decoder chunk", async () => {
  class FakeInput {
    async getPrimaryAudioTrack() { return { canDecode: async () => true }; }
    async getFirstTimestamp() { return 0; }
    dispose() {}
  }
  class FakeSink {
    async *samples() {
      yield { timestamp: 0, duration: 1, numberOfChannels: 1, numberOfFrames: 10, sampleRate: 10,
        copyTo(target: Float32Array) { target.fill(1); }, close() {} };
    }
  }
  const media = { Input: FakeInput, BlobSource: class {}, AudioSampleSink: FakeSink, ALL_FORMATS: [] } as unknown as typeof import("mediabunny");
  const layer: Layer = {
    id: "pan-ramp", file: new File([], "pan.wav"), url: "", gain: 1, at: 0, seconds: 1,
    panKeyframes: [
      { time: 0, value: -1, interpolation: "linear" },
      { time: 1, value: 1, interpolation: "linear" },
    ],
  };
  const mixer = await openOfflineLayers(media, [layer], new Set<Input>(), () => {});
  const block = new Float32Array(20);
  await mixer.mix(block, 0, 10);
  // Planar stereo: hard-left at t=0, then a gradually widening right.
  expect(block[0]).toBeCloseTo(1);
  expect(block[10]).toBeCloseTo(0);
  expect(block[9]).toBeCloseTo(0.2);
  expect(block[19]).toBeCloseTo(1);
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
