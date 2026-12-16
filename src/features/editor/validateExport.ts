/** Validate an encoded video before it is handed to the publishing flow. */
export interface ExportMetadata {
  duration: number;
  width: number;
  height: number;
}

/**
 * MediaRecorder is real-time and can produce a file even when the recorder
 * started late, stopped early, or the video decoder stalled. This check is a
 * safety net, not proof that every frame and audio sample is correct.
 */
export function checkExportMetadata(
  metadata: ExportMetadata,
  expectedSeconds: number,
  deterministic = false,
  expectedDimensions?: { width: number; height: number },
): void {
  if (!Number.isFinite(expectedSeconds) || expectedSeconds <= 0) throw new Error("The project duration is invalid.");
  if (!Number.isFinite(metadata.duration) || metadata.duration <= 0 || !Number.isFinite(metadata.width) || !Number.isFinite(metadata.height) || metadata.width <= 0 || metadata.height <= 0) {
    throw new Error("The exported video could not be read. Your edits are still available.");
  }
  if (expectedDimensions && (metadata.width !== expectedDimensions.width || metadata.height !== expectedDimensions.height)) {
    throw new Error(`The exported video dimensions (${metadata.width}×${metadata.height}) differ from the project (${expectedDimensions.width}×${expectedDimensions.height}). Please retry before publishing.`);
  }
  // A fixed allowance covers recorder startup and browser metadata precision;
  // the relative allowance permits small encoder clock differences on long
  // projects without accepting a substantially shortened recording.
  const tolerance = deterministic ? 0.1 : Math.max(0.5, expectedSeconds * 0.02);
  if (Math.abs(metadata.duration - expectedSeconds) > tolerance) {
    throw new Error(`The exported video duration (${metadata.duration.toFixed(2)}s) differs from the project (${expectedSeconds.toFixed(2)}s). Please retry before publishing.`);
  }
}

/** Read browser-decoded metadata, cleaning the temporary URL in every path. */
export function inspectExport(file: Blob, signal?: AbortSignal, timeoutMs = 15000): Promise<ExportMetadata> {
  if (!Number.isFinite(timeoutMs) || timeoutMs <= 0) return Promise.reject(new RangeError("Export inspection timeout must be positive."));
  return new Promise((resolve, reject) => {
    if (signal?.aborted) { reject(new DOMException("Export validation stopped.", "AbortError")); return; }
    const url = URL.createObjectURL(file);
    const video = document.createElement("video");
    let done = false;
    const finish = (error?: Error) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      signal?.removeEventListener("abort", abort);
      video.onloadedmetadata = null;
      video.onerror = null;
      const metadata = { duration: video.duration, width: video.videoWidth, height: video.videoHeight };
      video.removeAttribute("src");
      video.load();
      URL.revokeObjectURL(url);
      if (error) reject(error); else resolve(metadata);
    };
    const abort = () => finish(new DOMException("Export validation stopped.", "AbortError"));
    const timer = setTimeout(() => finish(new Error("The exported video took too long to inspect.")), timeoutMs);
    signal?.addEventListener("abort", abort, { once: true });
    video.preload = "metadata";
    video.onloadedmetadata = () => finish();
    video.onerror = () => finish(new Error("The exported video could not be read."));
    video.src = url;
  });
}
