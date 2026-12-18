import type { QueryClient } from "@tanstack/react-query";
import type { Drop } from "@/types/api";

function patchAny(value: unknown, id: string, patch: Partial<Drop>): unknown {
  if (Array.isArray(value)) {
    let changed = false;
    const next = value.map((one) => {
      const out = patchAny(one, id, patch);
      if (out !== one) changed = true;
      return out;
    });
    return changed ? next : value;
  }
  if (!value || typeof value !== "object") return value;
  const record = value as Record<string, unknown>;
  if (String(record.id) === id && "liked" in record) {
    return { ...record, ...patch };
  }
  let changed = false;
  const next: Record<string, unknown> = {};
  for (const [key, inner] of Object.entries(record)) {
    const out = patchAny(inner, id, patch);
    next[key] = out;
    if (out !== inner) changed = true;
  }
  return changed ? next : value;
}

export function patchTrackLike(client: QueryClient, id: string, liked: boolean): void {
  const wanted = String(id);
  if (!wanted) return;
  for (const query of client.getQueryCache().getAll()) {
    const patched = patchAny(query.state.data, wanted, { liked });
    if (patched !== query.state.data) {
      client.setQueryData(query.queryKey, patched);
    }
  }
}

export function patchCachedDrop(
  client: QueryClient,
  id: string | number,
  patch: Partial<Drop>,
): void {
  const wanted = String(id);
  if (!wanted) return;
  for (const query of client.getQueryCache().getAll()) {
    const patched = patchAny(query.state.data, wanted, patch);
    if (patched !== query.state.data) {
      client.setQueryData(query.queryKey, patched);
    }
  }
}

export function patchDropLikes(
  client: QueryClient,
  id: string | number,
  likes: number,
  liked: boolean,
): void {
  patchCachedDrop(client, id, { likes, liked });
}