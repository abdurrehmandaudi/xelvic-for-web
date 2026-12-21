import { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { exportOfflinePrototype } from "@/features/editor/offlineExport";
import type { Piece } from "@/features/editor/doc";
import { recipeToStudioProject } from "@/features/editor/recipeProjectAdapter";
import { applyExportTrackPolicy } from "@/features/editor/exportPolicy";
import { releaseExportFile } from "@/features/editor/exportFiles";
import { tr } from "@/i18n/live";

function App() {
  const [status, setStatus] = useState("Ready");
  const [url, setUrl] = useState("");
  const resultUrl = useRef("");
  const running = useRef(false);
  const abortRef = useRef<AbortController | null>(null);
  const [busy, setBusy] = useState(false);
  const [speed, setSpeed] = useState(2);
  const [lastLongRun] = useState(() => sessionStorage.getItem("studio-long-moving-status") ?? "");
  const showResult = (blob: Blob) => {
    const next = URL.createObjectURL(blob);
    if (resultUrl.current) URL.revokeObjectURL(resultUrl.current);
    resultUrl.current = next;
    setUrl(next);
  };
  useEffect(() => () => {
    // A QA route can be left while a long encoder is still running. Abort the
    // active operation before releasing its result URL so the encoder cannot
    // continue holding decoder/OPFS resources after the component unmounts.
    abortRef.current?.abort();
    running.current = false;
    if (resultUrl.current) URL.revokeObjectURL(resultUrl.current);
  }, []);
  async function exclusive(task: (signal: AbortSignal) => Promise<void>) {
    if (running.current) return;
    running.current = true;
    const controller = new AbortController();
    abortRef.current = controller;
    setBusy(true);
    try { await task(controller.signal); } finally { abortRef.current = null; running.current = false; setBusy(false); }
  }
  function cancel() {
    if (!running.current) return;
    abortRef.current?.abort();
    setStatus("Cancelling export…");
  }
  function throwIfAborted(signal?: AbortSignal) {
    if (signal?.aborted) throw new DOMException("The QA run was cancelled.", "AbortError");
  }
  async function run(signal?: AbortSignal) {
    let sourceUrl = "";
    let probe: HTMLVideoElement | undefined;
    let check: HTMLVideoElement | undefined;
    try {
      setStatus("Reading source");
      const blob = await fetch("/studio-qa-local.mp4", { signal }).then(response => { if (!response.ok) throw new Error("Fixture unavailable"); return response.blob(); });
      const source = new File([blob], "fixture.mp4", { type: "video/mp4" });
      probe = document.createElement("video");
      sourceUrl = URL.createObjectURL(source);
      const sourceVideo = probe;
      await new Promise<void>((resolve, reject) => { sourceVideo.onloadedmetadata = () => resolve(); sourceVideo.onerror = reject; sourceVideo.src = sourceUrl; });
      throwIfAborted(signal);
      const duration = Math.min(probe.duration, 5);
      const piece: Piece = { id: "p", file: source, url: sourceUrl, span: probe.duration, start: 0, end: duration, speed: 1, muted: false, width: probe.videoWidth, height: probe.videoHeight };
      setStatus("Encoding 0%");
      const output = await exportOfflinePrototype({ pieces: [piece], words: [], look: "original", music: [], voice: null }, { width: 640, height: 360, fps: 15, signal, onProgress: value => setStatus(`Encoding ${Math.round(value * 100)}%`) });
      const result = URL.createObjectURL(output);
      check = document.createElement("video");
      try {
        const outputVideo = check;
        await new Promise<void>((resolve, reject) => { outputVideo.onloadedmetadata = () => resolve(); outputVideo.onerror = reject; outputVideo.src = result; });
        setStatus(`Complete: ${output.size} bytes, ${check.duration.toFixed(3)} seconds, ${check.videoWidth}×${check.videoHeight}, expected ${duration.toFixed(3)} seconds`);
        showResult(output);
      } finally {
        URL.revokeObjectURL(result);
      }
    } catch (error) { setStatus(signal?.aborted ? "Cancelled" : `FAILED: ${error instanceof Error ? error.message : String(error)}`); }
    finally {
      for (const element of [probe, check]) {
        if (!element) continue;
        element.pause();
        element.removeAttribute("src");
        element.load();
      }
      if (sourceUrl) URL.revokeObjectURL(sourceUrl);
    }
  }
  async function runTone(signal?: AbortSignal) {
    let sourceUrl = "";
    let input: { dispose(): void } | undefined;
    try {
      setStatus("Generating known-tone fixture");
      const media = await import("mediabunny");
      const target = new media.BufferTarget();
      const output = new media.Output({ format: new media.Mp4OutputFormat({ fastStart: false }), target });
      const canvas = document.createElement("canvas"); canvas.width = 320; canvas.height = 180;
      const context = canvas.getContext("2d"); if (!context) throw new Error("Canvas unavailable");
      const videoSource = new media.CanvasSource(canvas, { codec: "avc", bitrate: 500_000 });
      const audioSource = new media.AudioBufferSource({ codec: "aac", bitrate: 128_000 });
      output.addVideoTrack(videoSource, { frameRate: 15 }); output.addAudioTrack(audioSource);
      await output.start();
      const buffer = new AudioBuffer({ length: 48000 * 3, numberOfChannels: 1, sampleRate: 48000 });
      const samples = buffer.getChannelData(0);
      for (let i = 24000; i < samples.length; i += 1) samples[i] = 0.3 * Math.sin(2 * Math.PI * 440 * i / 48000);
      await Promise.all([
        (async () => { for (let i = 0; i < 45; i += 1) { context.fillStyle = i < 8 ? "red" : "lime"; context.fillRect(0, 0, 320, 180); await videoSource.add(i / 15, 1 / 15); } })(),
        audioSource.add(buffer),
      ]);
      await output.finalize(); if (!target.buffer) throw new Error("Fixture empty");
      const source = new File([target.buffer], "tone-fixture.mp4", { type: "video/mp4" });
      sourceUrl = URL.createObjectURL(source);
      const piece: Piece = { id: "p", file: source, url: sourceUrl, span: 3, start: 0, end: 3, speed, muted: false, width: 320, height: 180 };
      setStatus("Encoding known-tone fixture");
      const result = await exportOfflinePrototype({ pieces: [piece], words: [], look: "original", music: [], voice: null }, { width: 320, height: 180, fps: 15, signal });
      const inspection = new media.Input({ source: new media.BlobSource(result), formats: media.ALL_FORMATS }); input = inspection;
      const track = await inspection.getPrimaryAudioTrack(); if (!track) throw new Error("Output has no audio track");
      const sink = new media.AudioSampleSink(track);
      let onset: number | null = null; let max = 0;
      for await (const sample of sink.samples()) {
        try {
          const data = new Float32Array(sample.numberOfFrames);
          sample.copyTo(data, { planeIndex: 0, format: "f32-planar" });
          for (let i = 0; i < data.length; i += 1) { const amplitude = Math.abs(data[i]); max = Math.max(max, amplitude); if (onset === null && amplitude > 0.04) onset = sample.timestamp + i / sample.sampleRate; }
        } finally { sample.close(); }
      }
      const video = await inspection.getPrimaryVideoTrack(); if (!video) throw new Error("Output has no video track");
      const videoSink = new media.VideoSampleSink(video);
      const colors: string[] = [];
      for (const time of [0.3 / speed, 0.8 / speed]) {
        const frame = await videoSink.getSample(time); if (!frame) throw new Error(`Missing frame at ${time}`);
        try { frame.draw(context, 0, 0, 320, 180); const pixel = context.getImageData(100, 100, 1, 1).data; colors.push(`${pixel[0]},${pixel[1]},${pixel[2]}`); } finally { frame.close(); }
      }
      setStatus(`Tone test ${speed}×: ${result.size} bytes; onset ${onset?.toFixed(3) ?? "none"}s (expected about ${(0.5 / speed).toFixed(3)}s), peak ${max.toFixed(3)}; early frame RGB ${colors[0]}, late frame RGB ${colors[1]}`);
      showResult(result);
    } catch (error) { setStatus(signal?.aborted ? "Cancelled" : `FAILED tone test: ${error instanceof Error ? error.message : String(error)}`); }
    finally { input?.dispose(); if (sourceUrl) URL.revokeObjectURL(sourceUrl); }
  }
  async function testMutedSource(signal?: AbortSignal) {
    const rate = 44100, samples = rate * 2;
    const bytes = new ArrayBuffer(44 + samples * 2), view = new DataView(bytes);
    const put = (at: number, text: string) => { for (let i = 0; i < text.length; i += 1) view.setUint8(at + i, text.charCodeAt(i)); };
    put(0, "RIFF"); view.setUint32(4, 36 + samples * 2, true); put(8, "WAVEfmt ");
    view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true);
    view.setUint32(24, rate, true); view.setUint32(28, rate * 2, true); view.setUint16(32, 2, true); view.setUint16(34, 16, true);
    put(36, "data"); view.setUint32(40, samples * 2, true);
    for (let i = 0; i < samples; i += 1) view.setInt16(44 + i * 2, Math.round(12000 * Math.sin(2 * Math.PI * 440 * i / rate)), true);
    const objectUrl = URL.createObjectURL(new Blob([bytes], { type: "audio/wav" }));
    const element = document.createElement("audio"); const audio = new AudioContext();
    try {
      element.src = objectUrl; element.loop = true; element.muted = false;
      const source = audio.createMediaElementSource(element); const analyser = audio.createAnalyser(); const silent = audio.createGain(); silent.gain.value = 0;
      source.connect(analyser); analyser.connect(silent); silent.connect(audio.destination);
      await audio.resume(); await element.play();
      const energy = async () => { await new Promise(resolve => setTimeout(resolve, 350)); const data = new Float32Array(analyser.fftSize); analyser.getFloatTimeDomainData(data); return Math.sqrt(data.reduce((sum, value) => sum + value * value, 0) / data.length); };
      const audible = await energy(); if (signal?.aborted) throw new DOMException("The QA run was cancelled.", "AbortError"); element.muted = true; const muted = await energy();
      setStatus(`MediaElementAudioSource test: unmuted RMS ${audible.toFixed(4)}, muted RMS ${muted.toFixed(4)}`);
    } catch (error) { setStatus(signal?.aborted ? "Cancelled" : `FAILED muted-source test: ${error instanceof Error ? error.message : String(error)}`); }
    finally { element.pause(); element.removeAttribute("src"); element.load(); URL.revokeObjectURL(objectUrl); await audio.close(); }
  }
  async function testManyLayers(signal?: AbortSignal) {
    let sourceUrl = "";
    let inspection: { dispose(): void } | undefined;
    try {
      setStatus("Exporting nine overlapping audio layers");
      const [videoBlob, audioBlob] = await Promise.all(["/studio-qa-local.mp4", "/studio-qa-880.wav"].map(path => fetch(path, { signal }).then(response => { if (!response.ok) throw new Error(`Missing ${path}`); return response.blob(); })));
      throwIfAborted(signal);
      const source = new File([videoBlob], "fixture.mp4", { type: "video/mp4" });
      const sound = new File([audioBlob], "tone.wav", { type: "audio/wav" });
      sourceUrl = URL.createObjectURL(source);
      const piece: Piece = { id: "p", file: source, url: sourceUrl, span: 5, start: 0, end: 2, speed: 1, muted: true, width: 320, height: 180 };
      const music = Array.from({ length: 9 }, (_, i) => ({ id: `layer-${i}`, file: sound, url: "", at: 0, seconds: 2, gain: 0.05 }));
      const result = await exportOfflinePrototype({ pieces: [piece], words: [], look: "original", music, voice: null }, { width: 320, height: 180, fps: 15, signal });
      const media = await import("mediabunny");
      const input = new media.Input({ source: new media.BlobSource(result), formats: media.ALL_FORMATS }); inspection = input;
      const track = await input.getPrimaryAudioTrack(); if (!track) throw new Error("Output has no audio track");
      let re = 0, im = 0, count = 0;
      for await (const sample of new media.AudioSampleSink(track).samples()) {
        try {
          const data = new Float32Array(sample.numberOfFrames); sample.copyTo(data, { planeIndex: 0, format: "f32-planar" });
          for (let i = 0; i < data.length; i++) {
            const t = sample.timestamp + i / sample.sampleRate;
            if (t >= 0.5 && t < 1.5) { const phase = 2 * Math.PI * 880 * t; re += data[i] * Math.cos(phase); im += data[i] * Math.sin(phase); count++; }
          }
        } finally { sample.close(); }
      }
      if (!count) throw new Error("No samples in inspection window");
      setStatus(`Nine-layer export: ${result.size} bytes; 880Hz amplitude ${(2 * Math.hypot(re, im) / count).toFixed(3)} (expected 0.113).`);
    } catch (error) { setStatus(signal?.aborted ? "Cancelled" : `FAILED nine-layer test: ${error instanceof Error ? error.message : String(error)}`); }
    finally { inspection?.dispose(); if (sourceUrl) URL.revokeObjectURL(sourceUrl); }
  }
  async function testHiddenOverlayAudio(signal?: AbortSignal) {
    let sourceUrl = "";
    let inspection: { dispose(): void } | undefined;
    try {
      setStatus("Generating hidden-overlay fixture");
      const media = await import("mediabunny");
      const target = new media.BufferTarget();
      const output = new media.Output({ format: new media.Mp4OutputFormat({ fastStart: false }), target });
      const canvas = document.createElement("canvas"); canvas.width = 320; canvas.height = 180;
      const context = canvas.getContext("2d"); if (!context) throw new Error("Canvas unavailable");
      const video = new media.CanvasSource(canvas, { codec: "avc", bitrate: 500_000 });
      const audio = new media.AudioBufferSource({ codec: "aac", bitrate: 128_000 });
      output.addVideoTrack(video, { frameRate: 15 }); output.addAudioTrack(audio); await output.start();
      const samples = new AudioBuffer({ length: 96000, numberOfChannels: 1, sampleRate: 48000 });
      const channel = samples.getChannelData(0);
      for (let i = 0; i < channel.length; i++) channel[i] = 0.25 * Math.sin(2 * Math.PI * 880 * i / 48000);
      await Promise.all([(async () => { for (let i = 0; i < 30; i++) { context.fillStyle = "red"; context.fillRect(0, 0, 320, 180); await video.add(i / 15, 1 / 15); } })(), audio.add(samples)]);
      await output.finalize(); if (!target.buffer) throw new Error("Fixture empty");
      const file = new File([target.buffer], "hidden-overlay.mp4", { type: "video/mp4" }); sourceUrl = URL.createObjectURL(file);
      const piece: Piece = { id: "p", file, url: sourceUrl, span: 2, start: 0, end: 2, speed: 1, muted: true, width: 320, height: 180 };
      const recipe = { pieces: [piece], words: [], look: "original", music: [], voice: null, overlays: [{ id: "overlay", file, url: sourceUrl, kind: "video" as const, audio: true, sourceDuration: 2, start: 0, end: 2, x: 0, y: 0, width: 1, height: 1 }] };
      const composition = recipeToStudioProject(recipe, { id: "qa", name: "qa", width: 320, height: 180 }).composition;
      for (const track of composition.tracks) track.hidden = true;
      setStatus("Exporting hidden video with audible overlay");
      const result = await exportOfflinePrototype(applyExportTrackPolicy(recipe, composition), { width: 320, height: 180, fps: 15, composition, signal });
      const input = new media.Input({ source: new media.BlobSource(result), formats: media.ALL_FORMATS }); inspection = input;
      const track = await input.getPrimaryAudioTrack(); if (!track) throw new Error("Output has no audio");
      let re = 0, im = 0, count = 0;
      for await (const sample of new media.AudioSampleSink(track).samples()) {
        try { const data = new Float32Array(sample.numberOfFrames); sample.copyTo(data, { planeIndex: 0, format: "f32-planar" });
          for (let i = 0; i < data.length; i++) { const t = sample.timestamp + i / sample.sampleRate; if (t >= 0.5 && t < 1.5) { const phase = 2 * Math.PI * 880 * t; re += data[i] * Math.cos(phase); im += data[i] * Math.sin(phase); count++; } }
        } finally { sample.close(); }
      }
      const videoTrack = await input.getPrimaryVideoTrack(); if (!videoTrack) throw new Error("Output has no video");
      const frame = await new media.VideoSampleSink(videoTrack).getSample(1); if (!frame) throw new Error("Output frame unavailable");
      try { frame.draw(context, 0, 0, 320, 180); } finally { frame.close(); }
      const pixel = context.getImageData(160, 90, 1, 1).data;
      setStatus(`Hidden-overlay export: RGB ${pixel[0]},${pixel[1]},${pixel[2]}; 880Hz amplitude ${count ? (2 * Math.hypot(re, im) / count).toFixed(3) : "missing"} (expected black and 0.25).`);
    } catch (error) { setStatus(signal?.aborted ? "Cancelled" : `FAILED hidden-overlay test: ${error instanceof Error ? error.message : String(error)}`); }
    finally { inspection?.dispose(); if (sourceUrl) URL.revokeObjectURL(sourceUrl); }
  }
  async function testLongMovingAudio(duration = 125, highQuality = false, signal?: AbortSignal) {
    let sourceUrl = "";
    let inspection: { dispose(): void } | undefined;
    let result: Blob | undefined;
    const report = (message: string) => {
      const memory = (performance as Performance & { memory?: { usedJSHeapSize: number } }).memory;
      const detail = `${message}${memory ? `; JS heap ${Math.round(memory.usedJSHeapSize / 1048576)} MiB` : ""}`;
      setStatus(detail);
      try { sessionStorage.setItem("studio-long-moving-status", detail); } catch { /* Diagnostic storage is optional. */ }
    };
    try {
      const media = await import("mediabunny");
      const target = new media.BufferTarget();
      const output = new media.Output({ format: new media.Mp4OutputFormat({ fastStart: false }), target });
      const canvas = document.createElement("canvas"); canvas.width = 320; canvas.height = 180;
      const context = canvas.getContext("2d"); if (!context) throw new Error("Canvas unavailable");
      const video = new media.CanvasSource(canvas, { codec: "avc", bitrate: 500_000 });
      const audio = new media.AudioBufferSource({ codec: "aac", bitrate: 128_000 });
      // Long QA fixtures only need enough motion to prove that the encoder is
      // not repeating a single frame. One frame per second keeps the 30-minute
      // stress path bounded while the exported stream is still encoded at the
      // requested delivery rate below.
      const fixtureFps = duration > 125 ? 1 : 5;
      const exportFps = duration > 125 ? 5 : 10;
      const outputWidth = highQuality ? 1080 : 320;
      const outputHeight = highQuality ? 608 : 180;
      const pulses = duration > 125 ? [1, 929, 1853] : [1, 61, 121];
      output.addVideoTrack(video, { frameRate: fixtureFps }); output.addAudioTrack(audio); await output.start();
      report(`Generating ${duration}-second moving/audio fixture`);
      await Promise.all([
        (async () => { for (let i = 0; i < duration * fixtureFps; i++) { throwIfAborted(signal); const t = i / fixtureFps; context.fillStyle = t < duration / 3 ? "red" : t < duration * 2 / 3 ? "lime" : "blue"; context.fillRect(0, 0, 320, 180); context.fillStyle = "white"; context.fillRect((i * 7) % 300, 10, 20, 20); await video.add(t, 1 / fixtureFps); } })(),
        (async () => {
          // Fewer, larger chunks substantially reduce AudioBuffer allocation
          // pressure on long runs. Pulse positions remain sample-accurate by
          // writing each marker at its offset within the current chunk.
          const chunkSeconds = duration > 125 ? 5 : 1;
          for (let start = 0; start < duration; start += chunkSeconds) {
            throwIfAborted(signal);
            const seconds = Math.min(chunkSeconds, duration - start);
            const buffer = new AudioBuffer({ length: seconds * 48000, numberOfChannels: 1, sampleRate: 48000 });
            const data = buffer.getChannelData(0);
            for (const pulse of pulses) {
              const offset = pulse - start;
              if (offset < 0 || offset >= seconds) continue;
              const from = Math.max(0, Math.round(offset * 48000));
              const to = Math.min(data.length, from + 9600);
              for (let i = from; i < to; i++) data[i] = 0.3 * Math.sin(2 * Math.PI * 440 * (i - from) / 48000);
            }
            await audio.add(buffer);
          }
        })(),
      ]);
      await output.finalize(); if (!target.buffer) throw new Error("Fixture empty");
      const file = new File([target.buffer], "moving-long.mp4", { type: "video/mp4" }); sourceUrl = URL.createObjectURL(file);
      const piece: Piece = { id: "p", file, url: sourceUrl, span: duration, start: 0, end: duration, speed: 1, muted: false, width: 320, height: 180 };
      let lastPercent = -1;
      result = await exportOfflinePrototype({ pieces: [piece], words: [], look: "original", music: [], voice: null }, { width: outputWidth, height: outputHeight, fps: exportFps, fileBacked: true, signal: signal ?? abortRef.current?.signal, onProgress: value => { const percent = Math.round(value * 100); if (percent !== lastPercent) { lastPercent = percent; report(`Long moving/audio export ${percent}%`); } } });
      const input = new media.Input({ source: new media.BlobSource(result), formats: media.ALL_FORMATS }); inspection = input;
      const audioTrack = await input.getPrimaryAudioTrack(); const videoTrack = await input.getPrimaryVideoTrack();
      if (!audioTrack || !videoTrack) throw new Error("Output is missing audio or video");
      const onsets: string[] = [];
      for (const expected of pulses) {
        throwIfAborted(signal);
        let onset: number | undefined;
        for await (const sample of new media.AudioSampleSink(audioTrack).samples(expected - 0.2, expected + 0.3)) {
          try { const data = new Float32Array(sample.numberOfFrames); sample.copyTo(data, { planeIndex: 0, format: "f32-planar" });
            for (let i = 0; i < data.length; i++) if (Math.abs(data[i]) > 0.04) { onset = sample.timestamp + i / sample.sampleRate; break; }
          } finally { sample.close(); }
          if (onset !== undefined) break;
        }
        onsets.push(onset?.toFixed(3) ?? "missing");
      }
      const colors: string[] = [];
      const inspectCanvas = document.createElement("canvas"); inspectCanvas.width = outputWidth; inspectCanvas.height = outputHeight;
      const inspectContext = inspectCanvas.getContext("2d"); if (!inspectContext) throw new Error("Inspection canvas unavailable");
      for (const t of [duration * 0.1, duration * 0.5, duration * 0.9]) {
        throwIfAborted(signal);
        const sample = await new media.VideoSampleSink(videoTrack).getSample(t); if (!sample) throw new Error(`Missing frame at ${t}`);
        try { sample.draw(inspectContext, 0, 0, outputWidth, outputHeight); const pixel = inspectContext.getImageData(Math.floor(outputWidth / 2), 100, 1, 1).data; colors.push(`${pixel[0]},${pixel[1]},${pixel[2]}`); } finally { sample.close(); }
      }
      report(`Long moving/audio export: ${result.size} bytes; duration ${(await input.computeDuration()).toFixed(3)}s; pulse onsets ${onsets.join(", ")}s (expected ${pulses.join(", ")}); frames ${colors.join(" / ")} (expected red / green / blue).`);
    } catch (error) { report(signal?.aborted ? "Cancelled" : `FAILED long moving/audio test: ${error instanceof Error ? error.message : String(error)}`); }
    finally { inspection?.dispose(); if (result) await releaseExportFile(result); if (sourceUrl) URL.revokeObjectURL(sourceUrl); }
  }
  return <main><h1>{tr("Offline export local QA")}</h1><button disabled={busy} onClick={() => void exclusive(run)}>{tr("Run local export")}</button> <label>{tr("Speed")} <select disabled={busy} value={speed} onChange={event => setSpeed(Number(event.target.value))}><option value={0.5}>{tr("0.5×")}</option><option value={1}>{tr("1×")}</option><option value={2}>{tr("2×")}</option></select></label> <button disabled={busy} onClick={() => void exclusive(runTone)}>{tr("Run known-tone sync test")}</button> <button disabled={busy} onClick={() => void exclusive(testMutedSource)}>{tr("Test muted Web Audio source")}</button> <button disabled={busy} onClick={() => void exclusive(testManyLayers)}>{tr("Test nine audio layers")}</button> <button disabled={busy} onClick={() => void exclusive(testHiddenOverlayAudio)}>{tr("Test hidden overlay audio")}</button> <button disabled={busy} onClick={() => void exclusive(signal => testLongMovingAudio(125, false, signal))}>{tr("Test 125-second moving video and audio")}</button> <button disabled={busy} onClick={() => void exclusive(signal => testLongMovingAudio(125, true, signal))}>{tr("Test 125-second 1080p moving video and audio")}</button> <button disabled={busy} onClick={() => void exclusive(signal => testLongMovingAudio(1857, false, signal))}>{tr("Test 30-minute moving video and audio")}</button>{busy && <button type="button" onClick={cancel}>{tr("Cancel current run")}</button>}<p role="status">{status}</p>{lastLongRun && <p>{tr("Previous long run:")} {lastLongRun}</p>}{url && <video src={url} controls />}</main>;
}
createRoot(document.getElementById("root")!).render(<App />);
