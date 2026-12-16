import { mediaBlob } from "@/utils/mediaCache";
import type { Track } from "@/types/api";

export interface DownloadRow {
  key: string;
  id: string;
  kind?: string;
  title: string;
  artist: string;
  seed?: number | string;
  seconds?: number;
  cover?: Track["cover"];
  blob: Blob;
  savedAt: number;
}

const DB_NAME = "xelvic-audio-downloads";
const STORE_NAME = "tracks";
const KEEP_MAX_BYTES = 96 * 1024 * 1024;

let dbPromise: Promise<IDBDatabase | null> | null = null;
let rows: DownloadRow[] = [];
let ready = false;
const urls = new Map<string, string>();
const listeners = new Set<() => void>();

function emit() {
  for (const listener of listeners) listener();
}

function openDb(): Promise<IDBDatabase | null> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve) => {
    if (typeof indexedDB === "undefined") {
      resolve(null);
      return;
    }
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: "key" });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => resolve(null);
  });
  return dbPromise;
}

function readAll(): Promise<DownloadRow[]> {
  return openDb().then(
    (db) =>
      new Promise<DownloadRow[]>((resolve) => {
        if (!db) {
          resolve([]);
          return;
        }
        const request = db
          .transaction(STORE_NAME, "readonly")
          .objectStore(STORE_NAME)
          .getAll();
        request.onsuccess = () => {
          resolve(
            (request.result as DownloadRow[]).sort(
              (one, two) => two.savedAt - one.savedAt,
            ),
          );
        };
        request.onerror = () => resolve([]);
      }),
  );
}

function write(row: DownloadRow): Promise<boolean> {
  return openDb().then(
    (db) =>
      new Promise<boolean>((resolve) => {
        if (!db) {
          resolve(false);
          return;
        }
        const request = db
          .transaction(STORE_NAME, "readwrite")
          .objectStore(STORE_NAME)
          .put(row);
        request.onsuccess = () => resolve(true);
        request.onerror = () => resolve(false);
      }),
  );
}

function drop(key: string): Promise<void> {
  return openDb().then(
    (db) =>
      new Promise<void>((resolve) => {
        if (!db) {
          resolve();
          return;
        }
        const request = db
          .transaction(STORE_NAME, "readwrite")
          .objectStore(STORE_NAME)
          .delete(key);
        request.onsuccess = () => resolve();
        request.onerror = () => resolve();
      }),
  );
}

export function downloadKey(track: Track) {
  const dropRow = track.source === "drop" || track.kind === "sound";
  return `${dropRow ? "drop" : "catalogue"}:${track.id}`;
}

export function trackOfDownload(row: DownloadRow): Track {
  return {
    id: row.id,
    kind: row.kind,
    title: row.title,
    artist: row.artist,
    seed: row.seed,
    seconds: row.seconds,
    cover: row.cover ?? null,
  };
}

export function offlineStream(track: Track | null) {
  if (!track) return undefined;
  return urls.get(downloadKey(track));
}

export function listDownloads() {
  return rows;
}

export function subscribeDownloads(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export async function initDownloads() {
  if (ready) return;
  const stored = await readAll();
  rows = stored;
  ready = true;
  for (const row of rows) {
    if (!urls.has(row.key)) {
      urls.set(row.key, URL.createObjectURL(row.blob));
    }
  }
  emit();
}

export async function downloadTrack(track: Track) {
  const address =
    track.stream ||
    track.stream_url ||
    `/audio/tracks/${track.id}/stream/`;
  const blob = await mediaBlob(address);
  if (blob.size > KEEP_MAX_BYTES) {
    throw new Error("That file is too big to keep on this browser.");
  }
  const key = downloadKey(track);
  const row: DownloadRow = {
    key,
    id: String(track.id),
    kind: track.kind,
    title: track.title,
    artist: track.artist,
    seed: track.seed,
    seconds: track.seconds,
    cover: track.cover ?? null,
    blob,
    savedAt: Date.now(),
  };
  const stored = await write(row);
  if (!stored) throw new Error("This browser would not keep the file.");
  rows = [row, ...rows.filter((one) => one.key !== key)];
  urls.set(key, URL.createObjectURL(blob));
  emit();
}

export async function removeDownload(key: string) {
  await drop(key);
  rows = rows.filter((row) => row.key !== key);
  urls.delete(key);
  emit();
}