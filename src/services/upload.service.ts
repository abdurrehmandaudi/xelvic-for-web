import api from "@/config/axios";
import { UPLOAD_TIMEOUT_MS } from "@/config/env";
import type { Asset } from "@/types/api";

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
    const response = await api.post<{ asset?: Asset } & Asset>("/chat/assets/", form, {
      signal: options.signal,
      // The default 120s is a conversation's patience; a 600 MB clip is not.
      timeout: UPLOAD_TIMEOUT_MS,
      onUploadProgress: options.onProgress
        ? (event) => {
            if (!event.total) return;
            const percent = Math.round((event.loaded / event.total) * 100);
            if (percent >= 100) options.onSent?.();
            options.onProgress?.(Math.min(99, percent));
          }
        : undefined,
    });
    options.onProgress?.(100);
    const body = response.data;
    return body.asset ?? body;
  },

  begin: async (
    body: { upload_id: string; kind: string; size: number; mime: string; name: string },
    options: { signal?: AbortSignal } = {},
  ): Promise<DirectTicket> => {
    const response = await api.post<DirectTicket>("/chat/assets/upload/", body, {
      signal: options.signal,
      timeout: UPLOAD_TIMEOUT_MS,
    });
    return response.data;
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
    return response.data.asset ?? response.data;
  },

  forget: async (upload: string): Promise<void> => {
    await api.delete(`/chat/assets/upload/${upload}/`);
  },
};
export default uploadService;
