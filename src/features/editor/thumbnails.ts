/** A bounded queue prevents a split-heavy timeline opening hundreds of decoders. */
type Job = { url: string; time: number; cancelled: boolean; done: (value: string | null) => void; stop?: () => void };
const pending: Job[] = [];
const cache = new Map<string, string>();
let active = 0;
// Decode one source at a time and reuse the decoder for adjacent requests. This
// keeps long timelines deterministic and avoids creating a video element for
// every random frame request.
const LIMIT = 1;
const CACHE_LIMIT = 48;
let decoder: HTMLVideoElement | null = null;
let decoderUrl: string | null = null;
let releaseTimer: number | null = null;
let activeStop: (() => void) | null = null;

function key(job: Pick<Job, "url" | "time">) { return `${job.url}\n${Math.round(job.time * 10)}`; }

function runNext() {
  while (active < LIMIT && pending.length) {
    const job = pending.shift()!;
    if (job.cancelled) continue;
    active += 1;
    if (!decoder) decoder = document.createElement("video");
    const video = decoder;
    if (releaseTimer !== null) { window.clearTimeout(releaseTimer); releaseTimer = null; }
    if (decoderUrl !== job.url) {
      video.removeAttribute("src");
      video.load();
      decoderUrl = job.url;
    }
    video.preload = "metadata";
    video.muted = true;
    let settled = false;
    const timer = window.setTimeout(() => finish(null), 8000);
    function finish(result: string | null) {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      video.onloadedmetadata = null;
      video.onseeked = null;
      video.onerror = null;
      active -= 1;
      activeStop = null;
      if (!job.cancelled && result) {
        cache.set(key(job), result);
        if (cache.size > CACHE_LIMIT) cache.delete(cache.keys().next().value!);
      }
      // A consumer callback is application code and can theoretically throw.
      // Keep queue/decoder lifecycle deterministic even in that case; the
      // original exception is intentionally allowed to propagate.
      try {
        if (!job.cancelled) job.done(result);
      } finally {
        if (!pending.length && active === 0 && releaseTimer === null) {
          releaseTimer = window.setTimeout(() => {
            if (active || pending.length || !decoder) return;
            decoder.onloadedmetadata = null;
            decoder.onseeked = null;
            decoder.onerror = null;
            decoder.removeAttribute("src");
            decoder.load();
            decoder = null;
            decoderUrl = null;
            releaseTimer = null;
          }, 1000);
        }
        runNext();
      }
    }
    job.stop = () => finish(null);
    activeStop = job.stop;
    video.onloadedmetadata = () => {
      try { video.currentTime = Math.min(job.time + 0.1, Math.max(0, video.duration - 0.1)); }
      catch { finish(null); }
    };
    video.onseeked = () => {
      try {
        const canvas = document.createElement("canvas");
        canvas.width = 160;
        canvas.height = 90;
        const ctx = canvas.getContext("2d");
        if (!ctx) return finish(null);
        ctx.drawImage(video, 0, 0, 160, 90);
        finish(canvas.toDataURL("image/jpeg", 0.65));
      } catch { finish(null); }
    };
    video.onerror = () => finish(null);
    if (video.src !== job.url) video.src = job.url;
  }
}

/** Release the shared decoder when an editor unmounts or a route changes. */
export function releaseThumbnailDecoder() {
  pending.splice(0).forEach(job => { job.cancelled = true; });
  activeStop?.();
  activeStop = null;
  if (releaseTimer !== null) { window.clearTimeout(releaseTimer); releaseTimer = null; }
  if (decoder) {
    decoder.onloadedmetadata = null;
    decoder.onseeked = null;
    decoder.onerror = null;
    decoder.removeAttribute("src");
    decoder.load();
  }
  decoder = null;
  decoderUrl = null;
}

export function requestThumbnail(url: string, time: number, done: (value: string | null) => void): () => void {
  const job: Job = { url, time, done, cancelled: false };
  const cacheKey = key(job);
  const found = cache.get(cacheKey);
  if (found) {
    // Cache hits are active timeline usage too. Refresh recency so a
    // frequently-visible thumbnail survives split-heavy timelines that fill
    // the bounded cache with one-off frame requests.
    cache.delete(cacheKey);
    cache.set(cacheKey, found);
    done(found);
    return () => undefined;
  }
  pending.push(job);
  runNext();
  return () => {
    job.cancelled = true;
    const index = pending.indexOf(job);
    if (index >= 0) pending.splice(index, 1);
    job.stop?.();
  };
}
