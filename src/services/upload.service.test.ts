import { beforeEach, describe, expect, it, vi } from "vitest";

const { del, post } = vi.hoisted(() => ({ del: vi.fn(), post: vi.fn() }));

vi.mock("@/config/axios", () => ({ default: { delete: del, post } }));
vi.mock("@/config/env", () => ({ UPLOAD_TIMEOUT_MS: 4321 }));

const { uploadService } = await import("./upload.service");

describe("upload service cleanup", () => {
  beforeEach(() => { del.mockReset(); post.mockReset(); });

  it("forwards cancellation and timeout while forgetting a multipart session", async () => {
    del.mockResolvedValue({});
    const signal = new AbortController().signal;

    await uploadService.forget("upload-123", { signal });

    expect(del).toHaveBeenCalledWith("/chat/assets/upload/upload-123/", {
      signal,
      timeout: 4321,
    });
  });

  it("sends raw bytes through the same-origin part proxy", async () => {
    post.mockImplementation(async (_url: string, _bytes: Blob, config: { onUploadProgress?: (event: { lengthComputable: boolean; loaded: number }) => void }) => {
      config.onUploadProgress?.({ lengthComputable: true, loaded: 4 });
      return { data: { number: 2, etag: '"etag-2"' } };
    });
    const signal = new AbortController().signal;
    const bytes = new Blob(["part"]);
    const progress = vi.fn();

    await expect(uploadService.part("upload-123", 2, bytes, { signal, onProgress: progress })).resolves.toEqual({
      number: 2,
      etag: "etag-2",
    });
    expect(post).toHaveBeenCalledWith("/chat/assets/upload/upload-123/part/2/", bytes, {
      signal,
      timeout: 4321,
      headers: { "Content-Type": "application/octet-stream" },
      onUploadProgress: expect.any(Function),
    });
    expect(progress).toHaveBeenCalledWith(4);
  });

  it("rejects an unconfirmed proxy part with a retryable upload code", async () => {
    post.mockResolvedValue({ data: { number: 2 } });
    await expect(uploadService.part("upload-123", 2, new Blob(["part"]))).rejects.toMatchObject({
      code: "upload_part_unconfirmed",
    });
  });
});
