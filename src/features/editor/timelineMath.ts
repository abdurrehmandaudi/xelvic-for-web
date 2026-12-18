/** Pure timeline geometry. Coordinates are project seconds, not source time. */
export function timeAtPixel(x: number, width: number, duration: number): number {
  if (!Number.isFinite(x) || !Number.isFinite(width) || width <= 0 || !Number.isFinite(duration) || duration <= 0) return 0;
  return Math.max(0, Math.min(duration, (x / width) * duration));
}

/** Pick a readable ruler step at the current scale, including subsecond zoom. */
export function rulerStep(duration: number, width: number, targetPixels = 90): number {
  if (!(duration > 0) || !(width > 0)) return 1;
  const desired = duration * targetPixels / width;
  const power = 10 ** Math.floor(Math.log10(desired));
  const ratio = desired / power;
  return (ratio <= 1 ? 1 : ratio <= 2 ? 2 : ratio <= 5 ? 5 : 10) * power;
}

export function rulerTicks(duration: number, width: number): number[] {
  if (!(duration > 0) || !(width > 0)) return [0];
  const step = rulerStep(duration, width);
  const count = Math.min(250, Math.floor(duration / step));
  return Array.from({ length: count + 1 }, (_, index) => index * step);
}

export function timelineTime(seconds: number, step: number): string {
  const value = Math.max(0, seconds);
  const whole = Math.floor(value + 1e-8);
  const hours = Math.floor(whole / 3600);
  const minutes = Math.floor(whole / 60) % 60;
  const secs = whole % 60;
  const base = hours ? `${hours}:${String(minutes).padStart(2, "0")}:${String(secs).padStart(2, "0")}` : `${minutes}:${String(secs).padStart(2, "0")}`;
  if (step >= 1) return base;
  const digits = Math.min(3, Math.max(1, Math.ceil(-Math.log10(step))));
  const fraction = Math.round((value - whole) * 10 ** digits);
  return `${base}.${String(fraction).padStart(digits, "0")}`;
}

/** Signed keyboard trim step used by normalized timeline clips. */
export function keyboardTrimDelta(direction: "left" | "right", fine = false): number {
  const step = fine ? 1 / 30 : 1 / 10;
  return direction === "left" ? -step : step;
}

/** Convert pointer movement over a clip's own rendered width into timeline seconds. */
export function pointerTrimDelta(deltaPixels: number, clipWidth: number, clipDuration: number): number {
  if (!Number.isFinite(deltaPixels) || !Number.isFinite(clipWidth) || clipWidth <= 0 || !Number.isFinite(clipDuration) || clipDuration <= 0) return 0;
  return deltaPixels * clipDuration / clipWidth;
}
