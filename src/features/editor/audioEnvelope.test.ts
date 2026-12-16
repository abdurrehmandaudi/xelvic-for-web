import { describe, it, expect } from 'vitest';
import { audioEnvelope } from './audioEnvelope';
describe('audio fades', () => {
  it('resumes inside a fade without restarting it', () => {
    const envelope = audioEnvelope(10, 0.8, 2, 4);
    expect(envelope.valueAt(1)).toBeCloseTo(0.4);
    expect(envelope.valueAt(8)).toBeCloseTo(0.4);
    expect(envelope.valueAt(5)).toBe(0.8);
  });
  it('scales overlapping fades into the layer duration', () => {
    const envelope = audioEnvelope(2, 1, 4, 4);
    expect(envelope.points).toEqual([{time:0,value:0},{time:1,value:1},{time:2,value:0}]);
  });
  it('preserves unfaded gain and rejects invalid timing', () => {
    expect(audioEnvelope(2, 0.7).valueAt(0)).toBe(0.7);
    expect(() => audioEnvelope(0, 1)).toThrow();
  });
});
