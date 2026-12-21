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

  it("rejects a proxy part confirmation for a different part number", async () => {
    post.mockResolvedValue({ data: { number: 3, etag: '"etag-3"' } });
    await expect(uploadService.part("upload-123", 2, new Blob(["part"]))).rejects.toMatchObject({
      code: "upload_part_unconfirmed",
    });
  });

  it("rejects a successful response that is not an asset", async () => {
    post.mockResolvedValue({ data: { error: { code: "server_error", message: "Something went wrong." } } });
    const form = new FormData();
    await expect(uploadService.asset(form)).rejects.toMatchObject({ code: "upload_invalid_response" });
  });

  it("accepts both wrapped and bare asset responses", async () => {
    post.mockResolvedValueOnce({ data: { asset: { id: "asset-1", kind: "video", content_url: null } } });
    await expect(uploadService.asset(new FormData())).resolves.toMatchObject({ id: "asset-1", kind: "video" });
    post.mockResolvedValueOnce({ data: { id: "asset-2", kind: "video", content_url: null } });
    await expect(uploadService.asset(new FormData())).resolves.toMatchObject({ id: "asset-2", kind: "video" });
  });

  it("notifies the sent boundary only once when progress repeats at 100%", async () => {
    post.mockImplementation(async (_url: string, _form: FormData, config: { onUploadProgress?: (event: { total?: number; loaded: number }) => void }) => {
      config.onUploadProgress?.({ total: 10, loaded: 10 });
      config.onUploadProgress?.({ total: 10, loaded: 10 });
      return { data: { id: "asset-progress", kind: "video" } };
    });
    const onSent = vi.fn();
    const onProgress = vi.fn();

    await expect(uploadService.asset(new FormData(), { onSent, onProgress })).resolves.toMatchObject({ id: "asset-progress" });
    expect(onSent).toHaveBeenCalledOnce();
    expect(onProgress).toHaveBeenLastCalledWith(100);
  });

  it("validates a deduplicated asset returned by multipart begin", async () => {
    post.mockResolvedValue({ data: { asset: { id: "asset-begin", kind: "video" } } });
    await expect(uploadService.begin({ upload_id: "u", kind: "video", size: 1, mime: "video/mp4", name: "clip.mp4" })).resolves.toMatchObject({ asset: { id: "asset-begin", kind: "video" } });
  });

  it("rejects a malformed deduplicated asset returned by multipart begin", async () => {
    post.mockResolvedValue({ data: { asset: { id: "asset-begin" } } });
    await expect(uploadService.begin({ upload_id: "u", kind: "video", size: 1, mime: "video/mp4", name: "clip.mp4" })).rejects.toMatchObject({ code: "upload_invalid_response" });
  });

  it("rejects truthy but malformed asset identity fields", async () => {
    post.mockResolvedValue({ data: { asset: { id: 42, kind: "video" } } });
    await expect(uploadService.begin({ upload_id: "u", kind: "video", size: 1, mime: "video/mp4", name: "clip.mp4" })).rejects.toMatchObject({ code: "upload_invalid_response" });
    post.mockResolvedValue({ data: { asset: { id: "  ", kind: "video" } } });
    await expect(uploadService.begin({ upload_id: "u", kind: "video", size: 1, mime: "video/mp4", name: "clip.mp4" })).rejects.toMatchObject({ code: "upload_invalid_response" });
  });
});
