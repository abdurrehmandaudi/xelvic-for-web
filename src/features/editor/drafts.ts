import type { Layer, Piece, Recipe, VisualOverlay } from "./doc";
import type { CompositionTrack, CompositionTransition } from "./composition";

export interface EditorLayout {
  trackFlags: Record<string, Partial<Pick<CompositionTrack, "hidden" | "muted" | "solo" | "locked">>>;
  trackOrder: string[];
  trackHeights: Record<string, number>;
  clipTrackOverrides: Record<string, string>;
  clipGroups: Record<string, string>;
  trackNames?: Record<string, string>;
  trackCollapsed?: Record<string, boolean>;
  extraTracks?: CompositionTrack[];
  markers?: number[];
  inPoint?: number;
  outPoint?: number;
  exportFps?: number;
  exportFormat?: "mp4" | "webm";
  exportWidth?: number;
  exportVideoBitrate?: number;
  exportAudioBitrate?: number;
  masterGain?: number;
  canvasRatio?: number;
  transitions?: CompositionTransition[];
}

/** Drafts stay in this browser. No object URL is persisted: URLs are ephemeral. */
export interface DraftSummary {
  id: string;
  name: string;
  createdAt: number;
  updatedAt: number;
}

interface StoredAsset {
  blob: Blob;
  name: string;
  type: string;
  lastModified: number;
}
type StoredPiece = Omit<Piece, "file" | "url"> & { asset: number };
type StoredLayer = Omit<Layer, "file" | "url"> & { asset: number };
type StoredOverlay = Omit<VisualOverlay, "file" | "url"> & { asset: number };
interface StoredDraft extends DraftSummary {
  ownerId: string;
  version: 1;
  assets: StoredAsset[];
  pieces: StoredPiece[];
  overlays?: StoredOverlay[];
  words: Recipe["words"];
  look: string;
  background?: string;
  music: StoredLayer[];
  voice: StoredLayer | null;
  cover: number | null;
  layout?: EditorLayout;
}
export interface EditorDraft {
  summary: DraftSummary;
  recipe: Recipe;
  cover: File | null;
  layout: EditorLayout | null;
  /** Must be called when the restored project is discarded or closed. */
  release: () => void;
}

const DATABASE = "xelvic-video-editor";
const STORE = "drafts";
const INDEX = "draft-index";
const pendingWrites = new Map<string, Promise<void>>();

/**
 * IndexedDB transactions are atomic within one tab, but autosaves from two
 * tabs can still interleave. Web Locks gives those tabs one owner-scoped
 * critical section; older browsers simply retain the in-tab queue below.
 */
async function withDraftLock<T>(ownerId: string, task: () => Promise<T>): Promise<T> {
  const lockManager = typeof navigator !== "undefined" ? navigator.locks : undefined;
  if (!lockManager) return task();
  return lockManager.request(`xelvic-draft:${ownerId}`, { mode: "exclusive" }, task);
}

function requireIdentity(ownerId: string, id?: string) {
  if (!ownerId.trim() || (id !== undefined && !id.trim())) throw new Error("A signed-in account and draft ID are required.");
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("Draft storage is not available in this browser."));
      return;
    }
    const request = indexedDB.open(DATABASE, 1);
    let blocked = false;
    request.onupgradeneeded = () => {
      request.result.createObjectStore(STORE, { keyPath: ["ownerId", "id"] });
      const index = request.result.createObjectStore(INDEX, { keyPath: ["ownerId", "id"] });
      index.createIndex("owner", "ownerId");
    };
    request.onsuccess = () => {
      if (blocked) request.result.close();
      else resolve(request.result);
    };
    request.onerror = () => reject(request.error ?? new Error("Could not open draft storage."));
    request.onblocked = () => { blocked = true; reject(new Error("Draft storage is blocked by another tab.")); };
  });
}

/** Pure conversion, exported so stored projects can be validated without opening a database. */
export function packDraft(ownerId: string, summary: DraftSummary, recipe: Recipe, cover: File | null, layout?: EditorLayout | null): StoredDraft {
  requireIdentity(ownerId, summary.id);
  if (!recipe.pieces.length) throw new Error("A draft needs at least one video clip.");
  const assets: StoredAsset[] = [];
  const seen = new Map<File, number>();
  const assetFor = (file: File) => {
    const prior = seen.get(file);
    if (prior !== undefined) return prior;
    const index = assets.length;
    seen.set(file, index);
    assets.push({ blob: file, name: file.name, type: file.type, lastModified: file.lastModified });
    return index;
  };
  const piece = ({ file, url: _url, ...rest }: Piece): StoredPiece => ({ ...rest, asset: assetFor(file) });
  const layer = ({ file, url: _url, ...rest }: Layer): StoredLayer => ({ ...rest, asset: assetFor(file) });
  return {
    ...summary, ownerId, version: 1, assets,
    pieces: recipe.pieces.map(piece), overlays: (recipe.overlays ?? []).map(({ file, url: _url, ...rest }) => ({ ...rest, asset: assetFor(file) })), words: recipe.words.map(word => ({ ...word })), look: recipe.look, ...(recipe.background ? { background: recipe.background } : {}),
    music: recipe.music.map(layer), voice: recipe.voice ? layer(recipe.voice) : null,
    cover: cover ? assetFor(cover) : null,
    ...(layout ? { layout: { trackFlags: Object.fromEntries(Object.entries(layout.trackFlags).map(([id, flags]) => [id, { ...flags }])), trackOrder: [...layout.trackOrder], trackHeights: { ...layout.trackHeights }, clipTrackOverrides: { ...layout.clipTrackOverrides }, clipGroups: { ...layout.clipGroups }, ...(layout.trackNames ? { trackNames: { ...layout.trackNames } } : {}), ...(layout.trackCollapsed ? { trackCollapsed: { ...layout.trackCollapsed } } : {}), ...(layout.extraTracks ? { extraTracks: layout.extraTracks.map(track => ({ ...track })) } : {}), ...(layout.markers ? { markers: [...layout.markers] } : {}), ...(layout.inPoint != null ? { inPoint: layout.inPoint } : {}), ...(layout.outPoint != null ? { outPoint: layout.outPoint } : {}), ...(layout.exportFps != null ? { exportFps: layout.exportFps } : {}), ...(layout.exportFormat ? { exportFormat: layout.exportFormat } : {}), ...(layout.exportWidth != null ? { exportWidth: layout.exportWidth } : {}), ...(layout.exportVideoBitrate != null ? { exportVideoBitrate: layout.exportVideoBitrate } : {}), ...(layout.exportAudioBitrate != null ? { exportAudioBitrate: layout.exportAudioBitrate } : {}), ...(layout.masterGain != null ? { masterGain: layout.masterGain } : {}), ...(layout.canvasRatio != null ? { canvasRatio: layout.canvasRatio } : {}), ...(layout.transitions ? { transitions: layout.transitions.map(transition => ({ ...transition })) } : {}) } } : {}),
  };
}

/** Recreate object URLs from stored local files. The caller owns release(). */
export function unpackDraft(row: StoredDraft): EditorDraft {
  if (row.version !== 1 || !Array.isArray(row.assets) || !Array.isArray(row.pieces) || !row.pieces.length) {
    throw new Error("This draft is damaged or uses an unsupported version.");
  }
  const files = row.assets.map(asset => {
    if (!(asset.blob instanceof Blob)) throw new Error("A media file is missing from this draft.");
    return new File([asset.blob], asset.name, { type: asset.type, lastModified: asset.lastModified });
  });
  const urls = new Map<number, string>();
  const getFile = (index: number) => {
    if (!Number.isInteger(index) || !files[index]) throw new Error("A media file is missing from this draft.");
    return files[index];
  };
  const urlFor = (index: number) => {
    const file = getFile(index);
    let url = urls.get(index);
    if (!url) { url = URL.createObjectURL(file); urls.set(index, url); }
    return url;
  };
  const release = () => { urls.forEach(url => URL.revokeObjectURL(url)); urls.clear(); };
  try {
    const piece = ({ asset, ...rest }: StoredPiece): Piece => ({ ...rest, file: getFile(asset), url: urlFor(asset) });
    const layer = ({ asset, ...rest }: StoredLayer): Layer => ({ ...rest, file: getFile(asset), url: urlFor(asset) });
    return {
      summary: { id: row.id, name: row.name, createdAt: row.createdAt, updatedAt: row.updatedAt },
      recipe: { pieces: row.pieces.map(piece), overlays: (row.overlays ?? []).map(({ asset, ...rest }) => ({ ...rest, file: getFile(asset), url: urlFor(asset) })), words: row.words.map(word => ({ ...word })), look: row.look, ...(row.background ? { background: row.background } : {}),
        music: row.music.map(layer), voice: row.voice ? layer(row.voice) : null },
      cover: row.cover === null ? null : getFile(row.cover),
      layout: row.layout ? { trackFlags: Object.fromEntries(Object.entries(row.layout.trackFlags).map(([id, flags]) => [id, { ...flags }])), trackOrder: [...row.layout.trackOrder], trackHeights: { ...(row.layout.trackHeights ?? {}) }, clipTrackOverrides: { ...(row.layout.clipTrackOverrides ?? {}) }, clipGroups: { ...(row.layout.clipGroups ?? {}) }, ...(row.layout.trackNames ? { trackNames: { ...row.layout.trackNames } } : {}), ...(row.layout.trackCollapsed ? { trackCollapsed: { ...row.layout.trackCollapsed } } : {}), ...(row.layout.extraTracks ? { extraTracks: row.layout.extraTracks.map(track => ({ ...track })) } : {}), ...(row.layout.markers ? { markers: [...row.layout.markers] } : {}), ...(row.layout.inPoint != null ? { inPoint: row.layout.inPoint } : {}), ...(row.layout.outPoint != null ? { outPoint: row.layout.outPoint } : {}), ...(row.layout.exportFps != null ? { exportFps: row.layout.exportFps } : {}), ...(row.layout.exportFormat ? { exportFormat: row.layout.exportFormat } : {}), ...(row.layout.exportWidth != null ? { exportWidth: row.layout.exportWidth } : {}), ...(row.layout.exportVideoBitrate != null ? { exportVideoBitrate: row.layout.exportVideoBitrate } : {}), ...(row.layout.exportAudioBitrate != null ? { exportAudioBitrate: row.layout.exportAudioBitrate } : {}), ...(row.layout.masterGain != null ? { masterGain: row.layout.masterGain } : {}), ...(row.layout.canvasRatio != null ? { canvasRatio: row.layout.canvasRatio } : {}), ...(row.layout.transitions ? { transitions: row.layout.transitions.map(transition => ({ ...transition })) } : {}) } : null,
      release,
    };
  } catch (error) { release(); throw error; }
}

/** Resolves only after the transaction commits, including quota failures. */
export function saveDraft(ownerId: string, summary: DraftSummary, recipe: Recipe, cover: File | null, layout?: EditorLayout | null): Promise<void> {
  const row = packDraft(ownerId, summary, recipe, cover, layout);
  const key = JSON.stringify([ownerId, summary.id]);
  // Autosaves may overlap while a large blob is committing. Preserve call
  // order so an older save can never overwrite a later edit in this tab.
  const previous = pendingWrites.get(key) ?? Promise.resolve();
  const saving = previous.catch(() => undefined).then(() => withDraftLock(ownerId, () => writeDraft(row)));
  pendingWrites.set(key, saving);
  void saving.then(
    () => { if (pendingWrites.get(key) === saving) pendingWrites.delete(key); },
    () => { if (pendingWrites.get(key) === saving) pendingWrites.delete(key); },
  );
  return saving;
}

async function writeDraft(row: StoredDraft): Promise<void> {
  const db = await openDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction([STORE, INDEX], "readwrite");
      tx.objectStore(STORE).put(row);
      const { ownerId, id, name, createdAt, updatedAt } = row;
      tx.objectStore(INDEX).put({ ownerId, id, name, createdAt, updatedAt });
      tx.oncomplete = () => resolve();
      tx.onabort = () => reject(tx.error ?? new Error("Draft could not be saved. Check browser storage space."));
      tx.onerror = () => { /* onabort carries the final transaction error */ };
    });
  } finally { db.close(); }
}

export async function listDrafts(ownerId: string): Promise<DraftSummary[]> {
  requireIdentity(ownerId);
  return withDraftLock(ownerId, async () => {
    const db = await openDb();
    try {
      return await new Promise((resolve, reject) => {
        const request = db.transaction(INDEX, "readonly").objectStore(INDEX).index("owner").getAll(ownerId);
        request.onsuccess = () => resolve((request.result as StoredDraft[]).map(({ id, name, createdAt, updatedAt }) => ({ id, name, createdAt, updatedAt })).sort((a, b) => b.updatedAt - a.updatedAt));
        request.onerror = () => reject(request.error ?? new Error("Could not list drafts."));
      });
    } finally { db.close(); }
  });
}

export async function loadDraft(ownerId: string, id: string): Promise<EditorDraft | null> {
  requireIdentity(ownerId, id);
  await pendingWrites.get(JSON.stringify([ownerId, id]))?.catch(() => undefined);
  return withDraftLock(ownerId, async () => {
    const db = await openDb();
    try {
      const row = await new Promise<StoredDraft | undefined>((resolve, reject) => {
        const request = db.transaction(STORE, "readonly").objectStore(STORE).get([ownerId, id]);
        request.onsuccess = () => resolve(request.result as StoredDraft | undefined);
        request.onerror = () => reject(request.error ?? new Error("Could not open the draft."));
      });
      return row ? unpackDraft(row) : null;
    } finally { db.close(); }
  });
}

export async function deleteDraft(ownerId: string, id: string): Promise<void> {
  requireIdentity(ownerId, id);
  await pendingWrites.get(JSON.stringify([ownerId, id]))?.catch(() => undefined);
  await withDraftLock(ownerId, async () => {
    const db = await openDb();
    try {
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction([STORE, INDEX], "readwrite");
        tx.objectStore(STORE).delete([ownerId, id]);
        tx.objectStore(INDEX).delete([ownerId, id]);
        tx.oncomplete = () => resolve();
        tx.onabort = () => reject(tx.error ?? new Error("Could not delete the draft."));
      });
    } finally { db.close(); }
  });
}
