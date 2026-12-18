import { expect, it } from 'vitest';
import { clampOverlayToDuration, overlayFrameTimestamps, overlaySourceTime } from './overlayTime';
import type { VisualOverlay } from './doc';
it('maps an overlapping video to its local clock and holds the final frame', () => {
  const layer = {start:5,end:10,sourceDuration:2} as VisualOverlay;
  expect(overlaySourceTime(layer,4)).toBeNull();
  expect(overlaySourceTime(layer,5)).toBe(0);
  expect(overlaySourceTime(layer,6)).toBe(1);
  expect(overlaySourceTime(layer,9)).toBeCloseTo(1.999);
  expect(overlaySourceTime(layer,10)).toBeNull();
});
it('keeps a trimmed overlay on its source clock', () => {
  const layer = { start: 5, end: 8, sourceStart: 2, sourceDuration: 10 } as VisualOverlay;
  expect(overlaySourceTime(layer, 5)).toBe(2);
  expect(overlaySourceTime(layer, 6.5)).toBe(3.5);
});
it('generates the same ordered overlay requests as the visible output frames', () => {
  const layer = { start: 0.7, end: 2.4, sourceStart: 1, sourceDuration: 2 } as VisualOverlay;
  const fps = 10, rangeStart = 0.95, rangeEnd = 2.2, origin = 0.3;
  const expected = Array.from({ length: 30 }, (_, index) => index / fps)
    .filter(time => time + 1 / fps > rangeStart && time < rangeEnd)
    .map(time => overlaySourceTime(layer, time)).filter((time): time is number => time !== null).map(time => time + origin);
  expect([...overlayFrameTimestamps(layer, fps, rangeStart, rangeEnd, origin)]).toEqual(expected);
});
it('clamps overlays into a shortened project without leaving invalid bounds', () => {
  const layer = { id: 'late', start: 20, end: 30, x: 0, y: 0, width: 1, height: 1 } as VisualOverlay;
  const clamped = clampOverlayToDuration(layer, 12);
  expect(clamped.start).toBe(2);
  expect(clamped.end).toBe(12);
});
it('fails closed for malformed persisted overlay clocks', () => {
  expect(overlaySourceTime({ start: Number.NaN, end: 2 } as VisualOverlay, 0)).toBeNull();
  expect(overlaySourceTime({ start: 0, end: 2, sourceStart: 3, sourceDuration: 2 } as VisualOverlay, 0)).toBeNull();
  expect(overlaySourceTime({ start: 0, end: 2, sourceDuration: 0 } as VisualOverlay, 0)).toBeNull();
});
