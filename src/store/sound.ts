/**
 * Whether the clips somebody opened make a noise, for the whole app.
 *
 * Ported from `Sound` in `app/lib/sound.dart`, and kept as the same kind of
 * answer: one setting rather than one per clip, so a speaker turned on for one
 * clip is still on for the next one and nobody has to press it again to find
 * out whether it worked. What it holds is the players that were asked for —
 * the watch page and the mini player. The previews inside a feed keep their own
 * silence, because a browser will not start an unmuted clip nobody has touched.
 *
 * **Loud**, for this visit and no further: a clip somebody opened is a clip
 * they asked to hear, so the answer starts at sound and a press on the speaker
 * is about the clip in front rather than about every clip after it. Silence
 * written down from an earlier visit would be the one setting that could leave
 * a video playing muted with nobody in the room having asked for it.
 *
 * A tiny external store rather than a context, for the same reason
 * `utils/playback` is a registry: the two readers are a player and the button on
 * it, and neither is an ancestor of the other. The React binding is
 * `hooks/useClipSound.ts`.
 */

let muted = false;
const listeners = new Set<() => void>();

export function readClipMuted(): boolean {
  return muted;
}

export function subscribeClipSound(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function setClipMuted(next: boolean): void {
  if (muted === next) return;
  muted = next;
  for (const listener of listeners) listener();
}
