export interface AudioDuckWindow { at: number; seconds: number }

/** Return the music multiplier while a voiceover window is active. */
export function duckingMultiplier(time: number, voice: AudioDuckWindow | null | undefined, enabled: boolean, amount = 0.35): number {
  if (!enabled || !voice || !Number.isFinite(time) || !Number.isFinite(voice.at) || !Number.isFinite(voice.seconds) || voice.seconds <= 0) return 1;
  if (time < voice.at || time >= voice.at + voice.seconds) return 1;
  if (!Number.isFinite(amount) || amount < 0 || amount > 1) throw new RangeError("Ducking amount must be between 0 and 1.");
  return amount;
}
