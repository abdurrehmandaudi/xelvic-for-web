/** Whether a local file may contain a video audio track. */
export function canContainVideoAudio(file: Pick<File, "type" | "name">): boolean {
  return file.type.startsWith("video/") || /\.(mp4|m4v|mov|webm|mkv|avi)$/i.test(file.name);
}
