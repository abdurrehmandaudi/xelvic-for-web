import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Piece, Recipe } from "./doc";

const observed = vi.hoisted(() => ({ frames: [] as number[], sourceTimes: [] as number[], audio: [] as number[], peak: [] as number[], fills: [] as string[], closed: 0, disposed: 0, cancelled: 0, failStart: false, failVideo: false, failAudio: false, failProbeVideo: false, failProbeAudio: false, noAudio: false, undecodable: false, origin: 0, probeBlocked: false, probeRelease: undefined as (() => void) | undefined }));
vi.mock("mediabunny", () => {
  class Input {
    async getPrimaryVideoTrack() { return { canDecode: async () => true }; }
    async getPrimaryAudioTrack() { if (observed.probeBlocked) await new Promise<void>(resolve => { observed.probeRelease = resolve; }); return observed.noAudio ? null : { canDecode: async () => !observed.undecodable, getNumberOfChannels: async () => 2, getSampleRate: async () => 10 }; }
    async getFirstTimestamp() { return observed.origin; }
    dispose() { observed.disposed += 1; }
  }
  class Output {
    state = "pending";
    target: { buffer: ArrayBuffer | null };
    constructor(options: { target: { buffer: ArrayBuffer | null } }) { this.target = options.target; }
    addVideoTrack() { /* track registered */ }
    addAudioTrack() { /* track registered */ }
    async start() { this.state = "started"; if (observed.failStart) throw new Error("muxer startup failed"); }
    async cancel() { this.state = "canceled"; observed.cancelled += 1; }
    async finalize() { this.target.buffer = new ArrayBuffer(16); this.state = "finalized"; }
  }
  class CanvasSource { async add(time: number) { if (observed.failVideo) throw new Error("video encoder failed"); observed.frames.push(time); } }
  class AudioSampleSource { async add(sample: { timestamp: number; data: Float32Array }) { if (observed.failAudio) throw new Error("audio encoder failed"); observed.audio.push(sample.timestamp); observed.peak.push(Math.max(...sample.data)); } }
  class AudioSample {
    timestamp: number;
    data: Float32Array;
    constructor(init: { timestamp: number; data: Float32Array }) { this.timestamp = init.timestamp; this.data = init.data; }
    close() { observed.closed += 1; }
  }
  class VideoSampleSink {
    async getSample(time?: number) { if (time !== undefined) observed.sourceTimes.push(time); return { displayWidth: 2, displayHeight: 2, draw() {}, close() { observed.closed += 1; } }; }
    async *samplesAtTimestamps(timestamps: Iterable<number> | AsyncIterable<number>) {
      for await (const time of timestamps) {
        observed.sourceTimes.push(time);
        yield await this.getSample();
      }
    }
  }
  class AudioSampleSink {
    async *samples() {
      yield { timestamp: 0, sampleRate: 10, numberOfChannels: 2, numberOfFrames: 10,
        copyTo(target: Float32Array) { target.fill(0.5); },
        close() { observed.closed += 1; } };
    }
  }
  return { Input, Output, CanvasSource, AudioSampleSource, AudioSample, VideoSampleSink, AudioSampleSink,
    BlobSource: class {}, BufferTarget: class { buffer: ArrayBuffer | null = null; }, Mp4OutputFormat: class {},
    ALL_FORMATS: [], canEncodeVideo: async () => { if (observed.failProbeVideo) throw new TypeError("unsupported video"); return true; }, canEncodeAudio: async () => { if (observed.failProbeAudio) throw new TypeError("unsupported audio"); return true; } };
});

const { exportOfflinePrototype } = await import("./offlineExport");
const clip = (muted: boolean): Piece => ({ id: "a", file: new File([], "a.mp4"), url: "blob:a", span: 1, start: 0, end: 1, speed: 1, muted, width: 2, height: 2 });
const recipe = (muted: boolean): Recipe => ({ pieces: [clip(muted)], words: [], look: "original", music: [], voice: null });

beforeEach(() => {
  observed.frames.length = 0; observed.sourceTimes.length = 0; observed.audio.length = 0; observed.peak.length = 0; observed.fills.length = 0; observed.closed = 0; observed.disposed = 0; observed.cancelled = 0; observed.failStart = false; observed.failVideo = false; observed.failAudio = false; observed.failProbeVideo = false; observed.failProbeAudio = false; observed.noAudio = false; observed.undecodable = false; observed.origin = 0; observed.probeBlocked = false; observed.probeRelease = undefined;
  vi.stubGlobal("document", { createElement: () => ({ getContext: () => ({ fillRect() {}, get fillStyle() { return observed.fills.at(-1) ?? ""; }, set fillStyle(value: string) { observed.fills.push(value); } }) }) });
});
afterEach(() => vi.unstubAllGlobals());

describe("offline export orchestration with fake codecs", () => {
  it("normalizes thrown video capability probes into an actionable preflight error", async () => {
    observed.failProbeVideo = true;
    await expect(exportOfflinePrototype(recipe(true), { width: 2, height: 2, fps: 2 })).rejects.toThrow(/cannot encode.*H\.264/i);
    expect(observed.frames).toEqual([]);
  });
  it("normalizes thrown audio capability probes into an actionable preflight error", async () => {
    observed.failProbeAudio = true;
    await expect(exportOfflinePrototype(recipe(false), { width: 2, height: 2, fps: 2 })).rejects.toThrow(/cannot encode.*AAC/i);
    expect(observed.frames).toEqual([]);
  });
  it("passes explicit frame timestamps and original audio to the muxer", async () => {
    const file = await exportOfflinePrototype(recipe(false), { width: 2, height: 2, fps: 2 });
    expect(file.type).toBe("video/mp4");
    expect(file.size).toBe(16);
    expect(observed.frames).toEqual([0, 0.5]);
    expect(observed.sourceTimes).toEqual([0, 0.5]);
    expect(observed.audio[0]).toBe(0);
    expect(observed.audio.length).toBeGreaterThan(1);
    expect(observed.closed).toBeGreaterThan(4);
    expect(observed.disposed).toBeGreaterThan(0);
  });
  it("honours cancellation while probing a long project's audio tracks", async () => {
    observed.probeBlocked = true;
    const controller = new AbortController();
    const pending = exportOfflinePrototype(recipe(false), { width: 2, height: 2, fps: 2, signal: controller.signal });
    await Promise.resolve();
    controller.abort();
    observed.probeRelease?.();
    await expect(pending).rejects.toMatchObject({ name: "AbortError" });
  });
  it("rebases a non-zero source timestamp origin onto a zero-based VFR-safe output clock", async () => {
    observed.origin = 37.25;
    await exportOfflinePrototype(recipe(true), { width: 2, height: 2, fps: 2 });
    expect(observed.frames).toEqual([0, 0.5]);
    expect(observed.sourceTimes).toEqual([37.25, 37.75]);
  });
  it("rejects a non-finite original media timestamp origin before encoding audio", async () => {
    observed.origin = Number.NaN;
    await expect(exportOfflinePrototype(recipe(false), { width: 2, height: 2, fps: 2 })).rejects.toThrow(/invalid timestamp origin/);
  });
  it("uses the recipe canvas background for encoded frames", async () => {
    await exportOfflinePrototype({ ...recipe(true), background: "#14213d" }, { width: 2, height: 2, fps: 2 });
    expect(observed.fills).toContain("#14213d");
  });
  it("does not manufacture an audio track for a video-only source", async () => {
    observed.noAudio = true;
    const progress: number[] = [];
    await exportOfflinePrototype(recipe(false), { width: 2, height: 2, fps: 2, rangeStart: 0, rangeEnd: 0.5, onProgress: value => progress.push(value) });
    expect(observed.audio).toEqual([]);
    expect(observed.frames).toEqual([0]);
    expect(progress.some(value => value > 0.7 && value < 0.99)).toBe(true);
  });
  it("rejects a required audio layer when its source has no audio track", async () => {
    observed.noAudio = true;
    const music = { id: "music", file: new File([], "missing.wav"), url: "blob:missing", gain: 1, at: 0, seconds: 0.5 };
    await expect(exportOfflinePrototype({ ...recipe(true), music: [music] }, { width: 2, height: 2, fps: 2 })).rejects.toThrow(/missing\.wav/);
  });
  it("rejects an undecodable original audio track during preflight", async () => {
    observed.undecodable = true;
    await expect(exportOfflinePrototype(recipe(false), { width: 2, height: 2, fps: 2 })).rejects.toThrow(/original audio track/);
    expect(observed.frames).toEqual([]);
    expect(observed.audio).toEqual([]);
  });
  it("rebases a selected export range for video and audio", async () => {
    await exportOfflinePrototype(recipe(false), { width: 2, height: 2, fps: 2, rangeStart: 0.5, rangeEnd: 1 });
    expect(observed.frames).toEqual([0]);
    expect(observed.sourceTimes).toEqual([0.5]);
    expect(observed.audio[0]).toBe(0);
  });
  it("cancels output and releases input after an in-progress cancellation", async () => {
    const controller = new AbortController();
    await expect(exportOfflinePrototype(recipe(true), { width: 2, height: 2, fps: 2, signal: controller.signal, onProgress: () => controller.abort() })).rejects.toMatchObject({ name: "AbortError" });
    expect(observed.cancelled).toBeGreaterThan(0);
    expect(observed.disposed).toBeGreaterThan(0);
  });
  it("cancels a muxer that fails after acquiring the output stream during startup", async () => {
    observed.failStart = true;
    await expect(exportOfflinePrototype(recipe(true), { width: 2, height: 2, fps: 2 })).rejects.toThrow("muxer startup failed");
    expect(observed.cancelled).toBeGreaterThan(0);
  });
  it("places audio after a muted first clip on the common project clock", async () => {
    const first = clip(true), second = { ...clip(false), id: "b" };
    await exportOfflinePrototype({ ...recipe(true), pieces: [first, second] }, { width: 2, height: 2, fps: 2 });
    expect(observed.frames).toEqual([0, 0.5, 1, 1.5]);
    expect(observed.audio.some(time => Math.abs(time - 1) < 1e-9)).toBe(true);
    expect(observed.peak[0]).toBe(0);
    expect(observed.peak[observed.audio.findIndex(time => Math.abs(time - 1) < 1e-9)]).toBeGreaterThan(0);
  });
  it("cancels and settles audio when the video branch fails", async () => {
    observed.failVideo = true;
    await expect(exportOfflinePrototype(recipe(false), { width: 2, height: 2, fps: 2 })).rejects.toThrow("video encoder failed");
    expect(observed.cancelled).toBeGreaterThan(0);
    expect(observed.disposed).toBeGreaterThan(0);
  });
  it("cancels and settles video when the audio branch fails", async () => {
    observed.failAudio = true;
    await expect(exportOfflinePrototype(recipe(false), { width: 2, height: 2, fps: 2 })).rejects.toThrow("audio encoder failed");
    expect(observed.cancelled).toBeGreaterThan(0);
    expect(observed.disposed).toBeGreaterThan(0);
  });
  it("reports monotonic staged progress and reserves completion for finalization", async () => {
    const progress: number[] = [];
    await exportOfflinePrototype(recipe(false), { width: 2, height: 2, fps: 2, onProgress: value => progress.push(value) });
    expect(progress.at(-1)).toBe(1);
    expect(progress.every((value, index) => index === 0 || value >= progress[index - 1])).toBe(true);
    expect(progress.some(value => value > 0 && value < 0.99)).toBe(true);
  });
});
