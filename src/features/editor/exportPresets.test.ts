import { describe, expect, it } from "vitest";
import { qualityPresetFor, settingsForQuality } from "./exportPresets";

describe("export quality presets", () => {
  it("maps supported bitrate pairs to named presets", () => {
    expect(qualityPresetFor(2_000_000, 96_000)).toBe("draft");
    expect(qualityPresetFor(16_000_000, 256_000)).toBe("master");
    expect(qualityPresetFor(5_000_000, 128_000)).toBe("custom");
  });

  it("returns immutable preset settings and ignores custom/unknown values", () => {
    expect(settingsForQuality("high")).toEqual({ videoBitrate: 8_000_000, audioBitrate: 192_000 });
    expect(settingsForQuality("custom")).toBeNull();
    expect(settingsForQuality("unexpected")).toBeNull();
  });
});
