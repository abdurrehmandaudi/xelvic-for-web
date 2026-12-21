const PREFIX = 'xelvic-export-';
const FILE = /^xelvic-export-[0-9a-f-]{36}\.tmp$/i;
const REMOVE_ATTEMPTS = 3;

/** OPFS can transiently reject removal while a previous writable is unwinding. */
export async function removeExportEntry(directory: FileSystemDirectoryHandle, name: string): Promise<void> {
  let lastError: unknown;
  for (let attempt = 0; attempt < REMOVE_ATTEMPTS; attempt += 1) {
    try {
      await directory.removeEntry(name);
      return;
    } catch (error) {
      // A concurrent orphan sweep or an earlier failed cleanup may already
      // have removed the file. Treat that terminal state as success so
      // disposal remains idempotent and does not surface a false failure.
      if (error && typeof error === "object" && "name" in error && (error as { name?: unknown }).name === "NotFoundError") return;
      lastError = error;
      if (attempt + 1 < REMOVE_ATTEMPTS) await Promise.resolve();
    }
  }
  throw lastError instanceof Error ? lastError : new Error(`Could not remove temporary export ${name}.`);
}

/** A live tab keeps its file locked through export, preview and upload retry. */
export async function acquireExportLease(name: string): Promise<() => void> {
  if (!FILE.test(name)) throw new Error('Temporary export name is invalid.');
  if (typeof navigator === 'undefined' || !navigator.locks) throw new Error('This browser cannot safely manage temporary export files.');
  let release!: () => void;
  let acquired!: () => void;
  const ready = new Promise<void>(resolve => { acquired = resolve; });
  const held = new Promise<void>(resolve => { release = resolve; });
  const request = navigator.locks.request(PREFIX + name, async () => { acquired(); await held; });
  await Promise.race([ready, request]);
  return release;
}

/** Reclaim only app-owned files whose owning tab no longer holds its lock. */
export async function cleanupOrphanExports(directory: FileSystemDirectoryHandle): Promise<void> {
  if (typeof navigator === 'undefined' || !navigator.locks) return;
  const iterable = directory as FileSystemDirectoryHandle & { entries(): AsyncIterableIterator<[string, FileSystemHandle]> };
  for await (const [name, handle] of iterable.entries()) {
    if (handle.kind !== 'file' || !FILE.test(name)) continue;
    await navigator.locks.request(PREFIX + name, { ifAvailable: true }, async lock => {
      if (lock) await removeExportEntry(directory, name).catch(() => undefined);
    });
  }
}
