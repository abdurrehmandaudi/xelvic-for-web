import { useEffect, useSyncExternalStore } from "react";
import {
  listenForFirstGesture,
  setSoundMuted,
  soundMuted,
  subscribeSwitch,
  switchGate,
} from "@/utils/playback";

export function useSoundSwitch() {
  const muted = useSyncExternalStore(subscribeSwitch, soundMuted, soundMuted);
  const gate = useSyncExternalStore(subscribeSwitch, switchGate, switchGate);

  useEffect(() => {
    listenForFirstGesture();
  }, []);

  return { muted, gate, setMuted: setSoundMuted };
}