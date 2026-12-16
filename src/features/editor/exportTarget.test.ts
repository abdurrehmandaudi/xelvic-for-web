import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("mediabunny", () => ({
  StreamTarget: class {
    constructor() { throw new Error("stream strategy rejected"); }
  },
}));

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

  it("removes the OPFS file and releases its lease when target construction fails", async () => {
    const removeEntry = vi.fn(async () => undefined);
    const abort = vi.fn(async () => undefined);
    const directory = {
      removeEntry,
      async *entries() {},
      getFileHandle: async () => ({ createWritable: async () => ({ abort }) }),
    };
    let released = false;
    vi.stubGlobal("navigator", {
      storage: { getDirectory: async () => directory },
      locks: {
        request: async (_name: string, optionsOrCallback: unknown, maybeCallback?: (lock: object | null) => Promise<void>) => {
          const callback = typeof optionsOrCallback === "function" ? optionsOrCallback as () => Promise<void> : maybeCallback!;
          await callback({});
          released = true;
        },
      },
    });
    vi.stubGlobal("crypto", { randomUUID: () => "11111111-1111-1111-1111-111111111111" });

    await expect(createFileExportTarget()).rejects.toThrow("stream strategy rejected");
    expect(abort).toHaveBeenCalledTimes(1);
    expect(removeEntry).toHaveBeenCalledWith("xelvic-export-11111111-1111-1111-1111-111111111111.tmp");
    // The request callback remains alive until the lease release; seeing it
    // complete proves the construction-failure path did not strand the lock.
    expect(released).toBe(true);
  });
});
