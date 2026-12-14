import { describe, expect, it } from "vitest";
import { applyReport, type UploadJob } from "./uploads";

function job(over: Partial<UploadJob> = {}): UploadJob {
  return {
    id: "j",
    kind: "video",
    title: "A clip",
    words: "",
    note: null,
    thumbUrl: null,
    line: "Getting ready...",
    progress: 0,
    failed: false,
    trouble: null,
    retryable: true,
    ...over,
  };
}

describe("what a job reports back", () => {
  it("moves the percent and drops the stage line it replaced", () => {
    const next = applyReport(job(), { progress: 42 });
    expect(next.progress).toBe(42);
    expect(next.line).toBeNull();
  });

  it("keeps a stage line that says more than the percent", () => {
    const next = applyReport(job(), { progress: 99, line: "Posting..." });
    expect(next.line).toBe("Posting...");
    expect(next.progress).toBe(99);
  });

  it("changes the line without disturbing the bar", () => {
    const next = applyReport(job({ progress: 99 }), {
      line: "Uploading the cover...",
    });
    expect(next.line).toBe("Uploading the cover...");
    expect(next.progress).toBe(99);
  });

  it("never keeps a percent that is not a number", () => {
    expect(applyReport(job(), { progress: undefined }).progress).toBeNull();
    expect(applyReport(job(), { progress: null }).progress).toBeNull();
    expect(applyReport(job(), { progress: Number.NaN }).progress).toBeNull();
    expect(applyReport(job(), { progress: Number.POSITIVE_INFINITY }).progress).toBeNull();
  });

  it("leaves everything it was not told about alone", () => {
    const before = job({ progress: 63, line: null });
    const next = applyReport(before, { thumbUrl: "blob:thumb" });
    expect(next.progress).toBe(63);
    expect(next.line).toBeNull();
    expect(next.thumbUrl).toBe("blob:thumb");
  });
});