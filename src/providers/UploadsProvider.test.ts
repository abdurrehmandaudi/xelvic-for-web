import { describe, expect, it, vi } from "vitest";
import { ApiError } from "@/utils/errors";
import type { UploadDraft } from "@/context/uploads";
import { canRetryUpload, disposeUploadDraftOnce, isUploadRefusal } from "./UploadsProvider";

describe("upload tray retry classification", () => {
  it("keeps transient 408/425/429 responses retryable", () => {
    for (const status of [408, 425, 429]) {
      expect(isUploadRefusal(new ApiError("retry", { status }))).toBe(false);
    }
  });

  it("keeps permanent client refusals non-retryable", () => {
    expect(isUploadRefusal(new ApiError("invalid", { status: 400 }))).toBe(true);
    expect(isUploadRefusal(new ApiError("forbidden", { status: 403 }))).toBe(true);
  });

  it("does not dispose the same queued draft twice when completion and dismissal race", async () => {
    const dispose = vi.fn(async () => undefined);
    const draft = { dispose } as unknown as UploadDraft;
    const registry = new WeakSet<object>();
    await Promise.all([
      disposeUploadDraftOnce(registry, draft),
      disposeUploadDraftOnce(registry, draft),
    ]);
    expect(dispose).toHaveBeenCalledTimes(1);
  });

  it("blocks a second retry while the same upload is already running", () => {
    const running = new Map([["job-1", {}]]);
    expect(canRetryUpload(running, "job-1")).toBe(false);
    expect(canRetryUpload(running, "job-2")).toBe(true);
  });
});
