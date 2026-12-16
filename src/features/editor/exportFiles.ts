type ExportLease = { release: () => Promise<void>; inFlight?: Promise<void> };
const releases = new WeakMap<Blob, ExportLease>();
export function retainExportFile(file: Blob, release: () => Promise<void>) { releases.set(file, { release }); }
export function transferExportFile(from: Blob, to: Blob) {
  const release = releases.get(from);
  if (release) { releases.set(to, release); releases.delete(from); }
}
/** Release only after successful publication or explicit discard; failed uploads may retry. */
export async function releaseExportFile(file: Blob) {
  const lease = releases.get(file);
  if (!lease) return;
  // Upload completion, discard and retry can race. Share one cleanup promise so
  // an OPFS lease is never released twice concurrently.
  if (!lease.inFlight) {
    // Normalize synchronous disposer failures into the same retryable promise
    // path as async OPFS errors.
    lease.inFlight = Promise.resolve().then(() => lease.release()).then(() => undefined);
  }
  try {
    await lease.inFlight;
    releases.delete(file);
  } catch (error) {
    lease.inFlight = undefined;
    throw error;
  }
}
