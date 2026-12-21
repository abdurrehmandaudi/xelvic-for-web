import { useEffect, useRef, useState } from "react";
import { cachedWaveform, cacheWaveform, extractWaveform } from "./waveform";
import { tr } from "@/i18n/live";

/** Decode only on request; long tracks can be cancelled without retaining PCM. */
export function AudioWaveform({ file, compact = false }: { file: File; compact?: boolean }) {
  const [peaks, setPeaks] = useState<Float32Array | null>(() => cachedWaveform(file, 160)?.peaks ?? null);
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState("");
  const active = useRef<AbortController | null>(null);
  useEffect(() => {
    const controller = active.current;
    active.current = null;
    controller?.abort();
    setPeaks(cachedWaveform(file, 160)?.peaks ?? null);
    setError("");
    setProgress(null);
    return () => {
      const current = active.current;
      active.current = null;
      current?.abort();
    };
  }, [file]);
  async function generate() {
    const cached = cachedWaveform(file, 160);
    if (cached) {
      setPeaks(cached.peaks);
      setError("");
      return;
    }
    const controller = new AbortController();
    active.current = controller;
    setError("");
    setProgress(0);
    try {
      const result = await extractWaveform(file, { bins: 160, signal: controller.signal, onProgress: setProgress });
      if (!controller.signal.aborted) {
        cacheWaveform(file, result, 160);
        setPeaks(result.peaks);
      }
    } catch {
      if (!controller.signal.aborted) setError("This browser could not read the audio waveform.");
    } finally {
      if (active.current === controller) { active.current = null; setProgress(null); }
    }
  }
  return <div className="space-y-1 text-[11px] text-dim">
    {peaks ? <svg role="img" aria-label={`Audio waveform for ${file.name}`} viewBox="0 0 160 40" preserveAspectRatio="none" className={`${compact ? "h-5" : "h-10"} w-full text-accent`}>
      {Array.from(peaks, (peak, i) => <line key={i} x1={i + 0.5} x2={i + 0.5} y1={20 - peak * 19} y2={20 + peak * 19} stroke="currentColor" strokeWidth="1" />)}
    </svg> : null}
    {progress === null ? <button type="button" className="text-accent underline" onClick={() => void generate()}>{peaks ? "Regenerate waveform" : "Show waveform"}</button>
      : <button type="button" className="text-accent underline" onClick={() => active.current?.abort()}>{tr("Cancel waveform (")}{Math.round(progress * 100)}%)</button>}
    {error && <p role="status" aria-live="polite">{error}</p>}
  </div>;
}
