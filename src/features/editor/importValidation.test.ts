import { describe, expect, it } from "vitest";
import { validateImportSelection } from "./importValidation";

describe("editor import validation", () => {
  it("accepts video MIME/known extensions and rejects unsupported or empty files", () => {
    const result = validateImportSelection([
      new File(["video"], "clip.mp4", { type: "application/octet-stream" }),
      new File(["audio"], "track.mp3", { type: "audio/mpeg" }),
      new File([], "empty.mp4", { type: "video/mp4" }),
    ]);
    expect(result.accepted.map(file => file.name)).toEqual(["clip.mp4"]);
    expect(result.rejected.map(file => file.name)).toEqual(["track.mp3", "empty.mp4"]);
  });

  it("bounds the accepted batch while retaining overflow as rejected", () => {
    const files = Array.from({ length: 3 }, (_, index) => new File(["x"], `clip-${index}.mp4`, { type: "video/mp4" }));
    expect(validateImportSelection(files, 2).rejected.map(file => file.name)).toEqual(["clip-2.mp4"]);
  });

  it("deduplicates repeated picker/drop entries by file identity", () => {
    const first = new File(["x"], "same.mp4", { type: "video/mp4", lastModified: 42 });
    const repeated = new File(["x"], "same.mp4", { type: "video/mp4", lastModified: 42 });
    const result = validateImportSelection([first, repeated]);
    expect(result.accepted).toEqual([first]);
    expect(result.rejected).toEqual([repeated]);
  });

  it("deduplicates browser entries when casing or MIME sniffing differs", () => {
    const first = new File(["x"], "same.mp4", { type: "video/mp4", lastModified: 42 });
    const repeated = new File(["x"], "SAME.MP4", { type: "application/octet-stream", lastModified: 42 });
    const result = validateImportSelection([first, repeated]);
    expect(result.accepted).toEqual([first]);
    expect(result.rejected).toEqual([repeated]);
  });

  it("rejects invalid batch limits explicitly", () => {
    expect(() => validateImportSelection([], 0)).toThrow("positive integer");
    expect(() => validateImportSelection([], Number.NaN)).toThrow("positive integer");
  });
});
