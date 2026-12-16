import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { MiniVideoContext } from "@/context/miniVideo";
import type { MiniVideoValue } from "@/context/miniVideo";
import { refreshDelay } from "@/features/videos/model";
import { dropsService } from "@/services/drops.service";
import type { Drop } from "@/types/api";

export function MiniVideoProvider({ children }: { children: ReactNode }) {
  const [drop, setDrop] = useState<Drop | null>(null);
  const [more, setMore] = useState<Drop[]>([]);
  const [playing, setPlaying] = useState(false);
  const [live, setLive] = useState(false);
  const [seq, setSeq] = useState(0);
  const position = useRef(0);

  const start = useCallback<MiniVideoValue["start"]>((next, options) => {
    position.current = Math.max(0, options?.at ?? 0);
    setDrop(next);
    setMore(options?.more ?? []);
    setPlaying(options?.playing ?? true);
    setLive(false);
    setSeq((value) => value + 1);
  }, []);

  const stop = useCallback(() => {
    position.current = 0;
    setDrop(null);
    setMore([]);
    setPlaying(false);
    setLive(false);
  }, []);

  const take = useCallback(() => {
    if (!drop) return null;
    const taken = { drop, more, at: position.current };
    position.current = 0;
    setDrop(null);
    setMore([]);
    setPlaying(false);
    setLive(false);
    return taken;
  }, [drop, more]);

  const report = useCallback<MiniVideoValue["report"]>((state) => {
    if (typeof state.position === "number" && state.position >= 0) {
      position.current = state.position;
    }
    if (typeof state.playing === "boolean") {
      setPlaying((current) => (current === state.playing ? current : state.playing!));
    }
    if (typeof state.live === "boolean") {
      setLive((current) => (current === state.live ? current : state.live!));
    }
  }, []);

  const getPosition = useCallback(() => position.current, []);

  useEffect(() => {
    if (!drop) return;
    const id = String(drop.id);
    const tick = () => {
      const wait = refreshDelay(drop.asset?.content_url);
      if (wait === null || wait > 30) return;
      void dropsService
        .detail<{ drop: Drop }>("drops", id)
        .then((answer) => {
          const fresh = answer?.drop;
          if (fresh && String(fresh.id) === id) {
            setDrop((current) =>
              current && String(current.id) === id ? fresh : current,
            );
          }
        })
        .catch(() => undefined);
    };
    tick();
    const timer = window.setInterval(tick, 30_000);
    return () => window.clearInterval(timer);
  }, [drop]);

  const value = useMemo<MiniVideoValue>(
    () => ({ drop, more, playing, live, seq, start, stop, take, report, getPosition }),
    [drop, more, playing, live, seq, start, stop, take, report, getPosition],
  );

  return <MiniVideoContext.Provider value={value}>{children}</MiniVideoContext.Provider>;
}