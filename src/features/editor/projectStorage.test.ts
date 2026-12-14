import { afterEach, expect, it, vi } from "vitest";
import { recipeToStudioProject } from "./recipeProjectAdapter";
import { saveStudioProject } from "./projectStorage";

const project = () => {
  const file = new File(["video"], "clip.mp4", { type: "video/mp4" });
  return recipeToStudioProject({
    pieces: [{ id: "clip", file, url: "blob:clip", span: 1, start: 0, end: 1, speed: 1, muted: false, width: 16, height: 9 }],
    overlays: [], words: [], look: "original", background: "#000", music: [], voice: null,
  }, { id: "project-1", name: "Project", width: 16, height: 9 });
};

afterEach(() => vi.unstubAllGlobals());

it("uses an owner-scoped Web Lock before normalized project persistence", async () => {
  const request = vi.fn((_name: string, _options: { mode: "exclusive" }, callback: () => Promise<void>) => callback());
  vi.stubGlobal("navigator", { locks: { request } });
  await expect(saveStudioProject("account-1", project())).rejects.toThrow("unavailable");
  expect(request).toHaveBeenCalledWith("xelvic-project:account-1", { mode: "exclusive" }, expect.any(Function));
});
