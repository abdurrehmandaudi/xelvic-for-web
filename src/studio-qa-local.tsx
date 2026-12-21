import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import "@/styles/index.css";
import { AuthContext } from "@/context/auth";
import type { AuthContextValue } from "@/providers/AuthProvider";
import { ClipEditor } from "@/features/editor/ClipEditor";
import { tr } from "@/i18n/live";
function Test() {
  const [file, setFile] = useState<File | null>(null);
  const [answer, setAnswer] = useState("");
  const [resultUrl, setResultUrl] = useState("");
  const [previousRun] = useState(() => sessionStorage.getItem("studio-qa-last-state") ?? "");
  useEffect(() => {
    const record = (reason: string) => {
      const status = [...document.querySelectorAll("[role=status], footer p")].map(node => node.textContent?.trim()).filter(Boolean).join(" | ");
      try { sessionStorage.setItem("studio-qa-last-state", `${reason}: ${status || "no visible status"}`); } catch { /* Diagnostic storage is optional. */ }
    };
    const interval = window.setInterval(() => record("last observed"), 2000);
    const onHide = () => record("page hidden");
    const onError = (event: ErrorEvent) => record(`error ${event.message}`);
    window.addEventListener("pagehide", onHide);
    window.addEventListener("error", onError);
    return () => { window.clearInterval(interval); window.removeEventListener("pagehide", onHide); window.removeEventListener("error", onError); };
  }, []);
  useEffect(() => {
    const long = new URLSearchParams(window.location.search).has("long");
    void fetch(long ? "/studio-qa-long.mp4" : "/studio-qa-local.mp4").then(response => response.blob()).then(blob => setFile(new File([blob], long ? "long-fixture.mp4" : "local-fixture.mp4", { type: "video/mp4" })));
  }, []);
  const auth = { status: "authenticated", user: { id: "local-qa" }, error: null } as unknown as AuthContextValue;
  return <AuthContext.Provider value={auth}>{previousRun && <p>{tr("Previous QA session:")} {previousRun}</p>}{file && !resultUrl ? <ClipEditor open files={[file]} onClose={() => setAnswer("Closed")} onDone={a => {
    const video = document.createElement("video");
    const url = URL.createObjectURL(a.file);
    video.onloadedmetadata = () => {
      const metadata = `Export ${a.file.type} ${a.file.size} bytes duration ${video.duration} dimensions ${video.videoWidth}x${video.videoHeight}`;
      setAnswer(metadata); setResultUrl(url);
      void (async () => {
        const media = await import("mediabunny");
        const input = new media.Input({ source: new media.BlobSource(a.file), formats: media.ALL_FORMATS });
        try {
        const track = await input.getPrimaryVideoTrack();
        if (!track) return;
        const sampleTime = Math.min(1, video.duration / 2);
        const sample = await new media.VideoSampleSink(track).getSample(sampleTime);
        if (!sample) return;
        try {
        const canvas = document.createElement("canvas"); canvas.width = 100; canvas.height = 100;
        const context = canvas.getContext("2d", { willReadFrequently: true });
        if (!context) return;
          sample.draw(context, 0, 0, 100, 100);
          const brightness = (x: number, y: number, w: number, h: number) => {
            const pixels = context.getImageData(x, y, w, h).data;
            let total = 0;
            for (let i = 0; i < pixels.length; i += 4) total += pixels[i] + pixels[i + 1] + pixels[i + 2];
            return total / (pixels.length / 4 * 3);
          };
          const outputPixels = context.getImageData(10, 10, 30, 30).data;
          const overlayMean = brightness(15, 15, 20, 20), outsideMean = brightness(60, 60, 20, 20);
          let comparison = "";
          if (file) {
            const source = new media.Input({ source: new media.BlobSource(file), formats: media.ALL_FORMATS });
            try {
              const sourceTrack = await source.getPrimaryVideoTrack();
              const reference = sourceTrack ? await new media.VideoSampleSink(sourceTrack).getSample(sampleTime) : null;
              if (reference) {
                try {
                  context.clearRect(0, 0, 100, 100); reference.draw(context, 0, 0, 30, 30);
                  const expected = context.getImageData(0, 0, 30, 30).data;
                  let difference = 0;
                  for (let i = 0; i < expected.length; i += 4) for (let channel = 0; channel < 3; channel++) difference += Math.abs(expected[i + channel] - outputPixels[i + channel]);
                  comparison = `, source mean absolute RGB error ${(difference / (30 * 30 * 3)).toFixed(2)}`;
                } finally { reference.close(); }
              }
            } finally { source.dispose(); }
          }
          setAnswer(`${metadata}; frame at ${sampleTime.toFixed(2)}s overlay area mean ${overlayMean.toFixed(1)}, outside mean ${outsideMean.toFixed(1)}${comparison}`);
        } finally { sample.close(); }
        } finally { input.dispose(); }
      })().catch(() => undefined);
    };
    video.onerror = () => { setAnswer("Export could not be decoded"); URL.revokeObjectURL(url); };
    video.src = url;
  }} /> : resultUrl ? <video controls src={resultUrl} /> : <p>{tr("Generating local test video")}</p>}<output>{answer}</output></AuthContext.Provider>;
}
createRoot(document.getElementById("root")!).render(<Test />);
