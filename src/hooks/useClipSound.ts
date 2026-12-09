import { useSyncExternalStore } from "react";
import {
  readClipMuted,
  setClipMuted,
  subscribeClipSound,
} from "@/store/sound";

/**
 * The players' shared sound setting: the answer, and the one way to change it.
 *
 * The store is in `store/sound.ts`; this is only the React binding. Every player
 * reads the same value, which is why turning the speaker on in one of them turns
 * it on for the rest rather than for the clip under the thumb.
 */
export function useClipSound(): { muted: boolean; toggle: () => void } {
  const current = useSyncExternalStore(
    subscribeClipSound,
    readClipMuted,
    readClipSound,
  );
  return { muted: current, toggle: () => setClipMuted(!current) };
}

/** Server render: nothing has been pressed, so the answer is the default one. */
function readClipSound(): boolean {
  return false;
}