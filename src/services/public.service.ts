import api from "@/config/axios";
import type { Drop, Profile } from "@/types/api";

/**
 * The open web's read-only doors.
 *
 * `/public/profile/<handle>/`, `/public/drop/<id>/` and `/public/vibe/<id>/`
 * answer without a session — they are the server half of the pages a search
 * result lands on. The payloads carry no reader answers (`liked`, `mine`,
 * `can_view` for me): a public page is the same for everybody.
 *
 * Never send a token here. A signed-in reader belongs on the app's own page,
 * where the relation, the gate and the actions already exist.
 */
export const publicService = {
  profile: async (
    username: string,
  ): Promise<{ profile: Profile; posts: Drop[] }> => {
    const response = await api.get<{ profile: Profile; posts: Drop[] }>(
      `/public/profile/${encodeURIComponent(username)}/`,
      { skipAuth: true },
    );
    return response.data;
  },

  drop: async (id: string): Promise<Drop> => {
    const response = await api.get<{ drop: Drop }>(
      `/public/drop/${encodeURIComponent(id)}/`,
      { skipAuth: true },
    );
    return response.data.drop;
  },

  vibe: async (id: string): Promise<Drop> => {
    const response = await api.get<{ vibe: Drop }>(
      `/public/vibe/${encodeURIComponent(id)}/`,
      { skipAuth: true },
    );
    return response.data.vibe;
  },

  /**
   * The generated 1200×630 share image for a post, in the asked theme.
   *
   * Tokenless and public, the same door as the post itself: a share card is
   * fetched by the browser before anything is sent, and a viewer who may see
   * the post is somebody who may preview it. The answer is raw PNG bytes.
   */
  preview: async (
    kind: "drop" | "vibe",
    id: string,
    theme: "light" | "dark" = "light",
  ): Promise<Blob> => {
    const response = await api.get<Blob>(
      `/public/preview/${kind}/${encodeURIComponent(id)}/`,
      { params: { theme }, responseType: "blob", skipAuth: true },
    );
    return response.data;
  },

  /**
   * The preview card for a signed-in share sheet: the app's own door first,
   * because it can draw a private or marked post for the person who may see
   * it, then the public door for a build without a session.
   */
  previewForShare: async (
    kind: "drop" | "vibe",
    id: string,
    theme: "light" | "dark" = "light",
  ): Promise<Blob> => {
    try {
      const response = await api.get<Blob>(
        `/previews/${kind}/${encodeURIComponent(id)}/image/`,
        { params: { theme }, responseType: "blob" },
      );
      return response.data;
    } catch {
      return publicService.preview(kind, id, theme);
    }
  },

  /** The generic preview card for a theme, when a post preview cannot be drawn. */
  previewFallback: async (theme: "light" | "dark" = "light"): Promise<Blob> => {
    const response = await api.get<Blob>("/public/preview/fallback/", {
      params: { theme },
      responseType: "blob",
      skipAuth: true,
    });
    return response.data;
  },
};

export default publicService;
