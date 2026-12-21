import { describe, expect, it } from "vitest";
import { exportSubtitles, parseSubtitles, splitSubtitleCue } from "./subtitles";

describe("manual subtitles", () => {
  const cues = [
    { startMs: 1250, endMs: 3200, text: "First line\nSecond line" },
    { startMs: 3_600_010, endMs: 3_602_500, text: "<script>not executable</script>" },
  ];

  it("imports BOM and CRLF SRT with multiline plain text", () => {
    expect(parseSubtitles("\uFEFF1\r\n00:00:01,250 --> 00:00:03,200\r\nFirst line\r\nSecond line\r\n")).toEqual([cues[0]]);
  });

  it("imports VTT cue IDs, short times, cue settings and skips notes", () => {
    expect(parseSubtitles("WEBVTT\nLanguage: en\n\nNOTE comment\nignore me\n\nintro\n00:01.250 --> 00:03.200 align:start\nFirst line\nSecond line\n")).toEqual([cues[0]]);
  });

  it.each(["srt", "vtt"] as const)("round trips %s timestamps and text", format => {
    expect(parseSubtitles(exportSubtitles(cues, format))).toEqual(cues);
  });

  it.each(["srt", "vtt"] as const)("preserves significant caption whitespace in %s", format => {
    const spaced = [{ startMs: 0, endMs: 1000, text: "  indented\nlast line  " }];
    expect(parseSubtitles(exportSubtitles(spaced, format))).toEqual(spaced);
  });

  it("accepts additional blank lines between cues and empty files", () => {
    expect(parseSubtitles("\n \n1\n00:00:00,000 --> 00:00:01,000\nOne\n\n\n2\n00:00:01,000 --> 00:00:02,000\nTwo\n\n")).toHaveLength(2);
    expect(parseSubtitles(" \n\n")).toEqual([]);
  });

  it("rejects malformed timing, empty text and reversed or negative times", () => {
    expect(() => parseSubtitles("1\n00:00:01,000 --> bad\nhello")).toThrow("timestamp");
    expect(() => parseSubtitles("1\n00:00:03,000 --> 00:00:02,000\nhello")).toThrow("end must follow");
    expect(() => parseSubtitles("1\n00:00:01,000 --> 00:00:02,000")).toThrow("text is empty");
    expect(() => exportSubtitles([{ startMs: -1, endMs: 1000, text: "hello" }], "srt")).toThrow("non-negative");
  });

  it("rejects cue text with a blank line rather than changing its meaning", () => {
    expect(() => exportSubtitles([{ startMs: 0, endMs: 1000, text: "one\n\ntwo" }], "vtt")).toThrow("blank line");
  });

  it("splits a cue at an interior project time and preserves valid text", () => {
    expect(splitSubtitleCue({ startMs: 0, endMs: 4000, text: "hello world" }, 2000)).toEqual([
      { startMs: 0, endMs: 2000, text: "hello" },
      { startMs: 2000, endMs: 4000, text: "world" },
    ]);
    expect(() => splitSubtitleCue({ startMs: 0, endMs: 1000, text: "hello" }, 0)).toThrow("inside");
  });

  it("splits Unicode captions without breaking surrogate pairs", () => {
    const [first, second] = splitSubtitleCue({ startMs: 0, endMs: 4000, text: "😀 hello world" }, 2000);
    expect(first.text).toBe("😀 hello");
    expect(second.text).toBe("world");
  });
  it("partitions a single-word caption instead of duplicating it", () => {
    expect(splitSubtitleCue({ startMs: 0, endMs: 4000, text: "unbroken" }, 2000)).toEqual([
      { startMs: 0, endMs: 2000, text: "unbr" },
      { startMs: 2000, endMs: 4000, text: "oken" },
    ]);
  });
  it("rejects a one-code-point cue instead of creating an empty half", () => {
    expect(() => splitSubtitleCue({ startMs: 0, endMs: 1000, text: "😀" }, 500)).toThrow("too short");
  });
});
