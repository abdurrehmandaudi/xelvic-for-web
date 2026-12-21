import { useState } from "react";
import { createRoot } from "react-dom/client";
import "@/styles/index.css";
import { AuthContext } from "@/context/auth";
import type { AuthContextValue } from "@/providers/AuthProvider";
import { ClipEditor } from "@/features/editor/ClipEditor";
import { tr } from "@/i18n/live";

function App() {
  const [status, setStatus] = useState("Ready");
  const [file, setFile] = useState<File | null>(null);
  const [resultUrl, setResultUrl] = useState("");
  const auth = { status: "authenticated", user: { id: "local-editor-audio-qa" }, error: null } as unknown as AuthContextValue;

  async function generate() {
    try {
      const requestedSeconds = Number(new URLSearchParams(window.location.search).get("seconds"));
      // This harness is also used for long-media export checks. Keep only the
      // lower bound needed for a useful tone; production export no longer has
      // the historical 120-second ceiling, so the QA fixture must not hide it.
      const seconds = Number.isFinite(requestedSeconds) ? Math.max(3, requestedSeconds) : 3;
      setStatus(`Generating local ${seconds.toFixed(0)}s known-tone fixture`);
      const media = await import("mediabunny");
      const target = new media.BufferTarget();
      const output = new media.Output({ format: new media.Mp4OutputFormat({ fastStart: false }), target });
      const canvas = document.createElement("canvas"); canvas.width = 320; canvas.height = 180;
      const context = canvas.getContext("2d"); if (!context) throw new Error("Canvas unavailable");
      const video = new media.CanvasSource(canvas, { codec: "avc", bitrate: 500_000 });
      const audio = new media.AudioBufferSource({ codec: "aac", bitrate: 128_000 });
      output.addVideoTrack(video, { frameRate: 15 }); output.addAudioTrack(audio); await output.start();
      const buffer = new AudioBuffer({ length: 48000 * seconds, numberOfChannels: 1, sampleRate: 48000 });
      const samples = buffer.getChannelData(0);
      for (let i = 24000; i < samples.length; i += 1) samples[i] = 0.3 * Math.sin(2 * Math.PI * 440 * i / 48000);
      await Promise.all([
        (async () => { for (let i = 0; i < Math.ceil(seconds * 15); i += 1) { context.fillStyle = i < 8 ? "red" : "lime"; context.fillRect(0, 0, 320, 180); await video.add(i / 15, 1 / 15); } })(),
        audio.add(buffer),
      ]);
      await output.finalize(); if (!target.buffer) throw new Error("Fixture empty");
      setFile(new File([target.buffer], "known-tone.mp4", { type: "video/mp4" }));
      setStatus("Editor open: default audio on; select Use this clip.");
    } catch (error) { setStatus(`FAILED to generate: ${error instanceof Error ? error.message : String(error)}`); }
  }

  async function inspect(result: File) {
    setFile(null); setStatus("Inspecting output");
    let input: { dispose(): void } | undefined;
    try {
      const media = await import("mediabunny");
      const inspection = new media.Input({ source: new media.BlobSource(result), formats: media.ALL_FORMATS }); input = inspection;
      const duration = await inspection.computeDuration();
      const track = await inspection.getPrimaryAudioTrack(); if (!track) throw new Error("Output has no audio track");
      const sink = new media.AudioSampleSink(track);
      let onset: number | null = null, max = 0;
      const frequencies = [440, 880];
      const sums = frequencies.map(() => ({ re: 0, im: 0 }));
      let measured = 0;
      for await (const sample of sink.samples()) {
        try {
          const data = new Float32Array(sample.numberOfFrames); sample.copyTo(data, { planeIndex: 0, format: "f32-planar" });
          for (let i = 0; i < data.length; i += 1) {
            const time = sample.timestamp + i / sample.sampleRate, amplitude = Math.abs(data[i]);
            max = Math.max(max, amplitude); if (onset === null && amplitude > 0.04) onset = time;
            if (time >= 1 && time < 1.4) { measured++; frequencies.forEach((hz, index) => { const phase = 2 * Math.PI * hz * time; sums[index].re += data[i] * Math.cos(phase); sums[index].im += data[i] * Math.sin(phase); }); }
          }
        } finally { sample.close(); }
      }
      const amplitudes = sums.map(sum => measured ? 2 * Math.hypot(sum.re, sum.im) / measured : 0);
      setStatus(`Editor output: ${result.size} bytes; duration ${duration.toFixed(3)}s; audio onset ${onset?.toFixed(3) ?? "none"}s; peak ${max.toFixed(3)}; 1.0–1.4s amplitudes 440Hz ${amplitudes[0].toFixed(3)}, 880Hz ${amplitudes[1].toFixed(3)}.`);
      setResultUrl(URL.createObjectURL(result));
    } catch (error) { setStatus(`FAILED to inspect output: ${error instanceof Error ? error.message : String(error)}`); }
    finally { input?.dispose(); }
  }

  return <AuthContext.Provider value={auth}><main><h1>{tr("Editor audio local QA")}</h1><button onClick={() => void generate()}>{tr("Generate fixture and open editor")}</button><p role="status">{status}</p>{resultUrl && <video controls src={resultUrl} />}</main>{file && <ClipEditor open files={[file]} onClose={() => { setFile(null); setStatus("Editor closed without export"); }} onDone={answer => void inspect(answer.file)} />}</AuthContext.Provider>;
}
createRoot(document.getElementById("root")!).render(<App />);
