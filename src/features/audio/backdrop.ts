const SHOTS = 10;

export function artistBackdrop(seed: string): string {
  const key = seed.trim().toLowerCase() || "xelvic";
  let hash = 5381;
  for (let index = 0; index < key.length; index += 1) {
    hash = ((hash << 5) + hash + key.charCodeAt(index)) | 0;
  }
  const pick = ((hash % SHOTS) + SHOTS) % SHOTS;
  return `/audio/artist-headers/${String(pick + 1).padStart(2, "0")}.jpg`;
}