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
  /** Lower music while the dedicated voiceover layer is active. */
  duckMusic?: boolean;
  canvasRatio?: number;
  /** Whether normalized timeline moves snap to nearby clip boundaries. */
  snapping?: boolean;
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
  lut?: Recipe["lut"];
  cover: number | null;
  layout?: EditorLayout;
}
export type DraftAssetReplacement = { asset: number; file: File };
export interface DraftAssetDescriptor { asset: number; name: string; type: string; available: boolean }
export interface EditorDraft {
  summary: DraftSummary;
  recipe: Recipe;
  cover: File | null;
  layout: EditorLayout | null;
  /** Must be called when the restored project is discarded or closed. */
  release: () => void;
}

/** Browsers may report application/octet-stream for a valid relinked file. */
function packedAssetKind(file: Pick<File, "type" | "name">): "video" | "audio" | "image" | null {
  const mime = file.type.toLowerCase();
  if (mime.startsWith("audio/")) return "audio";
  if (mime.startsWith("image/")) return "image";
  if (mime.startsWith("video/")) return "video";
  if (/\.(mp4|m4v|mov|webm|mkv|avi|3gp)$/i.test(file.name)) return "video";
  if (/\.(mp3|m4a|m4b|aac|wav|ogg|oga|opus|flac|amr)$/i.test(file.name)) return "audio";
  if (/\.(jpe?g|png|gif|webp|heic|heif|avif|bmp)$/i.test(file.name)) return "image";
  return null;
}

/** Return whether an incoming snapshot is allowed to replace persisted state. */
export function shouldPersistDraft(current: Pick<DraftSummary, "updatedAt"> | undefined, incoming: Pick<DraftSummary, "updatedAt">): boolean {
  // Never let a corrupt cross-tab snapshot (NaN/Infinity) replace a valid
  // persisted draft.  A missing current row is still accepted only when the
  // incoming timestamp is finite.
  if (!Number.isFinite(incoming.updatedAt)) return false;
  return !current || !Number.isFinite(current.updatedAt) || incoming.updatedAt >= current.updatedAt;
}

const DATABASE = "xelvic-video-editor";
const STORE = "drafts";
const INDEX = "draft-index";
const pendingWrites = new Map<string, Promise<void>>();
// A delete must close the same-tab save-after-delete race. Without a
// tombstone, an autosave queued after deleteDraft starts can reacquire the
// owner lock after the delete transaction and resurrect the draft.
const deletingDrafts = new Set<string>();

/** Clone editor metadata before a draft enters the async IndexedDB queue. */
function cloneFrames<T extends readonly unknown[] | undefined>(frames: T): T {
  if (!frames) return frames;
  return frames.map(frame => frame && typeof frame === "object" ? { ...(frame as Record<string, unknown>) } : frame) as unknown as T;
}

function cloneFrameMap<T extends Record<string, readonly unknown[]> | undefined>(map: T): T | undefined {
  if (!map) return map;
  return Object.fromEntries(Object.entries(map).map(([key, frames]) => [key, cloneFrames(frames)])) as T;
}

export async function waitForOwnerWrites(ownerId: string, writes: ReadonlyMap<string, Promise<void>> = pendingWrites): Promise<void> {
  // A save can enqueue another owner-scoped write while the first snapshot is
  // settling. Keep sampling the map until it is quiescent so list/recovery
  // cannot observe an index before that follow-up write commits.
  while (true) {
    const pending = [...writes.entries()].filter(([key]) => {
      try { return JSON.parse(key)[0] === ownerId; } catch { return false; }
    }).map(([, promise]) => promise.catch(() => undefined));
    if (!pending.length) return;
    await Promise.all(pending);
  }
}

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
  if (typeof ownerId !== "string" || !ownerId.trim() || (id !== undefined && (typeof id !== "string" || !id.trim()))) {
    throw new Error("A signed-in account and draft ID are required.");
  }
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
  if (!Number.isFinite(summary.createdAt) || !Number.isFinite(summary.updatedAt)) {
    throw new Error("A draft needs valid creation and update timestamps.");
  }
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
  const piece = ({ file, url: _url, ...rest }: Piece): StoredPiece => ({
    ...rest,
    ...(rest.freeze ? { freeze: { ...rest.freeze } } : {}),
    ...(rest.transform ? { transform: { ...rest.transform } } : {}),
    ...(rest.crop ? { crop: { ...rest.crop } } : {}),
    ...(rest.keyframes ? { keyframes: cloneFrameMap(rest.keyframes) } : {}),
    ...(rest.effectKeyframes ? { effectKeyframes: cloneFrames(rest.effectKeyframes) } : {}),
    ...(rest.effectStack ? { effectStack: rest.effectStack.map(effect => ({ ...effect })) } : {}),
    ...(rest.adjustments ? { adjustments: { ...rest.adjustments } } : {}),
    ...(rest.adjustmentKeyframes ? { adjustmentKeyframes: cloneFrameMap(rest.adjustmentKeyframes) } : {}),
    asset: assetFor(file),
  });
  const layer = ({ file, url: _url, ...rest }: Layer): StoredLayer => ({
    ...rest,
    ...(rest.keyframes ? { keyframes: cloneFrames(rest.keyframes) } : {}),
    ...(rest.panKeyframes ? { panKeyframes: cloneFrames(rest.panKeyframes) } : {}),
    asset: assetFor(file),
  });
  return {
    ...summary, ownerId, version: 1, assets,
    pieces: recipe.pieces.map(piece), overlays: (recipe.overlays ?? []).map(({ file, url: _url, ...rest }) => ({
      ...rest,
      ...(rest.crop ? { crop: { ...rest.crop } } : {}),
      ...(rest.keyframes ? { keyframes: cloneFrameMap(rest.keyframes) } : {}),
      ...(rest.effectKeyframes ? { effectKeyframes: cloneFrames(rest.effectKeyframes) } : {}),
      ...(rest.effectStack ? { effectStack: rest.effectStack.map(effect => ({ ...effect })) } : {}),
      ...(rest.adjustments ? { adjustments: { ...rest.adjustments } } : {}),
      ...(rest.adjustmentKeyframes ? { adjustmentKeyframes: cloneFrameMap(rest.adjustmentKeyframes) } : {}),
      asset: assetFor(file),
    })), words: recipe.words.map(word => ({ ...word })), look: recipe.look, ...(recipe.background ? { background: recipe.background } : {}),
    music: recipe.music.map(layer), voice: recipe.voice ? layer(recipe.voice) : null, ...(recipe.lut ? { lut: { ...recipe.lut, values: [...recipe.lut.values] } } : {}),
    cover: cover ? assetFor(cover) : null,
    ...(layout ? { layout: { trackFlags: Object.fromEntries(Object.entries(layout.trackFlags).map(([id, flags]) => [id, { ...flags }])), trackOrder: [...layout.trackOrder], trackHeights: { ...layout.trackHeights }, clipTrackOverrides: { ...layout.clipTrackOverrides }, clipGroups: { ...layout.clipGroups }, ...(layout.trackNames ? { trackNames: { ...layout.trackNames } } : {}), ...(layout.trackCollapsed ? { trackCollapsed: { ...layout.trackCollapsed } } : {}), ...(layout.extraTracks ? { extraTracks: layout.extraTracks.map(track => ({ ...track })) } : {}), ...(layout.markers ? { markers: [...layout.markers] } : {}), ...(layout.inPoint != null ? { inPoint: layout.inPoint } : {}), ...(layout.outPoint != null ? { outPoint: layout.outPoint } : {}), ...(layout.exportFps != null ? { exportFps: layout.exportFps } : {}), ...(layout.exportFormat ? { exportFormat: layout.exportFormat } : {}), ...(layout.exportWidth != null ? { exportWidth: layout.exportWidth } : {}), ...(layout.exportVideoBitrate != null ? { exportVideoBitrate: layout.exportVideoBitrate } : {}), ...(layout.exportAudioBitrate != null ? { exportAudioBitrate: layout.exportAudioBitrate } : {}), ...(layout.masterGain != null ? { masterGain: layout.masterGain } : {}), ...(layout.duckMusic != null ? { duckMusic: layout.duckMusic } : {}), ...(layout.canvasRatio != null ? { canvasRatio: layout.canvasRatio } : {}), ...(layout.snapping != null ? { snapping: layout.snapping } : {}), ...(layout.transitions ? { transitions: layout.transitions.map(transition => ({ ...transition })) } : {}) } } : {}),
  };
}

/** Recreate object URLs from stored local files. The caller owns release(). */
export function unpackDraft(row: StoredDraft, expectedOwnerId?: string): EditorDraft {
  // IndexedDB rows are untrusted persisted data. Validate every collection
  // that is iterated below before creating object URLs; otherwise a damaged
  // legacy row can leak a raw `.map()`/spread TypeError into recovery UI.
  const layout = row?.layout as (EditorLayout & { trackFlags?: unknown; trackOrder?: unknown; transitions?: unknown }) | null | undefined;
  const validLayout = layout == null || (
    typeof layout === "object" && layout !== null &&
    !!layout.trackFlags && typeof layout.trackFlags === "object" &&
    Array.isArray(layout.trackOrder) &&
    (layout.transitions === undefined || Array.isArray(layout.transitions))
  );
  if (!row || typeof row !== "object" || row.version !== 1 || !Array.isArray(row.assets) || !Array.isArray(row.pieces) || !row.pieces.length || !Array.isArray(row.words) || !Array.isArray(row.music) || (row.overlays !== undefined && !Array.isArray(row.overlays)) || !validLayout) {
    throw new Error("This draft is damaged or uses an unsupported version.");
  }
  if (!Number.isFinite(row.createdAt) || !Number.isFinite(row.updatedAt)) {
    throw new Error("This draft has invalid creation or update timestamps.");
  }
  if (expectedOwnerId !== undefined && row.ownerId !== expectedOwnerId) {
    throw new Error("This draft does not belong to the signed-in account.");
  }
  const files = row.assets.map(asset => {
    if (!asset || typeof asset !== "object" || !(asset.blob instanceof Blob)) throw new Error("A media file is missing from this draft.");
    // IndexedDB rows are untrusted. Validate File metadata before constructing
    // a replacement File so corrupt names/types/timestamps fail through the
    // actionable recovery path instead of leaking a native constructor error.
    if (typeof asset.name !== "string" || typeof asset.type !== "string" || !Number.isFinite(asset.lastModified)) {
      throw new Error("Draft media metadata is invalid.");
    }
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
        music: row.music.map(layer), voice: row.voice ? layer(row.voice) : null, ...(row.lut ? { lut: { ...row.lut, values: [...row.lut.values] } } : {}) },
      // Drafts created before cover metadata was introduced may omit the
      // property entirely. Treat both null and undefined as no cover so a
      // recoverable legacy draft is not rejected during restore.
      cover: row.cover == null ? null : getFile(row.cover),
      layout: row.layout ? { trackFlags: Object.fromEntries(Object.entries(row.layout.trackFlags).map(([id, flags]) => [id, { ...flags }])), trackOrder: [...row.layout.trackOrder], trackHeights: { ...(row.layout.trackHeights ?? {}) }, clipTrackOverrides: { ...(row.layout.clipTrackOverrides ?? {}) }, clipGroups: { ...(row.layout.clipGroups ?? {}) }, ...(row.layout.trackNames ? { trackNames: { ...row.layout.trackNames } } : {}), ...(row.layout.trackCollapsed ? { trackCollapsed: { ...row.layout.trackCollapsed } } : {}), ...(row.layout.extraTracks ? { extraTracks: row.layout.extraTracks.map(track => ({ ...track })) } : {}), ...(row.layout.markers ? { markers: [...row.layout.markers] } : {}), ...(row.layout.inPoint != null ? { inPoint: row.layout.inPoint } : {}), ...(row.layout.outPoint != null ? { outPoint: row.layout.outPoint } : {}), ...(row.layout.exportFps != null ? { exportFps: row.layout.exportFps } : {}), ...(row.layout.exportFormat ? { exportFormat: row.layout.exportFormat } : {}), ...(row.layout.exportWidth != null ? { exportWidth: row.layout.exportWidth } : {}), ...(row.layout.exportVideoBitrate != null ? { exportVideoBitrate: row.layout.exportVideoBitrate } : {}), ...(row.layout.exportAudioBitrate != null ? { exportAudioBitrate: row.layout.exportAudioBitrate } : {}), ...(row.layout.masterGain != null ? { masterGain: row.layout.masterGain } : {}), ...(row.layout.duckMusic != null ? { duckMusic: row.layout.duckMusic } : {}), ...(row.layout.canvasRatio != null ? { canvasRatio: row.layout.canvasRatio } : {}), ...(row.layout.snapping != null ? { snapping: row.layout.snapping } : {}), ...(row.layout.transitions ? { transitions: row.layout.transitions.map(transition => ({ ...transition })) } : {}) } : null,
      release,
    };
  } catch (error) { release(); throw error; }
}

/**
 * Repair one or more missing packed assets before unpacking a draft. The
 * replacement is checked against every lane that references it, so a video
 * cannot accidentally be relinked to an audio-only file. This keeps all edit
 * metadata untouched and leaves URL ownership to the subsequent unpack.
 */
export function relinkPackedDraft(row: StoredDraft, replacements: readonly DraftAssetReplacement[]): StoredDraft {
  // Relink is invoked by the recovery UI before normal unpack validation.
  // Validate every collection it iterates here as well, so corrupt persisted
  // rows report an actionable damaged-draft error instead of a raw `.forEach()`
  // TypeError from a malformed overlays value.
  if (!row || typeof row !== "object" || row.version !== 1 || !Array.isArray(row.assets) || !Array.isArray(row.pieces) || !Array.isArray(row.music) || (row.overlays !== undefined && !Array.isArray(row.overlays)) || (row.voice !== null && row.voice !== undefined && (typeof row.voice !== "object" || Array.isArray(row.voice)))) throw new Error("This draft is damaged or uses an unsupported version.");
  const expected = new Map<number, Set<"video" | "audio" | "image">>();
  const add = (asset: number, kind: "video" | "audio" | "image") => { const kinds = expected.get(asset) ?? new Set(); kinds.add(kind); expected.set(asset, kinds); };
  row.pieces.forEach(piece => add(piece.asset, "video"));
  (row.overlays ?? []).forEach(overlay => add(overlay.asset, overlay.kind === "image" ? "image" : "video"));
  row.music.forEach(layer => add(layer.asset, "audio"));
  if (row.voice) add(row.voice.asset, "audio");
  if (row.cover != null) add(row.cover, "image");
  const assets = row.assets.map(asset => ({ ...asset }));
  const seen = new Set<number>();
  for (const replacement of replacements) {
    if (!Number.isInteger(replacement.asset) || replacement.asset < 0 || !expected.has(replacement.asset)) throw new Error("Draft asset does not exist.");
    if (seen.has(replacement.asset)) throw new Error("A draft asset can only be relinked once per repair.");
    if (!(replacement.file instanceof Blob) || !replacement.file.size) throw new Error("Choose a non-empty replacement file.");
    const kind = packedAssetKind(replacement.file);
    const allowed = expected.get(replacement.asset) ?? new Set();
    if (!kind || !allowed.has(kind)) throw new Error(`Incompatible replacement for draft asset ${replacement.asset}.`);
    // A partially persisted draft can reference an asset index beyond the
    // packed table. Fill only the missing slots so the repaired index remains
    // stable and existing edit metadata does not need to be rewritten.
    while (assets.length <= replacement.asset) {
      const index = assets.length;
      assets.push({ blob: new Blob(), name: `Missing asset ${index}`, type: "", lastModified: 0 });
    }
    if (!assets[replacement.asset]) assets[replacement.asset] = { blob: new Blob(), name: `Missing asset ${replacement.asset}`, type: "", lastModified: 0 };
    assets[replacement.asset] = { blob: replacement.file, name: replacement.file.name, type: replacement.file.type, lastModified: replacement.file.lastModified };
    seen.add(replacement.asset);
  }
  return { ...row, assets };
}

/** Enumerate packed assets for a recovery UI without attempting to create URLs. */
export function inspectPackedDraftAssets(row: StoredDraft): DraftAssetDescriptor[] {
  if (!row || typeof row !== "object" || row.version !== 1 || !Array.isArray(row.assets)) throw new Error("This draft is damaged or uses an unsupported version.");
  const descriptors = row.assets.map((asset, index) => {
    const valid = !!asset && typeof asset === "object";
    return {
      asset: index,
      name: valid && typeof asset.name === "string" && asset.name ? asset.name : `Missing asset ${index}`,
      type: valid && typeof asset.type === "string" ? asset.type : "",
      available: valid && asset.blob instanceof Blob && asset.blob.size > 0,
    };
  });
  // Keep malformed references visible to recovery UI. Without a descriptor,
  // a missing table entry (for example after partial storage corruption)
  // cannot be relinked because the user has no asset index to repair.
  const referenced = new Set<number>();
  row.pieces?.forEach(piece => referenced.add(piece.asset));
  row.overlays?.forEach(overlay => referenced.add(overlay.asset));
  row.music?.forEach(layer => referenced.add(layer.asset));
  if (row.voice) referenced.add(row.voice.asset);
  if (row.cover != null) referenced.add(row.cover);
  referenced.forEach(asset => {
    if (Number.isInteger(asset) && asset >= descriptors.length) descriptors.push({ asset, name: `Missing asset ${asset}`, type: "", available: false });
  });
  return descriptors.sort((a, b) => a.asset - b.asset);
}

/** Resolves only after the transaction commits, including quota failures. */
export function saveDraft(ownerId: string, summary: DraftSummary, recipe: Recipe, cover: File | null, layout?: EditorLayout | null): Promise<void> {
  const row = packDraft(ownerId, summary, recipe, cover, layout);
  const key = JSON.stringify([ownerId, summary.id]);
  if (deletingDrafts.has(key)) return Promise.reject(new Error("Draft deletion is already in progress."));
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
      const existing = tx.objectStore(STORE).get([row.ownerId, row.id]);
      existing.onsuccess = () => {
        if (!shouldPersistDraft(existing.result as DraftSummary | undefined, row)) return;
        tx.objectStore(STORE).put(row);
        const { ownerId, id, name, createdAt, updatedAt } = row;
        tx.objectStore(INDEX).put({ ownerId, id, name, createdAt, updatedAt });
      };
      tx.oncomplete = () => resolve();
      tx.onabort = () => reject(tx.error ?? new Error("Draft could not be saved. Check browser storage space."));
      tx.onerror = () => reject(tx.error ?? new Error("Draft could not be saved. Check browser storage space."));
    });
  } finally { db.close(); }
}

export async function listDrafts(ownerId: string): Promise<DraftSummary[]> {
  requireIdentity(ownerId);
  // A same-tab autosave may still be committing a large blob. Wait for it so
  // the picker never presents a stale index immediately after Save draft.
  await waitForOwnerWrites(ownerId);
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
      return row ? unpackDraft(row, ownerId) : null;
    } finally { db.close(); }
  });
}

/** Inspect a draft's packed assets without creating object URLs, for recovery UI. */
export async function inspectDraftAssets(ownerId: string, id: string): Promise<DraftAssetDescriptor[]> {
  requireIdentity(ownerId, id);
  await pendingWrites.get(JSON.stringify([ownerId, id]))?.catch(() => undefined);
  return withDraftLock(ownerId, async () => {
    const db = await openDb();
    try {
      const row = await new Promise<StoredDraft | undefined>((resolve, reject) => {
        const request = db.transaction(STORE, "readonly").objectStore(STORE).get([ownerId, id]);
        request.onsuccess = () => resolve(request.result as StoredDraft | undefined);
        request.onerror = () => reject(request.error ?? new Error("Could not inspect the draft."));
      });
      if (!row) return [];
      return inspectPackedDraftAssets(row);
    } finally { db.close(); }
  });
}

/** Load a draft after applying validated replacements to unavailable assets. */
export async function loadDraftWithRelink(ownerId: string, id: string, replacements: readonly DraftAssetReplacement[]): Promise<EditorDraft | null> {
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
      return row ? unpackDraft(relinkPackedDraft(row, replacements), ownerId) : null;
    } finally { db.close(); }
  });
}

export async function deleteDraft(ownerId: string, id: string): Promise<void> {
  requireIdentity(ownerId, id);
  const draftKey = JSON.stringify([ownerId, id]);
  deletingDrafts.add(draftKey);
  try {
    await pendingWrites.get(draftKey)?.catch(() => undefined);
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
  } finally {
    deletingDrafts.delete(draftKey);
  }
}
