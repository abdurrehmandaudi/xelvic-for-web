/** Caption text is untrusted plain text; render with textContent/React, never innerHTML. */
export interface SubtitleCue {
  startMs: number;
  endMs: number;
  text: string;
}

export type SubtitleFormat = "srt" | "vtt";

function parseTime(raw: string): number {
  const match = /^(?:(\d{2,}):)?([0-5]\d):([0-5]\d)[.,](\d{3})$/.exec(raw);
  if (!match) throw new Error(`Invalid subtitle timestamp: ${raw}`);
  const milliseconds = ((Number(match[1] ?? 0) * 60 + Number(match[2])) * 60 + Number(match[3])) * 1000 + Number(match[4]);
  if (!Number.isSafeInteger(milliseconds)) throw new Error("Subtitle timestamp is too large.");
  return milliseconds;
}

/** Parse manual SRT or WebVTT into millisecond cues. Cue identifiers and VTT styling settings are not retained. */
export function parseSubtitles(input: string): SubtitleCue[] {
  const normalized = input.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  const vtt = /^WEBVTT(?:[ \t].*)?(?:\n|$)/.test(normalized);
  let body = normalized;
  if (vtt) {
    const remainder = normalized.replace(/^WEBVTT[^\n]*(?:\n|$)/, "");
    const endOfHeader = /(?:^|\n)[ \t]*\n/.exec(remainder);
    if (!endOfHeader && remainder.trim()) throw new Error("Invalid WebVTT header: a blank line is required.");
    body = endOfHeader ? remainder.slice(endOfHeader.index + endOfHeader[0].length) : "";
  }
  // Strip file-level empty lines without trimming cue text. `trim()` on the
  // whole body silently removed indentation from the first cue and trailing
  // spaces from the last cue, changing subtitle content on a round trip.
  const content = body.replace(/^(?:[ \t]*\n)+/, "").replace(/(?:\n[ \t]*)+$/, "");
  if (!content.trim()) return [];
  const blocks = content.split(/\n[ \t]*\n(?:[ \t]*\n)*/);
  const result: SubtitleCue[] = [];
  for (const block of blocks) {
    const lines = block.split("\n");
    if (vtt && /^(NOTE(?:[ \t]|$)|STYLE$|REGION$)/.test(lines[0])) continue;
    const timingIndex = lines[0].includes("-->") ? 0 : 1;
    const timing = lines[timingIndex];
    const match = timing && /^(\S+)\s+-->\s+(\S+)(?:[ \t]+.*)?$/.exec(timing.trim());
    if (!match) throw new Error(`Invalid subtitle cue ${result.length + 1}: timing is missing.`);
    const startMs = parseTime(match[1]);
    const endMs = parseTime(match[2]);
    if (endMs <= startMs) throw new Error(`Invalid subtitle cue ${result.length + 1}: end must follow start.`);
    const text = lines.slice(timingIndex + 1).join("\n");
    if (!text.trim()) throw new Error(`Invalid subtitle cue ${result.length + 1}: text is empty.`);
    result.push({ startMs, endMs, text });
  }
  return result;
}

function formatTime(milliseconds: number, separator: "," | "."): string {
  if (!Number.isSafeInteger(milliseconds) || milliseconds < 0) throw new Error("Subtitle times must be non-negative whole milliseconds.");
  const hours = Math.floor(milliseconds / 3_600_000);
  const minutes = Math.floor(milliseconds / 60_000) % 60;
  const seconds = Math.floor(milliseconds / 1000) % 60;
  const fraction = milliseconds % 1000;
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}${separator}${String(fraction).padStart(3, "0")}`;
}

/** The input order is preserved, including overlapping or intentionally out-of-order cues. */
export function exportSubtitles(cues: readonly SubtitleCue[], format: SubtitleFormat): string {
  const separator = format === "srt" ? "," : ".";
  const blocks = cues.map((cue, index) => {
    if (cue.endMs <= cue.startMs || !cue.text.trim()) throw new Error(`Invalid subtitle cue ${index + 1}.`);
    // A blank line terminates a cue in both formats, so refuse instead of
    // silently producing a different subtitle when the file is re-imported.
    const text = cue.text.replace(/\r\n?/g, "\n");
    if (/^\n|\n$|\n[ \t]*\n/.test(text)) throw new Error(`Subtitle cue ${index + 1} contains a blank line.`);
    const timing = `${formatTime(cue.startMs, separator)} --> ${formatTime(cue.endMs, separator)}`;
    return `${format === "srt" ? `${index + 1}\n` : ""}${timing}\n${text}`;
  });
  const header = format === "vtt" ? "WEBVTT\n\n" : "";
  return header + blocks.join("\n\n") + (blocks.length ? "\n" : "");
}
