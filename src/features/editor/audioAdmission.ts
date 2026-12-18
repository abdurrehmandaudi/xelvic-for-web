/**
 * Decoding compressed audio expands it into an AudioBuffer, so the browser
 * can use substantially more memory than the source file size. Keep preview
 * admission explicit and bounded instead of allowing an arbitrary file to be
 * fully decoded into the in-memory WebAudio graph.
 */
export const MAX_PREVIEW_AUDIO_SOURCE_BYTES = 256 * 1024 * 1024;

export function audioAdmissionError(file: Pick<File, "size" | "name">): string | null {
  if (!Number.isFinite(file.size) || file.size < 0) return "This audio file has invalid size metadata.";
  if (file.size > MAX_PREVIEW_AUDIO_SOURCE_BYTES) {
    const megabytes = Math.round(MAX_PREVIEW_AUDIO_SOURCE_BYTES / (1024 * 1024));
    return `${file.name || "This audio file"} is too large for preview decoding (maximum ${megabytes} MB). Trim or compress it before adding it.`;
  }
  return null;
}
