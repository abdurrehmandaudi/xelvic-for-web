const VIDEO_EXTENSIONS = /\.(mp4|webm|mov|m4v|mkv)$/i;

export function validateImportSelection(files: readonly File[], maxFiles = 100): { accepted: File[]; rejected: File[] } {
  if (!Number.isSafeInteger(maxFiles) || maxFiles < 1) throw new RangeError("The import batch limit must be a positive integer.");
  const accepted: File[] = [];
  const rejected: File[] = [];
  const seen = new Set<string>();
  files.forEach(file => {
    const supported = file.type.startsWith("video/") || VIDEO_EXTENSIONS.test(file.name);
    // A picker/drop can report the same file more than once. Keep the asset
    // inventory canonical; intentional duplicates remain available through
    // the editor's explicit Duplicate action.
    // Browser picker and drag/drop paths can disagree on filename casing or
    // MIME sniffing for the same underlying file. Those fields should not
    // turn one asset into two library entries; size and mtime complete the
    // stable browser-visible identity.
    const identity = `${file.name.toLowerCase()}\u0000${file.size}\u0000${file.lastModified}`;
    if (supported && file.size > 0 && !seen.has(identity) && accepted.length < maxFiles) {
      seen.add(identity);
      accepted.push(file);
    }
    else rejected.push(file);
  });
  return { accepted, rejected };
}
