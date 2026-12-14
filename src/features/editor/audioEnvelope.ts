/** Piecewise-linear gain envelope, evaluated on the audio layer's own clock. */
export function audioEnvelope(duration: number, gain: number, fadeIn = 0, fadeOut = 0) {
  if (![duration, gain, fadeIn, fadeOut].every(Number.isFinite) || duration <= 0 || gain < 0 || fadeIn < 0 || fadeOut < 0) throw new RangeError('Invalid audio envelope.');
  const scale = Math.min(1, duration / Math.max(duration, fadeIn + fadeOut));
  const incoming = fadeIn * scale, outgoing = fadeOut * scale;
  const valueAt = (time: number) => gain * Math.max(0, Math.min(1, incoming ? time / incoming : 1, outgoing ? (duration - time) / outgoing : 1));
  return {
    valueAt,
    points: [...new Set([0, incoming, duration - outgoing, duration])].sort((a, b) => a - b).map(time => ({ time, value: valueAt(time) })),
  };
}
