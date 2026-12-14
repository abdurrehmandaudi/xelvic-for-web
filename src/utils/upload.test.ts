import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@/utils/errors";

const service = {
  asset: vi.fn(),
  begin: vi.fn(),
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

const { uploadAsset } = await import("./upload");

const MEGABYTE = 1024 * 1024;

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
  }

  getResponseHeader(name: string) {
    return name.toLowerCase() === "etag" ? this.etag : null;
  }
}

class CorsBlockedPart extends FakePart {
  send(body: Blob) {
    this.sent = body;
    queueMicrotask(() => this.onerror?.());
  }
}

describe("uploadAsset", () => {
  beforeEach(() => {
    shrink.mockReset();
    service.asset.mockReset();
    service.begin.mockReset();
    service.complete.mockReset();
    service.forget.mockReset();
    service.forget.mockResolvedValue(undefined);
    service.asset.mockResolvedValue({ id: "a-small", kind: "video" });
    service.complete.mockResolvedValue({ id: "a-big", kind: "video" });
  });

  it("sends a file under the edge's ceiling in one request", async () => {
    const file = fileOf(10 * MEGABYTE);
    const answered = await uploadAsset(file, { uploadId: "id-one", skipMetadata: true });
    expect(answered.id).toBe("a-small");
    expect(service.begin).not.toHaveBeenCalled();
    const form = service.asset.mock.calls[0][0] as FormData;
    expect(form.get("upload_id")).toBe("id-one");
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

  it("falls back to the API when the server does not advertise bucket CORS", async () => {
    const road = bucket("https://private-bucket.test");
    service.begin.mockResolvedValue({
      upload: { urls: road.urls, part_size: 30 * MEGABYTE, browser_uploads: false },
    });
    const answered = await uploadAsset(fileOf(60 * MEGABYTE), {
      uploadId: "id-cors-fallback",
      skipMetadata: true,
    });
    expect(answered.id).toBe("a-small");
    expect(service.begin).toHaveBeenCalledTimes(1);
    expect(service.forget).toHaveBeenCalledWith("id-cors-fallback");
    expect(service.asset).toHaveBeenCalledTimes(1);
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
    expect(service.forget).toHaveBeenCalledWith("id-stale-cors");
    vi.unstubAllGlobals();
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
    vi.stubGlobal("XMLHttpRequest", FakePart);
    service.begin.mockResolvedValue({
      upload: {
        urls: [{ number: 1, url: "part-1" }],
        part_size: 70 * MEGABYTE,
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

  it("answers the asset the server already made instead of starting again", async () => {
    const road = bucket("https://bucket-four.test");
    service.begin.mockResolvedValue({ asset: { id: "a-already", kind: "video" }, upload: { urls: road.urls } });
    const answered = await uploadAsset(fileOf(60 * MEGABYTE), { uploadId: "id-done", skipMetadata: true });
    expect(answered.id).toBe("a-already");
    expect(service.complete).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });

  it("posts through the API without probing a bucket that has not enabled browser uploads", async () => {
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
    expect(answered.id).toBe("a-small");
    expect(service.complete).not.toHaveBeenCalled();
    expect(service.asset).toHaveBeenCalledTimes(1);
    expect(service.forget).toHaveBeenCalledWith("id-blocked");
    expect(probe).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });

  it("says so when the bucket refuses this browser and the door cannot carry it", async () => {
    vi.stubGlobal("XMLHttpRequest", FakePart);
    const road = bucket("https://bucket-six.test");
    service.begin.mockResolvedValue({ upload: { urls: road.urls, part_size: 110 * MEGABYTE } });
    service.forget.mockResolvedValue(undefined);
    await expect(
      uploadAsset(fileOf(200 * MEGABYTE), { uploadId: "id-huge", skipMetadata: true }),
    ).rejects.toThrow("This clip is too large to send from a browser.");
    expect(service.asset).not.toHaveBeenCalled();
    expect(service.forget).toHaveBeenCalledWith("id-huge");
    vi.unstubAllGlobals();
  });
});
