import { videosService } from "@/services/videos.service";

const KEY = "xelvic.watch.pending";
const EVERY = 10;
const FLOOR = 1;
const CAP = 50;
const RETRY = 15_000;

interface Watching {
  best: number;
  duration: number;
  asked: number;
  sent: number;
  sending: boolean;
  again: boolean;
}

interface Pending {
  drop: string;
  seconds: number;
  duration: number;
}

const watching = new Map<string, Watching>();
let pending: Pending[] | null = null;
let lastTry = 0;

function load(): Pending[] {
  if (pending) return pending;
  const out: Pending[] = [];
  try {
    const raw = window.localStorage.getItem(KEY);
    if (raw) {
      const list = JSON.parse(raw);
      if (Array.isArray(list)) {
        for (const row of list) {
          if (!row || typeof row.drop !== "string" || !row.drop) continue;
          out.push({
            drop: row.drop,
            seconds: Number(row.seconds) || 0,
            duration: Number(row.duration) || 0,
          });
        }
      }
    }
  } catch {
    pending = out;
    return out;
  }
  while (out.length > CAP) out.shift();
  pending = out;
  return out;
}

function save() {
  const queue = load();
  try {
    if (!queue.length) window.localStorage.removeItem(KEY);
    else window.localStorage.setItem(KEY, JSON.stringify(queue));
  } catch {
    return;
  }
}

function remember(drop: string, seconds: number, duration: number) {
  const queue = load();
  const at = queue.findIndex((entry) => entry.drop === drop);
  if (at >= 0) {
    if (seconds < queue[at].seconds) return;
    queue[at] = { drop, seconds, duration };
    save();
    return;
  }
  queue.push({ drop, seconds, duration });
  while (queue.length > CAP) queue.shift();
  save();
}

function forget(drop: string, upTo: number) {
  const queue = load();
  const before = queue.length;
  pending = queue.filter((entry) => !(entry.drop === drop && entry.seconds <= upTo));
  if (pending.length !== before) save();
}

async function send(drop: string, seconds: number, duration: number) {
  const entry = watching.get(drop);
  if (!entry) return;
  if (seconds < FLOOR) return;
  if (seconds <= entry.sent) {
    forget(drop, entry.sent);
    return;
  }
  if (entry.sending) {
    entry.again = true;
    return;
  }
  entry.sending = true;
  try {
    await videosService.watched({ drop, seconds, duration });
    if (seconds > entry.sent) entry.sent = seconds;
    forget(drop, seconds);
  } catch {
    remember(drop, entry.best, entry.duration);
  } finally {
    entry.sending = false;
    if (entry.again) {
      entry.again = false;
      if (entry.best > entry.sent) {
        entry.asked = entry.best;
        void send(drop, entry.best, entry.duration);
      }
    }
  }
}

function entryFor(drop: string) {
  let entry = watching.get(drop);
  if (!entry) {
    entry = { best: 0, duration: 0, asked: 0, sent: 0, sending: false, again: false };
    watching.set(drop, entry);
  }
  return entry;
}

export function reportWatch(drop: string, seconds: number, duration: number) {
  if (!drop) return;
  const entry = entryFor(drop);
  if (seconds > entry.best) entry.best = seconds;
  if (duration > 0) entry.duration = duration;
  if (entry.best < FLOOR) return;
  if (entry.best - entry.asked >= EVERY) {
    entry.asked = entry.best;
    void send(drop, entry.best, entry.duration);
    return;
  }
  if (load().length) void flushPending();
}

export async function flushWatch(drop: string) {
  const entry = watching.get(drop);
  if (!entry || entry.best < FLOOR) return;
  if (entry.sending) {
    entry.again = true;
    return;
  }
  if (entry.best <= entry.sent) return;
  entry.asked = entry.best;
  await send(drop, entry.best, entry.duration);
}

export function leaveWatch(drop: string) {
  void flushWatch(drop);
}

export async function flushPending(force = false) {
  const queue = load();
  if (!queue.length) return;
  const now = Date.now();
  if (!force && lastTry && now - lastTry < RETRY) return;
  lastTry = now;
  for (const row of [...queue]) {
    if (!row.drop || row.seconds < FLOOR) {
      forget(row.drop, row.seconds);
      continue;
    }
    const entry = entryFor(row.drop);
    if (row.seconds > entry.best) entry.best = row.seconds;
    if (row.duration > entry.duration) entry.duration = row.duration;
    if (entry.sending) continue;
    await send(row.drop, entry.best, entry.duration);
  }
}

export function resetWatchSignals() {
  watching.clear();
  pending = null;
  lastTry = 0;
}