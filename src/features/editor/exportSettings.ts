export type ExportFormat = "mp4";

/** Settings accepted by the browser publishing encoder. */
export interface ExportSettings {
  format: ExportFormat;
  width: number;
  height: number;
  fps: number;
  videoBitrate: number;
  audioBitrate: number;
}

export type ExportSettingsInput = Partial<ExportSettings> & Pick<ExportSettings, "width" | "height" | "fps">;

/** Normalize UI settings without silently advertising unsupported formats. */
export function normalizeExportSettings(input: ExportSettingsInput): ExportSettings {
  if (input.format !== undefined && input.format !== "mp4") throw new Error("Deterministic publishing supports MP4 only.");
  const width = input.width;
  const height = input.height;
  const fps = input.fps;
  const videoBitrate = input.videoBitrate ?? 4_000_000;
  const audioBitrate = input.audioBitrate ?? 128_000;
  if (!Number.isInteger(width) || width < 2 || width % 2 || !Number.isInteger(height) || height < 2 || height % 2) throw new Error("Export dimensions must be positive even integers.");
  // The frame planner and CanvasSource support the common delivery range up
  // to 60fps. The final mediabunny capability probe still decides whether a
  // particular browser/codec combination can encode the requested rate.
  if (!Number.isFinite(fps) || fps <= 0 || fps > 60) throw new Error("This encoder supports frame rates from 1 to 60 fps.");
  // Bitrates are passed directly to WebCodecs/mediabunny.  Reject decimal
  // or otherwise non-integral persisted values before a capability probe;
  // some browsers throw for these instead of returning `false`, which used
  // to turn a recoverable settings error into an opaque export failure.
  if (!Number.isSafeInteger(videoBitrate) || videoBitrate < 100_000) throw new Error("Video bitrate is invalid.");
  if (!Number.isSafeInteger(audioBitrate) || audioBitrate < 16_000) throw new Error("Audio bitrate is invalid.");
  return { format: "mp4", width, height, fps, videoBitrate, audioBitrate };
}

/** Capability probe kept separate from UI so unsupported codecs are explicit. */
export async function canEncodeExport(media: {
  canEncodeVideo: (codec: string, options: { width: number; height: number; frameRate: number; bitrate: number }) => Promise<boolean>;
  canEncodeAudio: (codec: string, options: { numberOfChannels: number; sampleRate: number; bitrate: number }) => Promise<boolean>;
}, settings: ExportSettings): Promise<{ video: boolean; audio: boolean }> {
  // Capability APIs are allowed to reject for unsupported dimensions/rates.
  // Treat that the same as a negative probe so callers can present a useful
  // unsupported-settings message and offer another preset.
  const probe = async (run: () => Promise<boolean>): Promise<boolean> => {
    try { return await run(); } catch { return false; }
  };
  const video = await probe(() => media.canEncodeVideo("avc", { width: settings.width, height: settings.height, frameRate: settings.fps, bitrate: settings.videoBitrate }));
  const audio = await probe(() => media.canEncodeAudio("aac", { numberOfChannels: 2, sampleRate: 48_000, bitrate: settings.audioBitrate }));
  return { video, audio };
}
