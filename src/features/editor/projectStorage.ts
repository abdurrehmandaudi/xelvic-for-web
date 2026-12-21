import { validateProject, type StudioProject } from "./projectState";
import type { CompositionProject } from "./composition";

type StoredAsset = { id: string; kind: "video" | "audio" | "image"; blob: Blob; name: string; type: string; lastModified: number };
export interface StoredStudioProject {
  version: 1;
  ownerId: string;
  id: string;
  name: string;
  createdAt: number;
  modifiedAt: number;
  composition: CompositionProject;
  assets: StoredAsset[];
}
export type ProjectSummary = Pick<StoredStudioProject, "id" | "name" | "createdAt" | "modifiedAt">;

/**
 * IndexedDB index rows are persisted outside the normalized project payload
 * and therefore must be treated as untrusted too.  Keep malformed summaries
 * from reaching the project picker with NaN sort keys or empty navigation
 * identifiers.
 */
export function normalizeProjectSummaries(rows: unknown): ProjectSummary[] {
  if (!Array.isArray(rows)) throw new Error("Project index is damaged.");
  return rows.map((row) => {
    if (!row || typeof row !== "object") throw new Error("Project index is damaged.");
    const value = row as Partial<ProjectSummary>;
    if (typeof value.id !== "string" || !value.id.trim() || typeof value.name !== "string" || !value.name.trim() ||
        typeof value.createdAt !== "number" || !Number.isFinite(value.createdAt) ||
        typeof value.modifiedAt !== "number" || !Number.isFinite(value.modifiedAt)) {
      throw new Error("Project index metadata is invalid.");
    }
    return { id: value.id, name: value.name, createdAt: value.createdAt, modifiedAt: value.modifiedAt };
  }).sort((a, b) => b.modifiedAt - a.modifiedAt);
}

/** Prevent a stale tab from overwriting a newer normalized-project snapshot. */
export function shouldPersistProject(current: Pick<StoredStudioProject, "modifiedAt"> | undefined, incoming: Pick<StoredStudioProject, "modifiedAt">): boolean {
  return !current || !Number.isFinite(current.modifiedAt) || incoming.modifiedAt >= current.modifiedAt;
}

/** No blob URLs are persisted. Structured cloning retains source media without base64. */
export function packProject(ownerId: string, project: StudioProject): StoredStudioProject {
  if (!ownerId.trim()) throw new Error("A signed-in account is required.");
  if (!Number.isFinite(project.createdAt) || !Number.isFinite(project.modifiedAt)) throw new Error("Project timestamps are invalid.");
  validateProject(project);
  return { version: 1, ownerId, id: project.id, name: project.name, createdAt: project.createdAt, modifiedAt: project.modifiedAt,
    composition: structuredClone(project.composition),
    assets: project.assets.map(({ id, kind, file }) => ({ id, kind, blob: file, name: file.name, type: file.type, lastModified: file.lastModified })) };
}

export function unpackProject(row: StoredStudioProject, expectedOwnerId?: string): StudioProject {
  // IndexedDB contents are untrusted: a deleted/partially written row may be
  // null or have collection fields of the wrong runtime shape. Keep recovery
  // on the actionable damaged-project path instead of leaking a TypeError.
  if (!row || typeof row !== "object" || row.version !== 1 || !Array.isArray(row.assets) || !row.composition || typeof row.composition !== "object") throw new Error("Unsupported or damaged project.");
  if (!Number.isFinite(row.createdAt) || !Number.isFinite(row.modifiedAt)) throw new Error("Project timestamps are invalid.");
  if (expectedOwnerId !== undefined && row.ownerId !== expectedOwnerId) throw new Error("This project does not belong to the signed-in account.");
  const assets = row.assets.map(asset => {
    if (!asset || typeof asset !== "object" || !(asset.blob instanceof Blob)) throw new Error(`Missing media: ${asset && typeof asset === "object" && typeof asset.id === "string" ? asset.id : "unknown"}`);
    // IndexedDB rows are runtime-untrusted. Validate metadata before creating
    // a File so an unreferenced corrupt asset cannot survive recovery and
    // poison a later relink/export operation.
    if (typeof asset.id !== "string" || !asset.id.trim()) throw new Error("Project asset IDs are invalid.");
    if (asset.kind !== "video" && asset.kind !== "audio" && asset.kind !== "image") throw new Error(`Incompatible media: ${asset.id}`);
    if (typeof asset.name !== "string" || typeof asset.type !== "string" || !Number.isFinite(asset.lastModified)) throw new Error(`Media metadata is invalid: ${asset.id}`);
    return { id: asset.id, kind: asset.kind, file: new File([asset.blob], asset.name, { type: asset.type, lastModified: asset.lastModified }) };
  });
  const project: StudioProject = { id: row.id, name: row.name, createdAt: row.createdAt, modifiedAt: row.modifiedAt,
    composition: structuredClone(row.composition), assets };
  validateProject(project);
  return project;
}

const DB = "xelvic-studio-projects";
const DATA = "projects";
const INDEX = "project-index";
const writes = new Map<string, Promise<void>>();
const deletions = new Set<string>();

async function waitForOwnerWrites(ownerId: string): Promise<void> {
  const pending = [...writes.entries()].filter(([key]) => {
    try { return JSON.parse(key)[0] === ownerId; } catch { return false; }
  }).map(([, promise]) => promise.catch(() => undefined));
  await Promise.all(pending);
}

/** Serialize normalized-project persistence across tabs when Web Locks exist. */
async function withProjectLock<T>(ownerId: string, task: () => Promise<T>): Promise<T> {
  const lockManager = typeof navigator !== "undefined" ? navigator.locks : undefined;
  if (!lockManager) return task();
  return lockManager.request(`xelvic-project:${ownerId}`, { mode: "exclusive" }, task);
}
function key(ownerId: string, id: string) {
  if (!ownerId.trim() || !id.trim()) throw new Error("An account and project ID are required.");
  return JSON.stringify([ownerId, id]);
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") { reject(new Error("Project storage is unavailable.")); return; }
    const request = indexedDB.open(DB, 1);
    let blocked = false;
    request.onupgradeneeded = () => {
      request.result.createObjectStore(DATA, { keyPath: ["ownerId", "id"] });
      request.result.createObjectStore(INDEX, { keyPath: ["ownerId", "id"] }).createIndex("owner", "ownerId");
    };
    request.onsuccess = () => { if (blocked) request.result.close(); else resolve(request.result); };
    request.onerror = () => reject(request.error ?? new Error("Could not open project storage."));
    request.onblocked = () => { blocked = true; reject(new Error("Project storage is blocked by another tab.")); };
  });
}

async function write(row: StoredStudioProject): Promise<void> {
  const db = await openDatabase();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction([DATA, INDEX], "readwrite");
      const existing = tx.objectStore(DATA).get([row.ownerId, row.id]);
      existing.onsuccess = () => {
        if (!shouldPersistProject(existing.result as StoredStudioProject | undefined, row)) return;
        tx.objectStore(DATA).put(row);
        const { ownerId, id, name, createdAt, modifiedAt } = row;
        tx.objectStore(INDEX).put({ ownerId, id, name, createdAt, modifiedAt });
      };
      existing.onerror = () => reject(existing.error ?? new Error("Could not read the existing project."));
      tx.oncomplete = () => resolve();
      tx.onabort = () => reject(tx.error ?? new Error("Could not save project; check browser storage space."));
      tx.onerror = () => reject(tx.error ?? new Error("Could not save project; check browser storage space."));
    });
  } finally { db.close(); }
}

/** Same-tab writes are serialized; callers should surface quota errors and disable autosave before deletion. */
export function saveStudioProject(ownerId: string, project: StudioProject): Promise<void> {
  const row = packProject(ownerId, project);
  const id = key(ownerId, project.id);
  if (deletions.has(id)) return Promise.reject(new Error("Project deletion is already in progress."));
  const promise = (writes.get(id) ?? Promise.resolve()).catch(() => undefined).then(() => withProjectLock(ownerId, () => write(row)));
  writes.set(id, promise);
  void promise.then(() => { if (writes.get(id) === promise) writes.delete(id); }, () => { if (writes.get(id) === promise) writes.delete(id); });
  return promise;
}

export async function loadStudioProject(ownerId: string, projectId: string): Promise<StudioProject | null> {
  const id = key(ownerId, projectId);
  await writes.get(id)?.catch(() => undefined);
  return withProjectLock(ownerId, async () => {
    const db = await openDatabase();
    try {
      const row = await new Promise<StoredStudioProject | undefined>((resolve, reject) => {
        const request = db.transaction(DATA, "readonly").objectStore(DATA).get([ownerId, projectId]);
        request.onsuccess = () => resolve(request.result as StoredStudioProject | undefined);
        request.onerror = () => reject(request.error ?? new Error("Could not open project."));
      });
      return row ? unpackProject(row, ownerId) : null;
    } finally { db.close(); }
  });
}

export async function listStudioProjects(ownerId: string): Promise<ProjectSummary[]> {
  if (!ownerId.trim()) throw new Error("A signed-in account is required.");
  // Keep the normalized-project picker consistent with a save that is still
  // committing media blobs in this tab.
  await waitForOwnerWrites(ownerId);
  return withProjectLock(ownerId, async () => {
    const db = await openDatabase();
    try {
      return await new Promise((resolve, reject) => {
        const request = db.transaction(INDEX, "readonly").objectStore(INDEX).index("owner").getAll(ownerId);
        request.onsuccess = () => {
          try { resolve(normalizeProjectSummaries(request.result)); }
          catch (error) { reject(error instanceof Error ? error : new Error("Project index is damaged.")); }
        };
        request.onerror = () => reject(request.error ?? new Error("Could not list projects."));
      });
    } finally { db.close(); }
  });
}

export async function deleteStudioProject(ownerId: string, projectId: string): Promise<void> {
  const id = key(ownerId, projectId);
  deletions.add(id);
  // Treat deletion as part of the same per-project queue as saves.  Merely
  // awaiting the currently visible write leaves a race where a save started
  // just after this function begins can acquire the owner lock after the
  // delete and resurrect the project; list/load can also observe the stale
  // index while the delete is still committing.
  const previous = writes.get(id) ?? Promise.resolve();
  const deleting = previous.catch(() => undefined).then(() => withProjectLock(ownerId, async () => {
    const db = await openDatabase();
    try {
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction([DATA, INDEX], "readwrite");
        tx.objectStore(DATA).delete([ownerId, projectId]);
        tx.objectStore(INDEX).delete([ownerId, projectId]);
        tx.oncomplete = () => resolve();
        tx.onabort = () => reject(tx.error ?? new Error("Could not delete project."));
      });
    } finally { db.close(); }
  }));
  writes.set(id, deleting);
  try {
    await deleting;
  } finally {
    if (writes.get(id) === deleting) writes.delete(id);
    deletions.delete(id);
  }
}
