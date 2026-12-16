const VIDEO_EXTENSIONS = /\.(mp4|webm|mov|m4v|mkv)$/i;

export function validateImportSelection(files: readonly File[], maxFiles = 100): { accepted: File[]; rejected: File[] } {
  if (!Number.isSafeInteger(maxFiles) || maxFiles < 1) throw new RangeError("The import batch limit must be a positive integer.");
  const accepted: File[] = [];
  const rejected: File[] = [];
  files.forEach(file => {
    const supported = file.type.startsWith("video/") || VIDEO_EXTENSIONS.test(file.name);
    if (supported && file.size > 0 && accepted.length < maxFiles) accepted.push(file);
    else rejected.push(file);
  });
  return { accepted, rejected };
}
