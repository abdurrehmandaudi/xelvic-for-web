import { describe, expect, it } from "vitest";
import { setPreservesPitch } from "./mediaPitch";

describe("setPreservesPitch", () => {
  it("sets the standard and vendor media pitch flags together", () => {
    const media = {} as HTMLMediaElement & { mozPreservesPitch?: boolean; webkitPreservesPitch?: boolean };
    setPreservesPitch(media, false);
    expect(media.preservesPitch).toBe(false);
    expect(media.mozPreservesPitch).toBe(false);
    expect(media.webkitPreservesPitch).toBe(false);
    setPreservesPitch(media, true);
    expect(media.preservesPitch).toBe(true);
    expect(media.mozPreservesPitch).toBe(true);
    expect(media.webkitPreservesPitch).toBe(true);
  });
});
