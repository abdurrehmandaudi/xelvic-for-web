import { useMemo } from "react";
import { useMediaUrl } from "@/hooks/useMediaUrl";
import type { MediaState } from "@/hooks/useMediaUrl";
import { directClipUrl } from "./model";

export function useClipSource(
  url: string | null | undefined,
  enabled = true,
): MediaState {
  const direct = useMemo(() => directClipUrl(url), [url]);
  const stored = useMediaUrl(direct ? null : url, enabled);
  if (direct) return { src: direct, loading: false, failed: false };
  return stored;
}