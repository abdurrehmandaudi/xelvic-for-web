import type { AudioProcessing } from "./doc";

export interface AudioProcessorState { lowL: number; lowR: number; prevL: number; prevR: number }

export function normalizeAudioProcessing(value?: AudioProcessing): Required<AudioProcessing> {
  const bounded = (input: unknown, min: number, max: number) => Math.max(min, Math.min(max, typeof input === "number" && Number.isFinite(input) ? input : 0));
  return {
    low: bounded(value?.low, -1, 1),
    mid: bounded(value?.mid, -1, 1),
    high: bounded(value?.high, -1, 1),
    noiseReduction: bounded(value?.noiseReduction, 0, 1),
  };
}

export function createAudioProcessorState(): AudioProcessorState { return { lowL: 0, lowR: 0, prevL: 0, prevR: 0 }; }

/** Apply a bounded, deterministic three-band tone curve and soft noise gate in-place. */
export function processStereoBlock(left: Float32Array, right: Float32Array, value?: AudioProcessing, state = createAudioProcessorState()): AudioProcessorState {
  if (left.length !== right.length) throw new RangeError("Stereo blocks must have equal lengths.");
  const processing = normalizeAudioProcessing(value);
  const lowGain = 10 ** (processing.low * 12 / 20);
  const midGain = 10 ** (processing.mid * 12 / 20);
  const highGain = 10 ** (processing.high * 12 / 20);
  const lowAlpha = 0.08;
  const threshold = processing.noiseReduction * 0.035;
  for (let index = 0; index < left.length; index += 1) {
    const inputL = Number.isFinite(left[index]) ? left[index] : 0;
    const inputR = Number.isFinite(right[index]) ? right[index] : 0;
    state.lowL += lowAlpha * (inputL - state.lowL);
    state.lowR += lowAlpha * (inputR - state.lowR);
    const highL = inputL - state.prevL;
    const highR = inputR - state.prevR;
    const midL = inputL - state.lowL - highL;
    const midR = inputR - state.lowR - highR;
    let outputL = state.lowL * lowGain + midL * midGain + highL * highGain;
    let outputR = state.lowR * lowGain + midR * midGain + highR * highGain;
    if (threshold > 0) {
      // Gate on the incoming signal, not the filtered tail, so a loud prior
      // frame cannot keep a genuinely quiet sample open.
      const level = Math.max(Math.abs(inputL), Math.abs(inputR));
      const gate = level <= threshold ? 0 : level >= threshold * 2 ? 1 : (level - threshold) / threshold;
      const scale = 1 - processing.noiseReduction * (1 - gate);
      outputL *= scale; outputR *= scale;
    }
    left[index] = Math.max(-1, Math.min(1, outputL));
    right[index] = Math.max(-1, Math.min(1, outputR));
    state.prevL = inputL; state.prevR = inputR;
  }
  return state;
}
