import { beforeEach, describe, expect, it, vi } from "vitest";

const { api } = vi.hoisted(() => ({
  api: { get: vi.fn(), post: vi.fn(), delete: vi.fn() },
}));

vi.mock("@/config/axios", () => ({ default: api }));

import { publicService } from "./public.service";

describe("public preview fetch", () => {
  beforeEach(() => {
    api.get.mockReset();
    api.get.mockResolvedValue({ data: new Blob(["png"], { type: "image/png" }) });
  });

  it("fetches the drop preview PNG in the asked theme, tokenless", async () => {
    const blob = await publicService.preview("drop", "d-1", "dark");
    expect(blob).toBeInstanceOf(Blob);
    expect(api.get).toHaveBeenCalledWith("/public/preview/drop/d-1/", {
      params: { theme: "dark" },
      responseType: "blob",
      skipAuth: true,
    });
  });

  it("defaults to the light theme and encodes the id", async () => {
    await publicService.preview("vibe", "a b");
    expect(api.get).toHaveBeenCalledWith("/public/preview/vibe/a%20b/", {
      params: { theme: "light" },
      responseType: "blob",
      skipAuth: true,
    });
  });

  it("can fetch the fallback preview in a theme", async () => {
    await publicService.previewFallback("light");
    expect(api.get).toHaveBeenCalledWith("/public/preview/fallback/", {
      params: { theme: "light" },
      responseType: "blob",
      skipAuth: true,
    });
  });

  it("keeps the public post reads tokenless", async () => {
    api.get.mockResolvedValueOnce({ data: { drop: { id: "d1" } } });
    const drop = await publicService.drop("d1");
    expect(drop.id).toBe("d1");
    expect(api.get).toHaveBeenCalledWith("/public/drop/d1/", { skipAuth: true });

    api.get.mockResolvedValueOnce({ data: { vibe: { id: "v1" } } });
    const vibe = await publicService.vibe("v1");
    expect(vibe.id).toBe("v1");
    expect(api.get).toHaveBeenCalledWith("/public/vibe/v1/", { skipAuth: true });
  });
});
