import { afterEach, describe, expect, it, vi } from "vitest";
import { createFileExportTarget } from "./exportTarget";

afterEach(() => vi.unstubAllGlobals());

describe("file-backed export capability gates", () => {
  it("reports an actionable error when OPFS is unavailable", async () => {
    vi.stubGlobal("navigator", {});
    await expect(createFileExportTarget()).rejects.toThrow(
      "This browser does not support temporary file-backed export storage.",
    );
  });

  it("refuses export when cross-tab Web Locks are unavailable", async () => {
    vi.stubGlobal("navigator", {
      storage: { getDirectory: async () => ({ entries: async function* () {} }) },
    });
    await expect(createFileExportTarget()).rejects.toThrow(
      "This browser cannot safely manage temporary export files.",
    );
  });
});
