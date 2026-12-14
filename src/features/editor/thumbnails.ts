/** A bounded queue prevents a split-heavy timeline opening hundreds of decoders. */
type Job = { url: string; time: number; cancelled: boolean; done: (value: string | null) => void; stop?: () => void };
const pending: Job[] = [];
const cache = new Map<string, string>();
let active = 0;
const LIMIT = 2;
const CACHE_LIMIT = 48;

function key(job: Pick<Job, "url" | "time">) { return `${job.url}\n${Math.round(job.time * 10)}`; }

function runNext() {
  while (active < LIMIT && pending.length) {
    const job = pending.shift()!;
    if (job.cancelled) continue;
    active += 1;
    const video = document.createElement("video");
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
      video.removeAttribute("src");
      video.load();
      active -= 1;
      if (!job.cancelled && result) {
        cache.set(key(job), result);
        if (cache.size > CACHE_LIMIT) cache.delete(cache.keys().next().value!);
      }
      if (!job.cancelled) job.done(result);
      runNext();
    }
    job.stop = () => finish(null);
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
    video.src = job.url;
  }
}

export function requestThumbnail(url: string, time: number, done: (value: string | null) => void): () => void {
  const job: Job = { url, time, done, cancelled: false };
  const found = cache.get(key(job));
  if (found) { done(found); return () => undefined; }
  pending.push(job);
  runNext();
  return () => {
    job.cancelled = true;
    const index = pending.indexOf(job);
    if (index >= 0) pending.splice(index, 1);
    job.stop?.();
  };
}
