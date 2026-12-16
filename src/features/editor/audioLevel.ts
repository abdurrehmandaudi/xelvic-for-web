/** Sum active linear audio gains for the editor's clipping indicator. */
export function summedAudioPeak(volumes: readonly number[], masterGain = 1): number {
  if (!Number.isFinite(masterGain) || masterGain < 0 || masterGain > 1) {
    throw new RangeError("Master volume must be between 0 and 1.");
  }
  return volumes.reduce((sum, value) => sum + (Number.isFinite(value) ? Math.max(0, value) : 0), 0) * masterGain;
}
