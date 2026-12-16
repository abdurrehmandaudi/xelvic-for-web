export type ExportQualityPreset = "draft" | "standard" | "high" | "master" | "custom";

export interface ExportQualitySettings {
  videoBitrate: number;
  audioBitrate: number;
}

export const EXPORT_QUALITY_PRESETS: Record<Exclude<ExportQualityPreset, "custom">, ExportQualitySettings> = {
  draft: { videoBitrate: 2_000_000, audioBitrate: 96_000 },
  standard: { videoBitrate: 4_000_000, audioBitrate: 128_000 },
  high: { videoBitrate: 8_000_000, audioBitrate: 192_000 },
  master: { videoBitrate: 16_000_000, audioBitrate: 256_000 },
};

export function qualityPresetFor(videoBitrate: number, audioBitrate: number): ExportQualityPreset {
  const preset = (Object.keys(EXPORT_QUALITY_PRESETS) as Array<Exclude<ExportQualityPreset, "custom">>)
    .find(key => EXPORT_QUALITY_PRESETS[key].videoBitrate === videoBitrate && EXPORT_QUALITY_PRESETS[key].audioBitrate === audioBitrate);
  return preset ?? "custom";
}

export function settingsForQuality(value: string): ExportQualitySettings | null {
  if (!(value in EXPORT_QUALITY_PRESETS)) return null;
  return EXPORT_QUALITY_PRESETS[value as Exclude<ExportQualityPreset, "custom">];
}
