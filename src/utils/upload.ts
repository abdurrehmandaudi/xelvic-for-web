import { ApiError, isMissingRoute } from "@/utils/errors";
import {
  CLIP_COMPRESS_BYTES,
  browserCanDecode,
  readClipHeader,
  shrinkClip,
} from "@/utils/shrinkClip";
import { uploadService, type DirectPart } from "@/services/upload.service";
import type { Asset } from "@/types/api";

const LIMITS: Record<string, number> = {
  image: 16 * 1024 * 1024,
  voice: 25 * 1024 * 1024,
  audio: 200 * 1024 * 1024,
  video: 600 * 1024 * 1024,
  doc: 25 * 1024 * 1024,
};

export function kindOf(file: File): Asset["kind"] {
  const mime = (file.type || "").toLowerCase();
  if (mime.startsWith("image/")) return "image";
  if (mime.startsWith("video/")) return "video";
  if (mime.startsWith("audio/")) return "audio";
  // A picker that could not name the type — a clip dragged out of an archive,
  // or one this browser has no entry for — is read off its ending instead. A
  // video filed as a document is refused by the server with "the contents do
  // not match its type", which is a true sentence about a file that was fine.
  if (/\.(mp4|m4v|mov|webm|mkv|avi|3gp)$/i.test(file.name)) return "video";
  if (/\.(jpe?g|png|gif|webp|heic|heif|avif|bmp)$/i.test(file.name)) return "image";
  if (/\.(mp3|m4a|m4b|aac|wav|ogg|oga|opus|flac|amr)$/i.test(file.name))
    return "audio";
  return "doc";
}

export function messageKindFor(file: File): string {
  const kind = kindOf(file);
  if (kind === "audio") return "audio";
  return kind;
}

async function imageFacts(file: File, skipThumb = false): Promise<{
  width?: number;
  height?: number;
  thumb?: File;
}> {
  try {
    const bitmap = await createImageBitmap(file);
    if (skipThumb) {
      const facts = { width: bitmap.width, height: bitmap.height };
      bitmap.close();
      return facts;
    }
    const max = 960;
    const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
    const width = Math.round(bitmap.width * scale);
    const height = Math.round(bitmap.height * scale);
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    if (!context) {
      bitmap.close();
      return { width: bitmap.width, height: bitmap.height };
    }
    context.drawImage(bitmap, 0, 0, width, height);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.82));
    const originalWidth = bitmap.width;
    const originalHeight = bitmap.height;
    bitmap.close();
    const thumb = blob
      ? new File([blob], file.name.replace(/\.[^.]+$/, "") + "-thumb.jpg", { type: "image/jpeg" })
      : undefined;
    return { width: originalWidth, height: originalHeight, thumb };
  } catch {
    return {};
  }
}

async function mediaFacts(file: File, type: "video" | "audio", signal?: AbortSignal): Promise<{ width?: number; height?: number; duration_ms?: number }> {
  return new Promise((resolve, reject) => {
    const element = document.createElement(type);
    const url = URL.createObjectURL(file);
    let settled = false;
    const timer = window.setTimeout(() => done({}), 4000);
    const cleanup = () => {
      if (timer !== undefined) window.clearTimeout(timer);
      element.onloadedmetadata = null;
      element.onerror = null;
      element.removeAttribute("src");
      element.load();
      URL.revokeObjectURL(url);
      signal?.removeEventListener("abort", abort);
    };
    const done = (facts: { width?: number; height?: number; duration_ms?: number }) => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve(facts);
    };
    const abort = () => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(new ApiError("The upload was stopped.", { code: "upload_stopped" }));
    };
    if (signal?.aborted) { abort(); return; }
    signal?.addEventListener("abort", abort, { once: true });
    element.preload = "metadata";
    element.onloadedmetadata = () => {
      const media = element as HTMLVideoElement;
      done({
        width: type === "video" ? media.videoWidth || undefined : undefined,
        height: type === "video" ? media.videoHeight || undefined : undefined,
        duration_ms: Number.isFinite(element.duration) ? Math.round(element.duration * 1000) : undefined,
      });
    };
    element.onerror = () => {
      done({});
    };
    element.src = url;
  });
}

export interface UploadOptions {
  kind?: Asset["kind"];
  voice?: boolean;
  signal?: AbortSignal;
  /** Camera captures already have a correctly sized preview; avoid a second JPEG encode. */
  skipThumb?: boolean;
  /** The camera already produced the final dimensions; skip client-side media decoding. */
  skipMetadata?: boolean;
  /**
   * A length the caller already knows, in milliseconds.
   *
   * Only a recording has one, and a recording's is the better number: it is the
   * clock the note was stopped on rather than a container's own idea of how long
   * it is. Asked of Chrome 156 with a two-second recording, an `<audio>` element
   * answers 2.56 s for the MP4/AAC this app records in, and `Infinity` for the
   * WebM/Opus a browser without MP4 falls back to — that container writes its
   * length at the end, where an element reading only the header never looks. A
   * note sent with no length is a note whose bubble cannot say how long it is,
   * which is what the WebM case used to produce.
   */
  durationMs?: number;
  /**
   * The loudness the recording measured while it ran: integers from 0 to 100,
   * oldest first — the same shape the phone's own recorder produces
   * (`recording_controller.dart`) and its own bubble draws.
   */
  waveform?: number[];
  /** Called with 0–100 while the file body is moving to the server. */
  onProgress?: (percent: number) => void;
  /**
   * The id this file goes up under. Minted once per file by the caller and
   * replayed by every retry, so the server can tell "the same file again" from
   * "the same file twice" — a retried post resumes instead of re-sending.
   */
  uploadId?: string;
  /**
   * Called while a clip too big for the front door is written again on this
   * device — 0–100, and null when that stage is over.
   */
  onShrink?: (percent: number | null) => void;
  /**
   * The same, for the second attempt: the server refused the file it was
   * handed, so the clip is being written again as a plain MP4 before it is
   * sent once more.
   */
  onRewrite?: (percent: number | null) => void;
  /**
   * Called once the bytes are all out and the server is still reading them —
   * the wait after the bar reached its end, which used to look like a stall.
   */
  onChecking?: () => void;
}

const DIRECT_UPLOAD_BYTES = 48 * 1024 * 1024;
const API_BODY_CEILING = 95 * 1024 * 1024;
const PART_TRIES = 3;
const TRANSFER_TRIES = 2;

function putPart(
  url: string,
  bytes: Blob,
  onSent: (sent: number) => void,
  signal?: AbortSignal,
): Promise<string> {
  return new Promise((resolve, reject) => {
    let settled = false;
    const request = new XMLHttpRequest();
    const stop = () => {
      try {
        request.abort();
      } catch {
        /* already gone */
      }
    };
    const fail = (error: ApiError) => {
      if (settled) return;
      settled = true;
      signal?.removeEventListener("abort", stop);
      reject(error);
    };
    request.open("PUT", url, true);
    request.timeout = 300_000;
    request.upload.onprogress = (event) => {
      if (event.lengthComputable) onSent(event.loaded);
    };
    request.onload = () => {
      if (settled) return;
      // S3-compatible multipart PUTs may acknowledge a successful part with
      // 200, 201, or 204 depending on the gateway. Treat the whole 2xx class
      // as success; the ETag check below still requires an actual storage
      // confirmation before the part can be completed.
      if (request.status < 200 || request.status >= 300) {
        fail(
          new ApiError("A part of the file was refused.", {
            status: request.status,
            code: "upload_part_refused",
          }),
        );
        return;
      }
      const etag = (
        request.getResponseHeader("ETag") ??
        request.getResponseHeader("etag") ??
        ""
      )
        .replace(/"/g, "")
        .trim();
      if (!etag) {
        fail(
          new ApiError("The storage did not confirm a part.", {
            code: "upload_part_unconfirmed",
          }),
        );
        return;
      }
      settled = true;
      signal?.removeEventListener("abort", stop);
      resolve(etag);
    };
    request.onerror = () =>
      fail(
        new ApiError("The connection dropped while a part was going up.", {
          code: "upload_part_transport",
        }),
      );
    request.ontimeout = () =>
      fail(
        new ApiError("A part of the file stalled.", {
          code: "upload_part_stalled",
        }),
      );
    // XMLHttpRequest.abort() does not invoke onerror. Without handling the
    // abort event, a caller cancellation can leave this promise pending
    // forever while the multipart workers wait for the bucket request.
    request.onabort = () =>
      fail(
        new ApiError(
          signal?.aborted ? "The upload was stopped." : "The part upload was aborted.",
          { code: signal?.aborted ? "upload_stopped" : "upload_part_aborted" },
        ),
      );
    if (signal) {
      if (signal.aborted) {
        fail(new ApiError("The upload was stopped.", { code: "upload_stopped" }));
        return;
      }
      signal.addEventListener("abort", stop, { once: true });
    }
    request.send(bytes);
  });
}

function wait(ms: number, signal?: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    if (signal?.aborted) {
      reject(new ApiError("The upload was stopped.", { code: "upload_stopped" }));
      return;
    }
    const timer = globalThis.setTimeout(done, ms);
    const stop = () => {
      globalThis.clearTimeout(timer);
      signal?.removeEventListener("abort", stop);
      reject(new ApiError("The upload was stopped.", { code: "upload_stopped" }));
    };
    function done() {
      signal?.removeEventListener("abort", stop);
      resolve();
    }
    signal?.addEventListener("abort", stop, { once: true });
    // Close the small race between the initial aborted check and listener
    // registration: an abort that arrived in that window must not leave the
    // retry timer alive.
    if (signal?.aborted) stop();
  });
}

/**
 * A reset has no HTTP response, so it arrives as status zero.  The server
 * de-duplicates by `upload_id`, which makes retrying that one transient failure
 * safe: a reply that was lost after the bytes landed returns the same asset
 * instead of creating a second upload.  This mirrors the mobile uploader.
 */
export function canRetryTransfer(error: unknown, signal?: AbortSignal): boolean {
  if (signal?.aborted || (error instanceof DOMException && error.name === "AbortError")) return false;
  const apiError = error as ApiError;
  const status = apiError.status ?? 0;
  // These are deliberate client or storage refusals, not dropped connections.
  // `ApiError` uses zero as its default status, so status alone cannot tell the
  // two apart.
  if (["upload_bucket_blocked", "upload_not_started", "upload_stopped", "too_large"].includes(apiError.code ?? "")) {
    return false;
  }
  return status === 0 || status === 408 || status === 425 || status === 429 || (status >= 500 && status <= 599);
}

async function uploadThroughApi(
  form: FormData,
  options: Pick<UploadOptions, "signal" | "onProgress" | "onChecking">,
): Promise<Asset> {
  let attempts = 0;
  for (let tries = TRANSFER_TRIES; ; tries -= 1) {
    attempts += 1;
    try {
      return await uploadService.asset(form, {
        signal: options.signal,
        onProgress: options.onProgress,
        onSent: () => {
          if (attempts === 1) options.onChecking?.();
        },
      });
    } catch (error) {
      const status = (error as ApiError).status ?? 0;
      // A video 5xx is handled by uploadAsset's multipart/raw-part recovery.
      // Retrying the same request-body route first can consume the one-shot
      // fallback opportunity and hide a usable multipart response (especially
      // for small files whose mock/API may recover on the second request).
      const code = (error as ApiError).code;
      if ((status >= 500 && status <= 599 && code !== "storage_unavailable") || tries <= 1 || !canRetryTransfer(error, options.signal)) throw error;
      // Let a just-restarted dev proxy or upstream finish accepting connections.
      await wait(750, options.signal);
    }
  }
}

async function directUpload(
  file: File,
  uploadId: string,
  kind: string,
  fields: Record<string, string>,
  options: UploadOptions,
): Promise<Asset> {
  const begun = await uploadService.begin(
    {
      upload_id: uploadId,
      kind,
      size: file.size,
      mime: file.type || "application/octet-stream",
      name: file.name,
    },
    { signal: options.signal },
  );
  // A deduplicated begin response completes the upload without any part
  // transfer. Still settle the caller's progress UI so it cannot remain at
  // zero while the asset is handed to the composer.
  if (begun.asset) {
    options.onProgress?.(100);
    return begun.asset;
  }

  // A malformed ticket may still have allocated a multipart session. Release
  // it before surfacing the contract error so retries cannot accumulate
  // orphan uploads or turn the next request into a generic 500.
  const rejectTicket = async (message: string): Promise<never> => {
    await uploadService.forget(uploadId).catch(() => undefined);
    throw new ApiError(message, { code: "upload_not_started" });
  };

  const urls: DirectPart[] = Array.isArray(begun.upload?.urls)
    ? begun.upload!.urls!
    : [];
  const partSize = Number(begun.upload?.part_size);
  // The ticket is server data.  `NaN`/fractional/unsafe part sizes otherwise
  // pass a simple `<= 0` check and make Blob.slice() silently produce empty or
  // misaligned payloads, which later surfaces as a generic complete/500 error.
  if (!urls.length || !Number.isSafeInteger(partSize) || partSize <= 0) {
    return rejectTicket("The upload could not be started.");
  }
  // A bucket URL by itself says nothing about browser CORS. If the API does
  // not advertise browser PUTs, use its same-origin raw-part proxy instead of
  // probing R2 or abandoning the multipart session and posting the whole file
  // through the request-body ceiling.
  const browserUploads = begun.upload?.browser_uploads === true;

  const carried = new Map<number, string>();
  for (const one of begun.upload?.landed ?? []) {
    const number = Number(one?.number);
    const etag = String(one?.etag ?? "").replace(/"/g, "").trim();
    // Resume metadata is server data. A fractional/unsafe part number or an
    // empty ETag must never reach complete(), otherwise the server can reject
    // an otherwise valid upload with a generic 500 (or assemble the wrong
    // bytes after a retry).
    if (!Number.isSafeInteger(number) || number <= 0 || !etag) {
      return rejectTicket("The upload could not be resumed.");
    }
    if (carried.has(number)) {
      return rejectTicket("The upload could not be resumed.");
    }
    carried.set(number, etag);
  }
  const assembled = begun.upload?.assembled === true;
  if (assembled) carried.clear();

  const sentOf = new Map<number, number>();
  for (const number of carried.keys()) {
    sentOf.set(
      number,
      Math.min(file.size, number * partSize) - (number - 1) * partSize,
    );
  }
  const report = () => {
    let sent = 0;
    for (const value of sentOf.values()) sent += value;
    options.onProgress?.(
      Math.min(99, Math.round((sent / Math.max(1, file.size)) * 100)),
    );
  };
  report();

  // Do not silently discard malformed ticket entries: doing so can make the
  // completion request omit a source part and surface as a generic 500.
  // Normalize and validate the complete URL list before sending any bytes.
  const normalizedUrls: DirectPart[] = [];
  const urlNumbers = new Set<number>();
  for (const part of urls) {
    const number = Number(part?.number);
    if (!Number.isSafeInteger(number) || number <= 0 || typeof part?.url !== "string" || !part.url.trim() || urlNumbers.has(number)) {
      return rejectTicket("The upload could not be started.");
    }
    urlNumbers.add(number);
    normalizedUrls.push({ number, url: part.url });
  }
  // A successful completion needs one signed/proxy destination for every
  // expected part. Accepting a sparse ticket lets a missing part reach the
  // server and surface as the same opaque 500 that originally hid upload
  // failures. The already-assembled fast path is the only valid exception.
  if (!assembled) {
    const expectedParts = Math.max(1, Math.ceil(file.size / partSize));
    // A stale resume ticket can advertise a landed part beyond the current
    // file's part count (for example after the source file was replaced).
    // Never forward that foreign part to completion; it would produce an
    // opaque server-side 500 or assemble bytes outside the current file.
    if (Array.from(carried.keys()).some((number) => number > expectedParts)) {
      return rejectTicket("The upload could not be resumed.");
    }
    if (normalizedUrls.length !== expectedParts || normalizedUrls.some((part) => !urlNumbers.has(part.number)) || Array.from({ length: expectedParts }, (_, index) => index + 1).some((number) => !urlNumbers.has(number))) {
      return rejectTicket("The upload could not be started.");
    }
  }
  const queue: DirectPart[] = assembled
    ? []
    : normalizedUrls.filter((part) => !carried.has(part.number));
  if (!assembled && queue.length !== new Set(queue.map(part => part.number)).size) {
    return rejectTicket("The upload could not be started.");
  }

  const partAbort = new AbortController();
  const forwardAbort = () => partAbort.abort();
  options.signal?.addEventListener("abort", forwardAbort, { once: true });
  // The opening request can resolve at the same time as the caller cancels.
  // An abort that lands before listener registration must still stop workers;
  // otherwise the first part can be sent after the picker has already closed.
  if (options.signal?.aborted) partAbort.abort();
  const partSignal = partAbort.signal;

  const worker = async () => {
    while (queue.length) {
      const part = queue.shift();
      if (!part) return;
      const first = (part.number - 1) * partSize;
      const last = Math.min(file.size, part.number * partSize);
      let highest = 0;
      for (let tries = PART_TRIES; ; tries -= 1) {
        try {
          const bytes = new Blob([file.slice(first, last)], { type: "" });
          const etag = browserUploads
            ? await putPart(
                part.url,
                bytes,
                (sent) => {
                  if (sent > highest) {
                    highest = sent;
                    sentOf.set(part.number, highest);
                    report();
                  }
                },
                partSignal,
              )
            : (await uploadService.part(uploadId, part.number, bytes, {
                signal: partSignal,
                onProgress: (sent) => {
                  if (sent > highest) {
                    highest = sent;
                    sentOf.set(part.number, highest);
                    report();
                  }
                },
              })).etag;
          carried.set(part.number, etag);
          sentOf.set(part.number, last - first);
          report();
          break;
        } catch (error) {
          const worth = canRetryTransfer(error, options.signal);
          if (tries <= 1 || !worth || partSignal.aborted) throw error;
        }
      }
    }
  };
  // If one concurrent part worker fails, abort the sibling immediately. This
  // prevents a failed multipart attempt from continuing to send bytes in the
  // background while the caller starts cleanup/retry.
  try {
    const settled = await Promise.allSettled([
      worker().catch(error => { partAbort.abort(); throw error; }),
      worker().catch(error => { partAbort.abort(); throw error; }),
    ]);
    const failed = settled.find((result): result is PromiseRejectedResult => result.status === "rejected");
    if (failed) throw failed.reason;
  } finally {
    options.signal?.removeEventListener("abort", forwardAbort);
  }

  const parts = [...carried.entries()]
    .sort((left, right) => left[0] - right[0])
    .map(([number, etag]) => ({ number, etag }));

  for (let tries = 2; ; tries -= 1) {
    try {
      const asset = await uploadService.complete(uploadId, parts, fields, {
        signal: options.signal,
      });
      options.onProgress?.(100);
      return asset;
    } catch (error) {
      const worth = canRetryTransfer(error, options.signal);
      if (tries <= 1 || !worth) throw error;
      await wait(2000, options.signal);
    }
  }
}

export async function uploadAsset(file: File, options: UploadOptions = {}): Promise<Asset> {
  // Abort is a caller-owned lifecycle boundary.  Check it before probing
  // media metadata or constructing a request so a cancelled picker cannot
  // still spend time decoding a file and then enter the upload service.
  if (options.signal?.aborted) {
    throw new ApiError("The upload was stopped.", { code: "upload_stopped" });
  }
  const kind = options.voice ? "voice" : (options.kind ?? kindOf(file));
  const limit = LIMITS[kind] ?? LIMITS.doc;
  const uploadId = options.uploadId ?? crypto.randomUUID();
  if (file.size > limit) {
    throw new ApiError(`That file is larger than the ${Math.round(limit / 1024 / 1024)} MB limit for ${kind}.`, {
      code: "too_large",
    });
  }

  const build = async (chosen: File) => {
  const fields: Record<string, string> = { upload_id: uploadId, kind };
  const form = new FormData();
  form.append("file", chosen);
  form.append("upload_id", uploadId);
  form.append("kind", kind);

  if (kind === "image") {
    const facts = options.skipMetadata
      ? {}
      : await imageFacts(chosen, options.skipThumb);
    if (facts.width) {
      form.append("width", String(facts.width));
      fields.width = String(facts.width);
    }
    if (facts.height) {
      form.append("height", String(facts.height));
      fields.height = String(facts.height);
    }
    if (facts.thumb) form.append("thumb", facts.thumb);
  } else if (!options.skipMetadata && (kind === "video" || kind === "audio" || kind === "voice")) {
    // A length the caller already read costs nothing to send; a file whose
    // length was measured while it played needs no second decode before the
    // bytes go up, which is the difference between an upload that starts at
    // once and one that waits on a metadata probe.
    if (options.durationMs !== undefined) {
      form.append("duration_ms", String(Math.round(options.durationMs)));
      fields.duration_ms = String(Math.round(options.durationMs));
    } else {
      const known = kind === "voice";
      if (!known) {
        const facts = await mediaFacts(chosen, kind === "video" ? "video" : "audio", options.signal);
        if (facts.width) {
          form.append("width", String(facts.width));
          fields.width = String(facts.width);
        }
        if (facts.height) {
          form.append("height", String(facts.height));
          fields.height = String(facts.height);
        }
        if (facts.duration_ms) {
          form.append("duration_ms", String(facts.duration_ms));
          fields.duration_ms = String(facts.duration_ms);
        }
      }
    }
    if (options.waveform?.length) {
      form.append("waveform", JSON.stringify(options.waveform));
      fields.waveform = JSON.stringify(options.waveform);
    }
  }

  return { form, fields };
  };

  let chosen = file;
  let built = await build(chosen);
  if (options.signal?.aborted) {
    throw new ApiError("The upload was stopped.", { code: "upload_stopped" });
  }

  // **Past the edge's ceiling the bytes go to the bucket, not the door.** A
  // deployment in front of the API refuses a body over a hundred mebibytes
  // before any code that could answer it sees the request — which is what a
  // failed clip looked like: a connection reset and nothing in any log. The
  // app makes the same switch at the same size.
  if (chosen.size >= DIRECT_UPLOAD_BYTES) {
    let directError: unknown;
    for (let tries = TRANSFER_TRIES; tries > 0; tries -= 1) {
      try {
        return await directUpload(chosen, uploadId, kind, built.fields, options);
      } catch (error) {
        directError = error;
        if (tries > 1 && canRetryTransfer(error, options.signal)) {
          await wait(750, options.signal);
          continue;
        }
        break;
      }
    }

    const refused = (directError as ApiError).code === "upload_bucket_blocked";
    if (
      refused ||
      isMissingRoute(directError) ||
      canRetryTransfer(directError, options.signal)
    ) {
      // Finish the server-side multipart cleanup before retrying through the
      // API.  Starting both requests at once can leave the stale multipart
      // session alive long enough for the API retry to be rejected as a
      // duplicate, which surfaced as the generic 500 after a CORS reset.
      await uploadService.forget(uploadId, { signal: options.signal }).catch(() => undefined);
      if (options.signal?.aborted) {
        throw new ApiError("The upload was stopped.", { code: "upload_stopped" });
      }
    } else {
      throw directError;
    }

    // **A clip this browser cannot hand to the bucket is written again here.**
    // The app's own answer to the same wall: past [clipCompressAboveBytes] a
    // clip is re-encoded on the device before it goes anywhere, which is why the
    // app posts a two-hundred-megabyte recording and a plain request of the same
    // file does not survive. The body that comes out is a social app's, and it
    // fits through the front door.
    if (kind === "video" && chosen.size > CLIP_COMPRESS_BYTES) {
      options.onShrink?.(0);
      let smaller: File | null;
      try {
        smaller = await shrinkClip(chosen, {
          signal: options.signal,
          onProgress: (percent) => options.onShrink?.(percent),
        });
      } finally {
        // Decoder/encoder failure must not leave the composer stuck in the
        // compression stage with its controls disabled.
        options.onShrink?.(null);
      }
      if (smaller && smaller.size < chosen.size) {
        chosen = smaller;
        built = await build(chosen);
      }
    }

    if (chosen.size > API_BODY_CEILING) {
      throw new ApiError(
        "This clip is too large to send from a browser. Send it from the Xelvic app.",
        { code: "upload_too_large_for_web" },
      );
    }
  }

  try {
    return await uploadThroughApi(built.form, {
      signal: options.signal,
      onProgress: options.onProgress,
      onChecking: options.onChecking,
    });
  } catch (error) {
    // **A post the server could not swallow is written again and tried once
    // more.** A five-hundred here is the API failing on the body it was handed
    // — a clip whose container or codec its inspector cannot read, or one too
    // long for the request. Either way it is the one thing this side can
    // change: the same seconds of video, decoded and written back as the plain
    // H.264 MP4 the app itself sends. The rewritten file is allowed to be a
    // little larger than the original; what matters is that the server can read
    // it, not that it is smaller.
    const status = (error as ApiError).status ?? 0;
    // A storage outage is independent of the media bytes. Re-encoding cannot
    // repair R2/network availability and would turn a retryable 503 into an
    // expensive, misleading client-side rewrite.
    if (kind !== "video" || status < 500 || (error as ApiError).code === "storage_unavailable") throw error;

    // A generic 5xx from the request-body route can be an edge/body-parser
    // failure rather than a media failure. Give the multipart route one
    // chance before spending time rewriting an otherwise valid clip. The
    // direct helper uses the same-origin part proxy when bucket CORS is not
    // advertised, and a failed attempt is cleaned before the legacy rewrite
    // fallback continues.
    try {
      return await directUpload(chosen, uploadId, kind, built.fields, options);
    } catch {
      await uploadService.forget(uploadId, { signal: options.signal }).catch(() => undefined);
      if (options.signal?.aborted) {
        throw new ApiError("The upload was stopped.", { code: "upload_stopped" });
      }
    }
    // Preserve the legacy retry for larger files when multipart could not be
    // started at all. If the API accepts the retried body, no transcode is
    // needed; if it fails again, continue to the codec rewrite below.
    if (chosen.size > 4 * 1024 * 1024) {
      try {
        return await uploadThroughApi(built.form, {
          signal: options.signal,
          onProgress: options.onProgress,
        });
      } catch {
        // Continue with the local rewrite recovery.
      }
    }
    // Small clips should not be rewritten just because both server paths
    // rejected them. Larger clips continue to the existing local rewrite
    // recovery after the multipart fallback also fails.
    if (chosen.size <= 4 * 1024 * 1024) throw error;

    const header = await readClipHeader(chosen);
    const decodable = browserCanDecode(header);
    options.onRewrite?.(0);
    let written: File | null;
    try {
      written = await shrinkClip(chosen, {
        signal: options.signal,
        onProgress: (percent) => options.onRewrite?.(percent),
      });
    } finally {
      options.onRewrite?.(null);
    }
    if (written && written.size <= chosen.size * 2) {
      const again = await build(written);
      try {
        return await uploadThroughApi(again.form, {
          signal: options.signal,
          onProgress: options.onProgress,
        });
      } catch (second) {
        throw new ApiError(
          `${(second as ApiError).message} The clip went up as ${written.name} — ${(
            written.size /
            1024 /
            1024
          ).toFixed(1)} MB of ${written.type || "video"}.`,
          { status: (second as ApiError).status, code: (second as ApiError).code },
        );
      }
    }
    throw new ApiError(
      `${(error as ApiError).message} The clip is ${(
        chosen.size /
        1024 /
        1024
      ).toFixed(1)} MB of ${header?.mime || chosen.type || "video"}` +
        (header?.codec ? ` in ${header.codec.toUpperCase()}` : "") +
        (decodable === false
          ? ", which this browser cannot decode — so it cannot write it again either. Send it from the Xelvic app."
          : ", and it could not be written again here."),
      { status, code: (error as ApiError).code },
    );
  }
}

export async function uploadFiles(files: File[], options: UploadOptions = {}): Promise<Asset[]> {
  const uploaded: Asset[] = [];
  for (const file of files) uploaded.push(await uploadAsset(file, options));
  return uploaded;
}
