import type { Tone } from "@/theme/catalog";
import { TONES_MOST } from "@/theme/shelf";

/** The first colour leads the app. At capacity only the last slot is replaced. */
export function pickTone(current: Tone[], tone: Tone, many: boolean): Tone[] {
  if (!many) return [tone];
  if (current.some(item => item.name === tone.name)) {
    return current.length === 1 ? current : current.filter(item => item.name !== tone.name);
  }
  return [...current.slice(0, TONES_MOST - 1), tone];
}
