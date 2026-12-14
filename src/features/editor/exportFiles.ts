const releases = new WeakMap<Blob, () => Promise<void>>();
export function retainExportFile(file: Blob, release: () => Promise<void>) { releases.set(file, release); }
export function transferExportFile(from: Blob, to: Blob) {
  const release = releases.get(from);
  if (release) { releases.set(to, release); releases.delete(from); }
}
/** Release only after successful publication or explicit discard; failed uploads may retry. */
export async function releaseExportFile(file: Blob) {
  const release = releases.get(file);
  if (release) { await release(); releases.delete(file); }
}
