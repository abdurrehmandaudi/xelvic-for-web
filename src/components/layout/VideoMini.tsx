import { useCallback, useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import {
  ChevronDown,
  Clock,
  EllipsisVertical,
  Maximize2,
  Pause,
  Play,
  Share2,
  X,
} from "lucide-react";
import { useMiniVideo } from "@/hooks/useMiniVideo";
import { useClipSound } from "@/hooks/useClipSound";
import { useLater } from "@/hooks/useLater";
import { usePlayer } from "@/hooks/usePlayer";
import { useClipSource } from "@/features/videos/useClipSource";
import { useMediaUrl } from "@/hooks/useMediaUrl";
import {
  clockText,
  clipAuthor,
  clipLength,
  clipStill,
  clipTitle,
} from "@/features/videos/model";
import { AuthedImage } from "@/components/media/Media";
import { ShareSheet } from "@/features/drops/ShareSheet";
import { claimEar, releaseEar } from "@/utils/playback";
import { cn } from "@/utils/cn";
import type { Drop } from "@/types/api";
import { tr } from "@/i18n/live";

const ARM = 6;
const PAD = 12;
const WIDTH = 368;
const SPOT_KEY = "xelvic.videos.mini";

type Spot = { x: number; y: number };

function readSpot(): Spot | null {
  try {
    const raw = window.sessionStorage.getItem(SPOT_KEY);
    if (!raw) return null;
    const held = JSON.parse(raw) as { x?: unknown; y?: unknown };
    if (typeof held.x !== "number" || typeof held.y !== "number") return null;
    return { x: held.x, y: held.y };
  } catch {
    return null;
  }
}

function writeSpot(spot: Spot | null) {
  try {
    if (!spot) window.sessionStorage.removeItem(SPOT_KEY);
    else window.sessionStorage.setItem(SPOT_KEY, JSON.stringify(spot));
  } catch {
    return;
  }
}

function hold(spot: Spot, node: HTMLElement | null): Spot {
  const width = node?.offsetWidth ?? WIDTH;
  const height = node?.offsetHeight ?? 0;
  return {
    x: Math.min(Math.max(PAD, spot.x), Math.max(PAD, window.innerWidth - width - PAD)),
    y: Math.min(Math.max(PAD, spot.y), Math.max(PAD, window.innerHeight - height - PAD)),
  };
}

export function VideoMini() {
  const mini = useMiniVideo();
  const { muted } = useClipSound();
  const later = useLater();
  const player = usePlayer();
  const navigate = useNavigate();
  const location = useLocation();
  const source = useClipSource(mini.drop?.asset?.content_url);
  const poster = useMediaUrl(mini.drop ? clipStill(mini.drop) : null);
  const video = useRef<HTMLVideoElement | null>(null);
  const bar = useRef<HTMLDivElement | null>(null);
  const card = useRef<HTMLDivElement | null>(null);
  const [box, setBox] = useState<Spot | null>(() => readSpot());
  const [paused, setPaused] = useState(false);
  const [at, setAt] = useState(0);
  const [span, setSpan] = useState(0);
  const [tray, setTray] = useState(false);
  const [menu, setMenu] = useState(false);
  const [share, setShare] = useState(false);
  const [warming, setWarming] = useState(false);
  const dragFrom = useRef<{ x: number; y: number; left: number; top: number } | null>(null);
  const dragging = useRef(false);
  const scrub = useRef<number | null>(null);
  const resumeAfterSong = useRef(false);
  const hiddenForPage = location.pathname.startsWith("/app/videos/w/");

  const dropId = mini.drop ? String(mini.drop.id) : null;
  const seq = mini.seq;
  const pausedRef = useRef(false);
  const positionOf = useRef(mini.getPosition);

  useEffect(() => {
    pausedRef.current = paused;
  }, [paused]);

  useEffect(() => {
    positionOf.current = mini.getPosition;
  }, [mini.getPosition]);

  const wasPlaying = useRef(mini.playing);
  useEffect(() => {
    wasPlaying.current = mini.playing;
  });
  useEffect(() => {
    const quiet = !wasPlaying.current;
    pausedRef.current = quiet;
    setPaused(quiet);
    setTray(false);
    setMenu(false);
    setWarming(hiddenForPage);
  }, [dropId, seq, hiddenForPage]);

  useEffect(() => {
    if (!hiddenForPage) setWarming(false);
  }, [hiddenForPage]);

  const toggle = useCallback(() => {
    const next = !pausedRef.current;
    pausedRef.current = next;
    setPaused(next);
    mini.report({ playing: next });
  }, [mini]);

  const start = useCallback((node: HTMLVideoElement) => {
    const at = positionOf.current();
    if (at > 0) {
      try {
        node.currentTime = at;
      } catch {
        return;
      }
      setAt(at);
    }
    if (pausedRef.current) return;
    void node.play().catch((error: unknown) => {
      if (error instanceof DOMException && error.name === "AbortError") return;
      setPaused(true);
    });
  }, []);

  useEffect(() => {
    const node = video.current;
    if (!node || !source.src) return;
    start(node);
    return () => {
      releaseEar(node);
    };
  }, [source.src, dropId, start]);

  useEffect(() => {
    const node = video.current;
    if (!node) return;
    if (paused) {
      node.pause();
      return;
    }
    start(node);
  }, [paused, start]);

  useEffect(() => {
    const node = video.current;
    if (!node) return;
    if (player.playing) {
      if (!node.paused) {
        resumeAfterSong.current = true;
        node.pause();
      }
      return;
    }
    if (resumeAfterSong.current) {
      resumeAfterSong.current = false;
      if (!paused) void node.play().catch(() => setPaused(true));
    }
  }, [player.playing, paused]);

  useEffect(() => {
    if (!menu && !tray) return;
    const away = (event: PointerEvent) => {
      const where = (event.target as HTMLElement | null)?.closest("[data-mini-hold]");
      if (where) return;
      setMenu(false);
      setTray(false);
    };
    document.addEventListener("pointerdown", away);
    return () => document.removeEventListener("pointerdown", away);
  }, [menu, tray]);

  useEffect(() => {
    const onResize = () => {
      setBox((current) => {
        if (!current) return current;
        const next = hold(current, card.current);
        writeSpot(next);
        return next;
      });
    };
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  const restore = useCallback(() => {
    if (hiddenForPage || !mini.drop) return;
    navigate(`/app/videos/w/${encodeURIComponent(String(mini.drop.id))}`, {
      state: {
        drop: mini.drop,
        more: mini.more,
        at: mini.getPosition(),
        fromMini: true,
      },
    });
  }, [hiddenForPage, mini, navigate]);

  const canRestore = Boolean(mini.drop) && !hiddenForPage;

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (!canRestore || event.defaultPrevented) return;
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (event.key !== "i" && event.key !== "I") return;
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.isContentEditable ||
          target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT")
      ) {
        return;
      }
      event.preventDefault();
      restore();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [canRestore, restore]);

  if (!mini.drop) return null;

  const drop = mini.drop;
  const title = clipTitle(drop);
  const handle = clipAuthor(drop);
  const held = span > 0 ? Math.min(100, Math.max(0, (at / span) * 100)) : 0;
  const kept = later.has(drop.id);
  const shelf = mini.more.filter((row) => String(row.id) !== String(drop.id));

  function reach(clientX: number) {
    const node = video.current;
    const track = bar.current;
    if (!node || !track || span <= 0) return;
    const rect = track.getBoundingClientRect();
    const part = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
    const to = part * span;
    try {
      node.currentTime = to;
    } catch {
      return;
    }
    setAt(to);
  }

  function play(row: Drop) {
    setTray(false);
    mini.start(row, { more: mini.more, at: 0, playing: true });
  }

  function settle() {
    const node = card.current;
    if (!node) return;
    const rect = node.getBoundingClientRect();
    const floor =
      (document.getElementById("main-content")?.getBoundingClientRect().left ?? 0) + PAD;
    const near = rect.x + rect.width / 2 < window.innerWidth / 2;
    const spot: Spot = {
      x: near ? Math.max(PAD, floor) : Math.max(floor, window.innerWidth - rect.width - PAD),
      y: Math.min(
        Math.max(PAD, rect.y),
        Math.max(PAD, window.innerHeight - rect.height - PAD),
      ),
    };
    setBox(spot);
    writeSpot(spot);
  }

  return (
    <>
      <div
        className={cn(
          "fixed z-40 w-[min(368px,calc(100vw-24px))]",
          warming && "invisible pointer-events-none",
        )}
        aria-hidden={warming || undefined}
        style={
          box
            ? {
                left: box.x,
                top: box.y,
                transition: dragging.current ? undefined : "left 180ms ease-out, top 180ms ease-out",
              }
            : {
                right: "calc(12px + env(safe-area-inset-right, 0px))",
                bottom: "calc(96px + env(safe-area-inset-bottom, 0px))",
              }
        }
        aria-label={`${title}, mini player`}
      >
        <div
          ref={card}
          className="overflow-hidden rounded-[12px] border border-line bg-card shadow-[0_10px_30px_rgb(var(--solid)/0.28)]"
          onPointerDown={(event) => {
            if ((event.target as HTMLElement).closest("button, [role='slider'], a")) return;
            const rect = (event.currentTarget as HTMLElement).getBoundingClientRect();
            dragFrom.current = {
              x: event.clientX,
              y: event.clientY,
              left: rect.x,
              top: rect.y,
            };
            dragging.current = false;
          }}
          onPointerMove={(event) => {
            const from = dragFrom.current;
            if (!from) return;
            const dx = event.clientX - from.x;
            const dy = event.clientY - from.y;
            if (!dragging.current) {
              if (Math.hypot(dx, dy) < ARM) return;
              dragging.current = true;
              event.currentTarget.setPointerCapture?.(event.pointerId);
            }
            setBox(hold({ x: from.left + dx, y: from.top + dy }, card.current));
          }}
          onPointerUp={() => {
            if (!dragging.current) {
              dragFrom.current = null;
              return;
            }
            dragging.current = false;
            dragFrom.current = null;
            settle();
          }}
          onPointerCancel={() => {
            dragging.current = false;
            dragFrom.current = null;
            settle();
          }}
        >
          <div className="relative aspect-video cursor-move bg-black">
            <video
              ref={video}
              src={source.src ?? undefined}
              poster={poster.src ?? undefined}
              playsInline
              muted={muted || warming}
              preload="auto"
              className="size-full object-cover"
              onClick={toggle}
              onLoadedMetadata={(event) => {
                setSpan(Number.isFinite(event.currentTarget.duration) ? event.currentTarget.duration : 0);
              }}
              onPlaying={() => mini.report({ live: true })}
              onPlay={(event) => {
                claimEar(event.currentTarget);
                setPaused(false);
                mini.report({ playing: true });
              }}
              onPause={() => mini.report({ playing: false })}
              onTimeUpdate={(event) => {
                if (scrub.current !== null) return;
                setAt(event.currentTarget.currentTime);
                mini.report({ position: event.currentTarget.currentTime });
              }}
            />

            <button
              type="button"
              onClick={toggle}
              aria-label={paused ? "Play" : "Pause"} title={paused ? "Play" : "Pause"}
              className="absolute left-1/2 top-1/2 flex size-11 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-[rgb(8_8_12_/_0.42)] text-white backdrop-blur-sm transition hover:bg-[rgb(8_8_12_/_0.6)]"
            >
              {paused ? (
                <Play className="size-[22px] fill-current" aria-hidden />
              ) : (
                <Pause className="size-[22px] fill-current" aria-hidden />
              )}
            </button>

            <button
              type="button"
              onClick={restore}
              aria-label={tr("Expand to the watch page")} title={tr("Expand to the watch page")}
              className="absolute start-1.5 top-1.5 flex size-8 items-center justify-center rounded-full bg-[rgb(8_8_12_/_0.42)] text-white backdrop-blur-sm transition hover:bg-[rgb(8_8_12_/_0.62)]"
            >
              <Maximize2 className="size-[16px]" aria-hidden />
            </button>

            <button
              type="button"
              onClick={() => mini.stop()}
              aria-label={tr("Close mini player")} title={tr("Close mini player")}
              className="absolute end-1.5 top-1.5 flex size-8 items-center justify-center rounded-full bg-[rgb(8_8_12_/_0.42)] text-white backdrop-blur-sm transition hover:bg-[rgb(8_8_12_/_0.62)]"
            >
              <X className="size-[17px]" aria-hidden />
            </button>

            <span className="pointer-events-none absolute bottom-2.5 start-2.5 rounded-[4px] bg-[rgb(8_8_12_/_0.55)] px-1.5 py-0.5 text-[11.5px] font-semibold tabular-nums text-white">
              {clockText(at)} / {clockText(span)}
            </span>

            <div
              ref={bar}
              role="slider"
              aria-label={tr("Seek")}
              aria-valuemin={0}
              aria-valuemax={Math.round(span)}
              aria-valuenow={Math.round(at)}
              onPointerDown={(event) => {
                event.stopPropagation();
                if (span <= 0) return;
                scrub.current = 1;
                event.currentTarget.setPointerCapture?.(event.pointerId);
                reach(event.clientX);
              }}
              onPointerMove={(event) => {
                if (scrub.current === null) return;
                reach(event.clientX);
              }}
              onPointerUp={(event) => {
                if (scrub.current === null) return;
                scrub.current = null;
                event.currentTarget.releasePointerCapture?.(event.pointerId);
                mini.report({ position: video.current?.currentTime ?? 0 });
              }}
              onPointerCancel={() => {
                scrub.current = null;
              }}
              className="group/bar absolute inset-x-0 bottom-0 flex h-3 cursor-pointer touch-none items-end"
            >
              <span className="relative block h-[3px] w-full bg-white/35 transition-[height] group-hover/bar:h-[5px]">
                <span
                  className="absolute inset-y-0 start-0 bg-accent"
                  style={{ width: `${held}%` }}
                />
                <span
                  className="absolute top-1/2 size-2.5 -translate-y-1/2 rounded-full bg-accent shadow-[0_0_0_2px_rgb(8_8_12/0.35)] transition-[width,height] group-hover/bar:size-3.5"
                  style={{
                    insetInlineStart: `clamp(0px, calc(${held}% - 5px), calc(100% - 10px))`,
                  }}
                />
              </span>
            </div>
          </div>

          <div data-mini-hold className="relative flex items-start gap-1.5 px-3 py-2">
            <div className="min-w-0 flex-1">
              <span className="block line-clamp-2 text-[13.5px] font-semibold leading-[1.35] text-ink">
                {title}
              </span>
              <span className="mt-0.5 block truncate text-[12px] text-dim">
                {handle}
              </span>
            </div>
            <button
              type="button"
              onClick={() => {
                setMenu(false);
                setTray((value) => !value);
              }}
              aria-label={tr("Up next")} title={tr("Up next")}
              aria-expanded={tray}
              className="mt-0.5 flex size-7 flex-none items-center justify-center rounded-full text-dim transition hover:bg-ink-6 hover:text-ink"
            >
              <ChevronDown
                className={cn("size-[18px] transition-transform", tray && "rotate-180")}
                aria-hidden
              />
            </button>
            <button
              type="button"
              onClick={() => {
                setTray(false);
                setMenu((value) => !value);
              }}
              aria-label={tr("More")} title={tr("More")}
              aria-expanded={menu}
              className="mt-0.5 flex size-7 flex-none items-center justify-center rounded-full text-dim transition hover:bg-ink-6 hover:text-ink"
            >
              <EllipsisVertical className="size-[18px]" aria-hidden />
            </button>

            {menu ? (
              <div className="absolute bottom-11 end-2 z-20 w-48 overflow-hidden rounded-[12px] border border-line bg-card p-1 shadow-xl">
                <button
                  type="button"
                  onClick={() => {
                    setMenu(false);
                    void later.toggle(drop.id, !kept);
                  }}
                  className="flex w-full items-center gap-2.5 rounded-[9px] px-2.5 py-2 text-left text-[13px] font-medium text-ink transition hover:bg-ink-5"
                >
                  <Clock className="size-4 text-dim" aria-hidden />
                  {kept ? "Remove from Watch later" : "Watch later"}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMenu(false);
                    setShare(true);
                  }}
                  className="flex w-full items-center gap-2.5 rounded-[9px] px-2.5 py-2 text-left text-[13px] font-medium text-ink transition hover:bg-ink-5"
                >
                  <Share2 className="size-4 text-dim" aria-hidden />
                  {tr("Share")}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMenu(false);
                    mini.stop();
                  }}
                  className="flex w-full items-center gap-2.5 rounded-[9px] px-2.5 py-2 text-left text-[13px] font-medium text-ink transition hover:bg-ink-5"
                >
                  <X className="size-4 text-dim" aria-hidden />
                  {tr("Close mini player")}
                </button>
              </div>
            ) : null}
          </div>

          {tray ? (
            <div
              data-mini-hold
              className="max-h-[220px] overflow-y-auto border-t border-line p-1.5"
            >
              {shelf.length ? (
              shelf.map((row) => (
                <button
                  key={String(row.id)}
                  type="button"
                  onClick={() => play(row)}
                  className="flex w-full items-center gap-2.5 rounded-[9px] p-1.5 text-left transition hover:bg-ink-5"
                >
                  <span className="relative block h-[47px] w-[84px] flex-none overflow-hidden rounded-[6px] bg-solid">
                    <AuthedImage
                      src={clipStill(row)}
                      alt=""
                      className="absolute inset-0 size-full object-cover"
                      quiet
                    />
                    {clipLength(row.asset?.duration_ms) ? (
                      <span className="absolute bottom-1 end-1 rounded-[4px] bg-[rgb(8_8_12_/_0.62)] px-1 py-[1px] text-[11px] font-semibold tabular-nums text-white">
                        {clipLength(row.asset?.duration_ms)}
                      </span>
                    ) : null}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block line-clamp-2 text-[12.5px] font-medium leading-[1.3] text-ink">
                      {clipTitle(row)}
                    </span>
                    <span className="mt-0.5 block truncate text-[11.5px] text-dim">
                      {clipAuthor(row)}
                    </span>
                  </span>
                </button>
              ))
            ) : (
              <p className="px-2 py-2 text-[12.5px] text-dim">
                {tr("Nothing else in this stream yet.")}
              </p>
            )}
            </div>
          ) : null}
        </div>
      </div>

      <ShareSheet drop={drop} open={share} onClose={() => setShare(false)} />
    </>
  );
}
