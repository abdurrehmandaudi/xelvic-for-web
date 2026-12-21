import { afterEach, expect, it, vi } from "vitest";
import { recipeToStudioProject } from "./recipeProjectAdapter";
import { normalizeProjectSummaries, packProject, saveStudioProject, shouldPersistProject, unpackProject } from "./projectStorage";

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

it("rejects a normalized project row belonging to another account", () => {
  const row = packProject("account-1", project());
  expect(() => unpackProject(row, "account-2")).toThrow("does not belong");
});

it("rejects corrupted project timestamp metadata during recovery", () => {
  const row = packProject("account-1", project());
  row.modifiedAt = Number.NaN;
  expect(() => unpackProject(row)).toThrow("timestamps are invalid");
});

it("turns malformed persisted rows into a recovery error instead of a TypeError", () => {
  expect(() => unpackProject(null as never)).toThrow("Unsupported or damaged project");
  const row = packProject("account-1", project());
  expect(() => unpackProject({ ...row, assets: [null] } as never)).toThrow("Missing media: unknown");
});

it("rejects corrupt metadata even when the persisted asset is unreferenced", () => {
  const row = packProject("account-1", project());
  expect(() => unpackProject({ ...row, assets: [{ ...row.assets[0], kind: "other" }] } as never)).toThrow("Incompatible media");
  expect(() => unpackProject({ ...row, assets: [{ ...row.assets[0], lastModified: Number.NaN }] } as never)).toThrow("Media metadata is invalid");
});

it("rejects invalid project timestamps before persistence", () => {
  const value = project();
  value.createdAt = Number.POSITIVE_INFINITY;
  expect(() => packProject("account-1", value)).toThrow("timestamps are invalid");
});

it("does not let an older normalized-project snapshot overwrite a newer one", () => {
  expect(shouldPersistProject({ modifiedAt: 20 }, { modifiedAt: 19 })).toBe(false);
  expect(shouldPersistProject({ modifiedAt: 20 }, { modifiedAt: 20 })).toBe(true);
  expect(shouldPersistProject(undefined, { modifiedAt: 1 })).toBe(true);
});

it("normalizes and orders only valid project index summaries", () => {
  expect(normalizeProjectSummaries([
    { id: "older", name: "Older", createdAt: 1, modifiedAt: 2, ignored: true },
    { id: "newer", name: "Newer", createdAt: 3, modifiedAt: 4 },
  ])).toEqual([
    { id: "newer", name: "Newer", createdAt: 3, modifiedAt: 4 },
    { id: "older", name: "Older", createdAt: 1, modifiedAt: 2 },
  ]);
});

it("fails closed on malformed project index metadata", () => {
  expect(() => normalizeProjectSummaries([{ id: "", name: "Broken", createdAt: 1, modifiedAt: 1 }])).toThrow("Project index metadata is invalid");
  expect(() => normalizeProjectSummaries([{ id: "ok", name: "Broken", createdAt: 1, modifiedAt: Number.NaN }])).toThrow("Project index metadata is invalid");
  expect(() => normalizeProjectSummaries(null)).toThrow("Project index is damaged");
});
