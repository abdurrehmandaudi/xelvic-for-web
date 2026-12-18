import api from "@/config/axios";
import { UPLOAD_TIMEOUT_MS } from "@/config/env";
import type { Asset } from "@/types/api";
import { ApiError } from "@/utils/errors";

export interface UploadCallOptions {
  signal?: AbortSignal;
  /** Called with 0–100 while the file body is moving to the server. */
  onProgress?: (percent: number) => void;
  /** Called once the whole body is out: from here the server is reading it. */
  onSent?: () => void;
}

export interface DirectPart {
  number: number;
  url: string;
}

export interface DirectTicket {
  asset?: Asset;
  upload?: {
    urls?: DirectPart[];
    part_size?: number;
    /** True only after the bucket is configured to accept browser CORS PUTs. */
    browser_uploads?: boolean;
    landed?: { number?: number; etag?: string }[];
    assembled?: boolean;
  };
}

function assetFromResponse(body: { asset?: Asset } & Partial<Asset>): Asset {
  const candidate = body?.asset ?? body;
  if (!candidate || typeof candidate !== "object" || typeof candidate.id !== "string" || !candidate.id.trim() || typeof candidate.kind !== "string" || !candidate.kind.trim()) {
    throw new ApiError("The server returned an invalid upload response.", {
      code: "upload_invalid_response",
      body,
    });
  }
  return candidate as Asset;
}

/**
 * Files on their way to the server.
 *
 * This is the one road that needs a progress bar, and axios reports the body
 * going up — so the hand-rolled XHR this used to take is gone. The response is
 * either bare or wrapped in `{"asset": ...}` depending on the road, and both
 * shapes are handed back the same way they always were.
 */
export const uploadService = {
  asset: async (form: FormData, options: UploadCallOptions = {}): Promise<Asset> => {
    // Axios may emit more than one terminal progress event (for example when
    // a browser flushes a final buffered chunk). Keep the lifecycle callback
    // edge-triggered so callers do not start the server-reading phase twice.
    let sentNotified = false;
    const response = await api.post<{ asset?: Asset } & Asset>("/chat/assets/", form, {
      signal: options.signal,
      // The default 120s is a conversation's patience; a 600 MB clip is not.
      timeout: UPLOAD_TIMEOUT_MS,
      onUploadProgress: options.onProgress
        ? (event) => {
            if (!event.total) return;
            const percent = Math.round((event.loaded / event.total) * 100);
            if (percent >= 100 && !sentNotified) {
              sentNotified = true;
              options.onSent?.();
            }
            options.onProgress?.(Math.min(99, percent));
          }
        : undefined,
    });
    options.onProgress?.(100);
    return assetFromResponse(response.data);
  },

  begin: async (
    body: { upload_id: string; kind: string; size: number; mime: string; name: string },
    options: { signal?: AbortSignal; onProgress?: (sent: number) => void } = {},
  ): Promise<DirectTicket> => {
    const response = await api.post<DirectTicket>("/chat/assets/upload/", body, {
      signal: options.signal,
      timeout: UPLOAD_TIMEOUT_MS,
    });
    const ticket = response.data;
    if (!ticket || typeof ticket !== "object") {
      throw new ApiError("The server returned an invalid upload ticket.", {
        code: "upload_invalid_response",
        body: ticket,
      });
    }
    // A deduplicated upload may finish during begin. Validate that fast path
    // exactly like the normal and complete endpoints.
    if (ticket.asset) assetFromResponse({ asset: ticket.asset });
    return ticket;
  },

  complete: async (
    upload: string,
    parts: { number: number; etag: string }[],
    fields: Record<string, string>,
    options: { thumb?: File; signal?: AbortSignal } = {},
  ): Promise<Asset> => {
    const form = new FormData();
    form.append("parts", JSON.stringify(parts));
    for (const [key, value] of Object.entries(fields)) form.append(key, value);
    if (options.thumb) form.append("thumb", options.thumb);
    const response = await api.post<{ asset?: Asset } & Asset>(
      `/chat/assets/upload/${upload}/complete/`,
      form,
      { signal: options.signal, timeout: UPLOAD_TIMEOUT_MS },
    );
    return assetFromResponse(response.data);
  },

  /**
   * Send one multipart slice through the API when the bucket does not expose
   * browser CORS. The server-side part proxy accepts the raw bytes (not a
   * multipart envelope), so the request stays below the API body ceiling and
   * avoids the R2 preflight that used to reset large uploads.
   */
  part: async (
    upload: string,
    number: number,
    bytes: Blob,
    options: { signal?: AbortSignal; onProgress?: (sent: number) => void } = {},
  ): Promise<{ number: number; etag: string }> => {
    const response = await api.post<{ number?: number; etag?: string }>(
      `/chat/assets/upload/${upload}/part/${number}/`,
      bytes,
      {
        signal: options.signal,
        timeout: UPLOAD_TIMEOUT_MS,
        headers: { "Content-Type": "application/octet-stream" },
        onUploadProgress: options.onProgress
          ? (event) => {
              if (event.lengthComputable) options.onProgress?.(event.loaded);
            }
          : undefined,
      },
    );
    const reportedNumber = response.data?.number;
    if (reportedNumber !== undefined && (!Number.isSafeInteger(reportedNumber) || reportedNumber !== number)) {
      throw new ApiError("The server confirmed the wrong upload part.", {
        code: "upload_part_unconfirmed",
        body: response.data,
      });
    }
    const etag = String(response.data?.etag ?? "").replace(/"/g, "").trim();
    if (!etag) {
      throw new ApiError("The server did not confirm this upload part.", {
        code: "upload_part_unconfirmed",
      });
    }
    return { number, etag };
  },

  forget: async (upload: string, options: { signal?: AbortSignal } = {}): Promise<void> => {
    await api.delete(`/chat/assets/upload/${upload}/`, {
      signal: options.signal,
      timeout: UPLOAD_TIMEOUT_MS,
    });
  },
};
export default uploadService;
