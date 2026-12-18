import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@/utils/errors";

const service = {
  asset: vi.fn(),
  begin: vi.fn(),
  part: vi.fn(),
  complete: vi.fn(),
  forget: vi.fn(),
};

vi.mock("@/services/upload.service", () => ({
  uploadService: service,
  default: service,
}));

const { shrink } = vi.hoisted(() => ({ shrink: vi.fn() }));

vi.mock("@/utils/shrinkClip", () => ({
  CLIP_COMPRESS_BYTES: 50 * 1024 * 1024,
  shrinkClip: shrink,
  readClipHeader: async () => ({ mime: "video/mp4", codec: "avc1" }),
  browserCanDecode: () => true,
}));

const { uploadAsset, canRetryTransfer } = await import("./upload");

const MEGABYTE = 1024 * 1024;

it("retries transient throttling and timeout responses but not client errors", () => {
  expect(canRetryTransfer(new ApiError("busy", { status: 408 }))).toBe(true);
  expect(canRetryTransfer(new ApiError("throttled", { status: 429 }))).toBe(true);
  expect(canRetryTransfer(new ApiError("part throttled", { status: 429, code: "upload_part_refused" }))).toBe(true);
  expect(canRetryTransfer(new ApiError("bad request", { status: 400 }))).toBe(false);
  expect(canRetryTransfer(new ApiError("part rejected", { status: 400, code: "upload_part_refused" }))).toBe(false);
  expect(canRetryTransfer(new ApiError("server", { status: 600 }))).toBe(false);
});

it("fails before metadata probing when the caller is already aborted", async () => {
  const controller = new AbortController();
  controller.abort();
  await expect(uploadAsset(fileOf(1 * MEGABYTE), { signal: controller.signal })).rejects.toMatchObject({ code: "upload_stopped" });
  expect(service.asset).not.toHaveBeenCalled();
  expect(service.begin).not.toHaveBeenCalled();
});

it("stops a multipart worker when cancellation lands while begin resolves", async () => {
  const controller = new AbortController();
  service.begin.mockImplementationOnce(async () => {
    controller.abort();
    return {
      upload: { urls: bucket("https://cancel-during-begin.test").urls, part_size: 30 * MEGABYTE, browser_uploads: false },
    };
  });
  service.part.mockImplementation(async (_upload: string, _number: number, _bytes: Blob, options?: { signal?: AbortSignal }) => {
    if (options?.signal?.aborted) throw new ApiError("The upload was stopped.", { code: "upload_stopped" });
    return { number: 1, etag: "e1" };
  });

  await expect(uploadAsset(fileOf(60 * MEGABYTE), {
    uploadId: "id-cancel-during-begin",
    skipMetadata: true,
    signal: controller.signal,
  })).rejects.toMatchObject({ code: "upload_stopped" });
  expect(service.complete).not.toHaveBeenCalled();
});

function bucket(origin: string) {
  return {
    urls: [
      { number: 1, url: `${origin}/part-1` },
      { number: 2, url: `${origin}/part-2` },
    ],
  };
}

function fileOf(size: number, name = "clip.mp4", type = "video/mp4") {
  const file = new File([new Uint8Array([1, 2, 3, 4])], name, { type });
  Object.defineProperty(file, "size", { value: size });
  return file;
}

class FakePart {
  status = 200;
  etag: string | null = null;
  upload: { onprogress?: (event: { lengthComputable: boolean; loaded: number }) => void } = {};
  onload?: () => void;
  onerror?: () => void;
  ontimeout?: () => void;
  onabort?: () => void;
  sent: Blob | null = null;
  aborted = false;
  headers: Record<string, string> = {};

  open(_method: string, url: string) {
    this.etag = url.endsWith("part-1") ? '"e1"' : '"e2"';
  }

  send(body: Blob) {
    this.sent = body;
    queueMicrotask(() => {
      this.upload.onprogress?.({ lengthComputable: true, loaded: body.size });
      this.onload?.();
    });
  }

  abort() {
    this.aborted = true;
    queueMicrotask(() => this.onabort?.());
  }

  getResponseHeader(name: string) {
    return name.toLowerCase() === "etag" ? this.etag : null;
  }
}

class HangingPart extends FakePart {
  send(body: Blob) {
    this.sent = body;
  }
}

class CorsBlockedPart extends FakePart {
  send(body: Blob) {
    this.sent = body;
    queueMicrotask(() => this.onerror?.());
  }
}

class NoContentPart extends FakePart {
  status = 204;
}

class ThrottledPart extends FakePart {
  static throttled = true;
  send(body: Blob) {
    this.sent = body;
    if (ThrottledPart.throttled) {
      ThrottledPart.throttled = false;
      this.status = 429;
      queueMicrotask(() => this.onload?.());
      return;
    }
    super.send(body);
  }
}

describe("uploadAsset", () => {
  beforeEach(() => {
    shrink.mockReset();
    service.asset.mockReset();
    service.begin.mockReset();
    service.part.mockReset();
    service.complete.mockReset();
    service.forget.mockReset();
    service.forget.mockResolvedValue(undefined);
    service.asset.mockResolvedValue({ id: "a-small", kind: "video" });
    service.complete.mockResolvedValue({ id: "a-big", kind: "video" });
    service.part.mockImplementation(async (_upload: string, number: number) => ({ number, etag: `proxy-${number}` }));
  });

  it("sends a file under the edge's ceiling in one request", async () => {
    const file = fileOf(10 * MEGABYTE);
    const answered = await uploadAsset(file, { uploadId: "id-one", skipMetadata: true });
    expect(answered.id).toBe("a-small");
    expect(service.begin).not.toHaveBeenCalled();
    const form = service.asset.mock.calls[0][0] as FormData;
    expect(form.get("upload_id")).toBe("id-one");
  });

  it("cleans up the temporary media metadata probe", async () => {
    const element: Record<string, unknown> & { onloadedmetadata?: (() => void) | null; onerror?: (() => void) | null } = {
      videoWidth: 1920,
      videoHeight: 1080,
      duration: 2.5,
      removeAttribute: vi.fn(),
      load: vi.fn(),
      onloadedmetadata: null,
      onerror: null,
    };
    Object.defineProperty(element, "src", {
      set: () => queueMicrotask(() => element.onloadedmetadata?.()),
    });
    const createElement = vi.fn().mockReturnValue(element as unknown as HTMLElement);
    vi.stubGlobal("document", { createElement });
    vi.stubGlobal("window", { setTimeout, clearTimeout });
    const createUrl = vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:metadata-probe");
    const revokeUrl = vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => undefined);
    try {
      await uploadAsset(fileOf(1 * MEGABYTE), { uploadId: "id-probe" });
      expect(createElement).toHaveBeenCalledWith("video");
      expect(element.removeAttribute).toHaveBeenCalledWith("src");
      expect(element.load).toHaveBeenCalled();
      expect(createUrl).toHaveBeenCalled();
      expect(revokeUrl).toHaveBeenCalledWith("blob:metadata-probe");
      expect(element.onloadedmetadata).toBeNull();
      expect(element.onerror).toBeNull();
    } finally {
      vi.restoreAllMocks();
    }
  });

  it("cleans up the metadata probe when the media never reports metadata", async () => {
    vi.useFakeTimers();
    const element: Record<string, unknown> & { onloadedmetadata?: (() => void) | null; onerror?: (() => void) | null } = {
      removeAttribute: vi.fn(),
      load: vi.fn(),
      onloadedmetadata: null,
      onerror: null,
    };
    Object.defineProperty(element, "src", { set: () => undefined });
    const createElement = vi.fn().mockReturnValue(element as unknown as HTMLElement);
    vi.stubGlobal("document", { createElement });
    vi.stubGlobal("window", { setTimeout, clearTimeout });
    vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:timeout-probe");
    const revokeUrl = vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => undefined);
    try {
      const pending = uploadAsset(fileOf(1 * MEGABYTE), { uploadId: "id-timeout-probe" });
      await vi.advanceTimersByTimeAsync(4000);
      await pending;
      expect(element.removeAttribute).toHaveBeenCalledWith("src");
      expect(element.load).toHaveBeenCalled();
      expect(revokeUrl).toHaveBeenCalledWith("blob:timeout-probe");
    } finally {
      vi.useRealTimers();
      vi.restoreAllMocks();
    }
  });

  it("cancels a hanging metadata probe without entering the upload service", async () => {
    const element: Record<string, unknown> & { onloadedmetadata?: (() => void) | null; onerror?: (() => void) | null } = {
      removeAttribute: vi.fn(),
      load: vi.fn(),
      onloadedmetadata: null,
      onerror: null,
    };
    Object.defineProperty(element, "src", { set: () => undefined });
    vi.stubGlobal("document", { createElement: vi.fn().mockReturnValue(element as unknown as HTMLElement) });
    vi.stubGlobal("window", { setTimeout, clearTimeout });
    vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:abort-probe");
    vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => undefined);
    const controller = new AbortController();
    try {
      const pending = uploadAsset(fileOf(1 * MEGABYTE), { uploadId: "id-abort-probe", signal: controller.signal });
      controller.abort();
      await expect(pending).rejects.toMatchObject({ code: "upload_stopped" });
      expect(service.asset).not.toHaveBeenCalled();
      expect(element.removeAttribute).toHaveBeenCalledWith("src");
      expect(element.load).toHaveBeenCalled();
    } finally {
      vi.restoreAllMocks();
    }
  });

  it("cancels a hanging metadata probe and releases its media URL", async () => {
    const element: Record<string, unknown> & { onloadedmetadata?: (() => void) | null; onerror?: (() => void) | null } = {
      removeAttribute: vi.fn(),
      load: vi.fn(),
      onloadedmetadata: null,
      onerror: null,
    };
    Object.defineProperty(element, "src", { set: () => undefined });
    vi.stubGlobal("document", { createElement: vi.fn().mockReturnValue(element as unknown as HTMLElement) });
    vi.stubGlobal("window", { setTimeout, clearTimeout });
    vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:abort-probe");
    const revokeUrl = vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => undefined);
    const controller = new AbortController();
    try {
      const pending = uploadAsset(fileOf(1 * MEGABYTE), { uploadId: "id-abort-probe", signal: controller.signal });
      controller.abort();
      await expect(pending).rejects.toMatchObject({ code: "upload_stopped" });
      expect(element.removeAttribute).toHaveBeenCalledWith("src");
      expect(element.load).toHaveBeenCalled();
      expect(revokeUrl).toHaveBeenCalledWith("blob:abort-probe");
    } finally {
      vi.restoreAllMocks();
    }
  });

  it("retries a reset one-request upload with the same client id", async () => {
    service.asset
      .mockRejectedValueOnce(new ApiError("The connection was reset.", { status: 0, code: "network" }))
      .mockResolvedValueOnce({ id: "a-retried", kind: "video" });

    const answered = await uploadAsset(fileOf(10 * MEGABYTE), {
      uploadId: "id-reset",
      skipMetadata: true,
    });

    expect(answered.id).toBe("a-retried");
    expect(service.asset).toHaveBeenCalledTimes(2);
    for (const [form] of service.asset.mock.calls) {
      expect((form as FormData).get("upload_id")).toBe("id-reset");
    }
  });

  it("stops during retry backoff when the caller aborts", async () => {
    const controller = new AbortController();
    service.asset.mockRejectedValue(new ApiError("connection reset", { status: 0, code: "network" }));
    const pending = uploadAsset(fileOf(10 * MEGABYTE), {
      uploadId: "id-abort-backoff",
      skipMetadata: true,
      signal: controller.signal,
    });
    await vi.waitFor(() => expect(service.asset).toHaveBeenCalledTimes(1));
    controller.abort();
    await expect(pending).rejects.toMatchObject({ code: "upload_stopped" });
    expect(service.asset).toHaveBeenCalledTimes(1);
  });

  it("does not fall back through the API after multipart cleanup is aborted", async () => {
    const controller = new AbortController();
    service.part.mockRejectedValue(new ApiError("part connection reset", { status: 0, code: "network" }));
    service.begin.mockResolvedValue({
      upload: {
        urls: bucket("https://cleanup-abort.test").urls,
        part_size: 30 * MEGABYTE,
        browser_uploads: false,
      },
    });
    service.forget.mockImplementationOnce(async () => {
      controller.abort();
    });

    await expect(
      uploadAsset(fileOf(60 * MEGABYTE), {
        uploadId: "id-cleanup-abort",
        skipMetadata: true,
        signal: controller.signal,
      }),
    ).rejects.toMatchObject({ code: "upload_stopped" });
    expect(service.asset).not.toHaveBeenCalled();
  });

  it("does not rewrite a video when storage is temporarily unavailable", async () => {
    service.asset.mockRejectedValue(
      new ApiError("Upload storage is temporarily unavailable. Please retry.", {
        status: 503,
        code: "storage_unavailable",
      }),
    );
    await expect(
      uploadAsset(fileOf(10 * MEGABYTE), { uploadId: "id-storage", skipMetadata: true }),
    ).rejects.toMatchObject({ code: "storage_unavailable", status: 503 });
    expect(shrink).not.toHaveBeenCalled();
    expect(service.asset).toHaveBeenCalledTimes(2);
  });

  it("takes the bucket road past the ceiling, parts side by side", async () => {
    vi.stubGlobal("XMLHttpRequest", FakePart);
    const road = bucket("https://bucket-one.test");
    service.begin.mockResolvedValue({
      upload: { urls: road.urls, part_size: 30 * MEGABYTE, browser_uploads: true },
    });
    const seen: number[] = [];
    const answered = await uploadAsset(fileOf(60 * MEGABYTE), {
      uploadId: "id-big",
      skipMetadata: true,
      onProgress: (percent) => seen.push(percent),
    });
    expect(answered.id).toBe("a-big");
    expect(service.begin).toHaveBeenCalledWith(
      expect.objectContaining({ upload_id: "id-big", kind: "video", size: 60 * MEGABYTE }),
      expect.anything(),
    );
    const parts = service.complete.mock.calls[0][1] as { number: number; etag: string }[];
    expect(parts).toEqual([
      { number: 1, etag: "e1" },
      { number: 2, etag: "e2" },
    ]);
    expect(seen.at(-1)).toBe(100);
    vi.unstubAllGlobals();
  });

  it("settles direct upload cancellation when XMLHttpRequest aborts", async () => {
    vi.stubGlobal("XMLHttpRequest", HangingPart);
    const controller = new AbortController();
    const road = bucket("https://bucket-abort.test");
    service.begin.mockResolvedValue({
      upload: { urls: road.urls, part_size: 30 * MEGABYTE, browser_uploads: true },
    });
    const pending = uploadAsset(fileOf(60 * MEGABYTE), {
      uploadId: "id-direct-abort",
      skipMetadata: true,
      signal: controller.signal,
    });
    await vi.waitFor(() => expect(service.begin).toHaveBeenCalled());
    controller.abort();
    await expect(pending).rejects.toMatchObject({ code: "upload_stopped" });
    vi.unstubAllGlobals();
  });

  it("accepts a successful 204 response from an S3-compatible part upload", async () => {
    vi.stubGlobal("XMLHttpRequest", NoContentPart);
    const road = bucket("https://bucket-no-content.test");
    service.begin.mockResolvedValue({
      upload: { urls: road.urls, part_size: 30 * MEGABYTE, browser_uploads: true },
    });
    await expect(uploadAsset(fileOf(60 * MEGABYTE), { uploadId: "id-204", skipMetadata: true })).resolves.toMatchObject({ id: "a-big" });
    expect(service.complete).toHaveBeenCalledTimes(1);
    vi.unstubAllGlobals();
  });

  it("retries a throttled direct-upload part before completing", async () => {
    ThrottledPart.throttled = true;
    vi.stubGlobal("XMLHttpRequest", ThrottledPart);
    service.begin.mockResolvedValue({
      upload: { urls: bucket("https://bucket-throttle.test").urls, part_size: 30 * MEGABYTE, browser_uploads: true },
    });
    const answered = await uploadAsset(fileOf(60 * MEGABYTE), { uploadId: "id-throttle", skipMetadata: true });
    expect(answered.id).toBe("a-big");
    expect(service.complete).toHaveBeenCalledTimes(1);
    vi.unstubAllGlobals();
  });

  it("uses the same-origin part proxy when the server does not advertise bucket CORS", async () => {
    const road = bucket("https://private-bucket.test");
    service.begin.mockResolvedValue({
      upload: { urls: road.urls, part_size: 30 * MEGABYTE, browser_uploads: false },
    });
    const answered = await uploadAsset(fileOf(60 * MEGABYTE), {
      uploadId: "id-cors-fallback",
      skipMetadata: true,
    });
    expect(answered.id).toBe("a-big");
    expect(service.begin).toHaveBeenCalledTimes(1);
    expect(service.part).toHaveBeenCalledTimes(2);
    expect(service.complete).toHaveBeenCalledTimes(1);
    expect(service.forget).not.toHaveBeenCalled();
    expect(service.asset).not.toHaveBeenCalled();
  });

  it("rejects malformed multipart ticket sizes before sending bytes", async () => {
    service.begin.mockResolvedValue({
      upload: { urls: bucket("https://malformed-ticket.test").urls, part_size: "not-a-number", browser_uploads: false },
    });
    await expect(uploadAsset(fileOf(60 * MEGABYTE), { uploadId: "id-malformed-ticket", skipMetadata: true })).rejects.toMatchObject({ code: "upload_not_started" });
    expect(service.part).not.toHaveBeenCalled();
    expect(service.complete).not.toHaveBeenCalled();
  });

  it("rejects sparse multipart tickets before sending bytes", async () => {
    service.begin.mockResolvedValue({
      upload: { urls: [{ number: 1, url: "https://sparse-ticket.test/part-1" }], part_size: 30 * MEGABYTE, browser_uploads: false },
    });
    await expect(uploadAsset(fileOf(60 * MEGABYTE), { uploadId: "id-sparse-ticket", skipMetadata: true })).rejects.toMatchObject({ code: "upload_not_started" });
    expect(service.forget).toHaveBeenCalledWith("id-sparse-ticket");
    expect(service.part).not.toHaveBeenCalled();
    expect(service.complete).not.toHaveBeenCalled();
  });

  it("releases a multipart session when its ticket is malformed", async () => {
    service.begin.mockResolvedValue({
      upload: { urls: bucket("https://orphan-ticket.test").urls, part_size: 0, browser_uploads: false },
    });
    await expect(uploadAsset(fileOf(60 * MEGABYTE), { uploadId: "id-orphan-ticket", skipMetadata: true })).rejects.toMatchObject({ code: "upload_not_started" });
    expect(service.forget).toHaveBeenCalledWith("id-orphan-ticket");
    expect(service.part).not.toHaveBeenCalled();
    expect(service.complete).not.toHaveBeenCalled();
  });

  it("rejects malformed resume part metadata before sending or completing", async () => {
    service.begin.mockResolvedValue({
      upload: { urls: bucket("https://malformed-resume.test").urls, part_size: 30 * MEGABYTE, browser_uploads: false, landed: [{ number: 1.5, etag: "e1" }] },
    });
    await expect(uploadAsset(fileOf(60 * MEGABYTE), { uploadId: "id-malformed-resume", skipMetadata: true })).rejects.toMatchObject({ code: "upload_not_started" });
    expect(service.part).not.toHaveBeenCalled();
    expect(service.complete).not.toHaveBeenCalled();
  });

  it("rejects a landed resume part beyond the current file part count", async () => {
    service.begin.mockResolvedValue({
      upload: { urls: bucket("https://stale-resume.test").urls, part_size: 30 * MEGABYTE, browser_uploads: false, landed: [{ number: 3, etag: "stale" }] },
    });
    await expect(uploadAsset(fileOf(60 * MEGABYTE), { uploadId: "id-stale-resume", skipMetadata: true })).rejects.toMatchObject({ code: "upload_not_started" });
    expect(service.complete).not.toHaveBeenCalled();
    expect(service.forget).toHaveBeenCalledWith("id-stale-resume");
  });

  it("rejects duplicate multipart part URLs before sending bytes", async () => {
    service.begin.mockResolvedValue({
      upload: { urls: [{ number: 1, url: "https://duplicate.test/part-1" }, { number: 1, url: "https://duplicate.test/part-1-again" }], part_size: 30 * MEGABYTE, browser_uploads: false },
    });
    await expect(uploadAsset(fileOf(60 * MEGABYTE), { uploadId: "id-duplicate-parts", skipMetadata: true })).rejects.toMatchObject({ code: "upload_not_started" });
    expect(service.part).not.toHaveBeenCalled();
    expect(service.complete).not.toHaveBeenCalled();
  });

  it("rejects malformed multipart part URLs before sending bytes", async () => {
    service.begin.mockResolvedValue({
      upload: { urls: [{ number: 1, url: "" }], part_size: 30 * MEGABYTE, browser_uploads: false },
    });
    await expect(uploadAsset(fileOf(60 * MEGABYTE), { uploadId: "id-malformed-url", skipMetadata: true })).rejects.toMatchObject({ code: "upload_not_started" });
    expect(service.part).not.toHaveBeenCalled();
    expect(service.complete).not.toHaveBeenCalled();
  });

  it("falls back to the API when a stale bucket policy rejects the preflight", async () => {
    vi.stubGlobal("XMLHttpRequest", CorsBlockedPart);
    const road = bucket("https://stale-cors-bucket.test");
    service.begin.mockResolvedValue({
      upload: { urls: road.urls, part_size: 30 * MEGABYTE, browser_uploads: true },
    });
    shrink.mockResolvedValue(undefined);
    const answered = await uploadAsset(fileOf(60 * MEGABYTE), {
      uploadId: "id-stale-cors",
      skipMetadata: true,
    });
    expect(answered.id).toBe("a-small");
    expect(service.complete).not.toHaveBeenCalled();
    expect(service.asset).toHaveBeenCalledTimes(1);
    expect(service.forget).toHaveBeenCalledWith("id-stale-cors", expect.objectContaining({ signal: undefined }));
    vi.unstubAllGlobals();
  });

  it("waits for multipart cleanup before retrying through the API", async () => {
    vi.stubGlobal("XMLHttpRequest", CorsBlockedPart);
    const road = bucket("https://ordered-cleanup.test");
    service.begin.mockResolvedValue({
      upload: { urls: road.urls, part_size: 30 * MEGABYTE, browser_uploads: true },
    });
    let released = false;
    let release!: () => void;
    service.forget.mockImplementationOnce(
      () => new Promise<void>((resolve) => { release = () => { released = true; resolve(); }; }),
    );
    service.asset.mockImplementationOnce(async () => {
      expect(released).toBe(true);
      return { id: "a-after-cleanup", kind: "video" };
    });
    const pending = uploadAsset(fileOf(60 * MEGABYTE), {
      uploadId: "id-ordered-cleanup",
      skipMetadata: true,
    });
    try {
      await vi.waitFor(() => expect(service.forget).toHaveBeenCalledWith("id-ordered-cleanup", expect.objectContaining({ signal: undefined })), { timeout: 3000 });
      expect(service.asset).not.toHaveBeenCalled();
      release();
      await expect(pending).resolves.toMatchObject({ id: "a-after-cleanup" });
    } finally {
      if (release) release();
      vi.unstubAllGlobals();
    }
  });

  it("resumes a direct upload after its opening request is reset", async () => {
    vi.stubGlobal("XMLHttpRequest", FakePart);
    const road = bucket("https://bucket-retry.test");
    service.begin
      .mockRejectedValueOnce(new ApiError("The connection was reset.", { status: 0, code: "network" }))
      .mockResolvedValueOnce({ upload: { urls: road.urls, part_size: 30 * MEGABYTE, browser_uploads: true } });

    const answered = await uploadAsset(fileOf(60 * MEGABYTE), {
      uploadId: "id-direct-reset",
      skipMetadata: true,
    });

    expect(answered.id).toBe("a-big");
    expect(service.begin).toHaveBeenCalledTimes(2);
    expect(service.complete).toHaveBeenCalledTimes(1);
    vi.unstubAllGlobals();
  });

  it("sends only the parts the bucket does not already hold", async () => {
    const puts: string[] = [];
    class Counting extends FakePart {
      send(body: Blob) {
        puts.push(this.etag ?? "");
        super.send(body);
      }
    }
    vi.stubGlobal("XMLHttpRequest", Counting);
    const road = bucket("https://bucket-two.test");
    service.begin.mockResolvedValue({
      upload: {
        urls: road.urls,
        part_size: 30 * MEGABYTE,
        browser_uploads: true,
        landed: [{ number: 1, etag: "e1" }],
      },
    });
    await uploadAsset(fileOf(60 * MEGABYTE), { uploadId: "id-resume", skipMetadata: true });
    expect(puts).toEqual(['"e2"']);
    expect(service.complete.mock.calls[0][1]).toEqual([
      { number: 1, etag: "e1" },
      { number: 2, etag: "e2" },
    ]);
    vi.unstubAllGlobals();
  });

  it("sends nothing when the bucket already assembled the whole file", async () => {
    const puts: string[] = [];
    class Counting extends FakePart {
      send(body: Blob) {
        puts.push("sent");
        super.send(body);
      }
    }
    vi.stubGlobal("XMLHttpRequest", Counting);
    const road = bucket("https://bucket-three.test");
    service.begin.mockResolvedValue({
      upload: { urls: road.urls.slice(0, 1), part_size: 60 * MEGABYTE, browser_uploads: true, assembled: true },
    });
    await uploadAsset(fileOf(60 * MEGABYTE), { uploadId: "id-ready", skipMetadata: true });
    expect(puts).toEqual([]);
    expect(service.complete).toHaveBeenCalled();
    vi.unstubAllGlobals();
  });

  it("writes a clip this browser cannot hand to the bucket again, smaller, and posts that", async () => {
    vi.stubGlobal("XMLHttpRequest", CorsBlockedPart);
    service.begin.mockResolvedValue({
      upload: {
        urls: [{ number: 1, url: "part-1" }],
        part_size: 70 * MEGABYTE,
        browser_uploads: true,
      },
    });
    service.asset.mockResolvedValue({ id: "a-retried", kind: "video" });
    const smaller = new File([new Uint8Array([9, 9, 9])], "clip-small.mp4", {
      type: "video/mp4",
    });
    Object.defineProperty(smaller, "size", { value: 8 * MEGABYTE });
    shrink.mockResolvedValue(smaller);
    const stages: (number | null)[] = [];
    const answered = await uploadAsset(fileOf(70 * MEGABYTE), {
      uploadId: "id-retry",
      skipMetadata: true,
      onShrink: (percent) => stages.push(percent),
    });
    expect(answered.id).toBe("a-retried");
    expect(shrink).toHaveBeenCalledTimes(1);
    expect(stages[0]).toBe(0);
    expect(stages.at(-1)).toBeNull();
    const posted = service.asset.mock.calls.at(-1)?.[0] as FormData;
    expect((posted.get("file") as File).name).toBe("clip-small.mp4");
    vi.unstubAllGlobals();
  });

  it("clears the shrink stage when local compression fails", async () => {
    service.part.mockRejectedValue(new ApiError("part connection reset", { status: 0, code: "network" }));
    service.begin.mockResolvedValue({
      upload: {
        // A 70 MiB file with a 70 MiB part size needs exactly one ticket URL.
        // Keep this fixture aligned with the production ticket-integrity guard
        // so the test reaches the intended local-compression failure path.
        urls: [{ number: 1, url: "https://compress-fail.test/part-1" }],
        part_size: 70 * MEGABYTE,
        browser_uploads: false,
      },
    });
    const failure = new Error("decoder failed");
    shrink.mockRejectedValue(failure);
    const stages: (number | null)[] = [];
    await expect(
      uploadAsset(fileOf(70 * MEGABYTE), {
        uploadId: "id-compress-fail",
        skipMetadata: true,
        onShrink: (percent) => stages.push(percent),
      }),
    ).rejects.toBe(failure);
    expect(stages).toEqual([0, null]);
    expect(service.asset).not.toHaveBeenCalled();
  });

  it("clears the rewrite stage when the second local encode fails", async () => {
    service.asset.mockRejectedValue(new ApiError("server rejected media", { status: 500, code: "server_error" }));
    const failure = new Error("encoder failed");
    shrink.mockRejectedValue(failure);
    const stages: (number | null)[] = [];
    await expect(
      uploadAsset(fileOf(10 * MEGABYTE), {
        uploadId: "id-rewrite-fail",
        skipMetadata: true,
        onRewrite: (percent) => stages.push(percent),
      }),
    ).rejects.toBe(failure);
    expect(stages).toEqual([0, null]);
    expect(service.asset).toHaveBeenCalledTimes(2);
  });

  it("tries multipart proxy upload before rewriting after a generic API 500", async () => {
    const road = bucket("https://proxy-after-500.test");
    service.asset
      .mockRejectedValueOnce(new ApiError("request body failed", { status: 500, code: "server_error" }))
      .mockRejectedValueOnce(new ApiError("request body failed", { status: 500, code: "server_error" }));
    service.begin.mockResolvedValue({
      upload: { urls: road.urls, part_size: 5 * MEGABYTE, browser_uploads: false },
    });
    const answered = await uploadAsset(fileOf(10 * MEGABYTE), {
      uploadId: "id-proxy-after-500",
      skipMetadata: true,
    });
    expect(answered.id).toBe("a-big");
    expect(service.begin).toHaveBeenCalledTimes(1);
    expect(service.part).toHaveBeenCalledTimes(2);
    expect(service.complete).toHaveBeenCalledTimes(1);
    expect(shrink).not.toHaveBeenCalled();
  });

  it("tries multipart proxy upload for a small video after an API 500", async () => {
    service.asset.mockRejectedValueOnce(new ApiError("request body failed", { status: 500, code: "server_error" }));
    const road = bucket("https://proxy-small-500.test");
    service.begin.mockResolvedValue({
      upload: { urls: road.urls, part_size: 1 * MEGABYTE, browser_uploads: false },
    });
    const answered = await uploadAsset(fileOf(2 * MEGABYTE), {
      uploadId: "id-small-proxy-after-500",
      skipMetadata: true,
    });
    expect(answered.id).toBe("a-big");
    expect(service.begin).toHaveBeenCalledTimes(1);
    expect(service.part).toHaveBeenCalledTimes(2);
    expect(service.complete).toHaveBeenCalledTimes(1);
    expect(shrink).not.toHaveBeenCalled();
  });

  it("answers the asset the server already made instead of starting again", async () => {
    const road = bucket("https://bucket-four.test");
    service.begin.mockResolvedValue({ asset: { id: "a-already", kind: "video" }, upload: { urls: road.urls } });
    const progress: number[] = [];
    const answered = await uploadAsset(fileOf(60 * MEGABYTE), { uploadId: "id-done", skipMetadata: true, onProgress: value => progress.push(value) });
    expect(answered.id).toBe("a-already");
    expect(progress).toEqual([100]);
    expect(service.complete).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });

  it("uses the part proxy without probing a bucket that has not enabled browser uploads", async () => {
    vi.stubGlobal("XMLHttpRequest", FakePart);
    const probe = vi.fn();
    vi.stubGlobal("fetch", probe);
    const road = bucket("https://bucket-five.test");
    service.begin.mockResolvedValue({ upload: { urls: road.urls, part_size: 30 * MEGABYTE } });
    service.forget.mockResolvedValue(undefined);
    const answered = await uploadAsset(fileOf(60 * MEGABYTE), {
      uploadId: "id-blocked",
      skipMetadata: true,
    });
    expect(answered.id).toBe("a-big");
    expect(service.complete).toHaveBeenCalledTimes(1);
    expect(service.asset).not.toHaveBeenCalled();
    expect(service.forget).not.toHaveBeenCalled();
    expect(probe).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });

  it("says so when the bucket refuses this browser and the door cannot carry it", async () => {
    service.part.mockRejectedValue(new ApiError("part connection reset", { status: 0, code: "network" }));
    const road = bucket("https://bucket-six.test");
    service.begin.mockResolvedValue({ upload: { urls: road.urls, part_size: 110 * MEGABYTE } });
    service.forget.mockResolvedValue(undefined);
    await expect(
      uploadAsset(fileOf(200 * MEGABYTE), { uploadId: "id-huge", skipMetadata: true }),
    ).rejects.toThrow("This clip is too large to send from a browser.");
    expect(service.asset).not.toHaveBeenCalled();
    expect(service.forget).toHaveBeenCalledWith("id-huge", expect.objectContaining({ signal: undefined }));
    vi.unstubAllGlobals();
  });
});
