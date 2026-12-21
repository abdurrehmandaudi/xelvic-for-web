import { useEffect, useRef, useState } from "react";
import { Volume2, VolumeX } from "lucide-react";
import { Avatar } from "@/components/ui/Avatar";
import { AuthedImage } from "@/components/media/Media";
import {
  clockText,
  clipAuthor,
  clipLength,
  clipStill,
  clipTitle,
  clipViews,
} from "./model";
import { useClipSource } from "./useClipSource";
import { flushWatch, reportWatch } from "./watchSignals";
import type { Drop } from "@/types/api";
import { tr } from "@/i18n/live";

export function VideoCard({
  drop,
  playing,
  seeking,
  onOpen,
  onHoverIn,
  onHoverOut,
  onSeek,
  onSeekClose,
  onVisible,
}: {
  drop: Drop;
  playing: boolean;
  seeking: boolean;
  onOpen: () => void;
  onHoverIn: () => void;
  onHoverOut: () => void;
  onSeek: () => void;
  onSeekClose: () => void;
  onVisible: (ratio: number) => void;
}) {
  const [muted, setMuted] = useState(true);
  const source = useClipSource(drop.asset?.content_url, playing);
  const still = clipStill(drop);
  const length = clipLength(drop.asset?.duration_ms);
  const [position, setPosition] = useState(0);
  const [duration, setDuration] = useState(0);
  const card = useRef<HTMLElement | null>(null);
  const video = useRef<HTMLVideoElement | null>(null);
  const hold = useRef<number | null>(null);
  const held = useRef(false);
  const start = useRef<{ x: number; y: number } | null>(null);
  const see = useRef(onVisible);

  useEffect(() => {
    see.current = onVisible;
  }, [onVisible]);

  useEffect(() => {
    const node = card.current;
    if (!node || typeof IntersectionObserver === "undefined") return;
    const watcher = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) see.current(entry.intersectionRatio);
      },
      { threshold: [0, 0.25, 0.5, 0.75, 1] },
    );
    watcher.observe(node);
    return () => watcher.disconnect();
  }, []);

  useEffect(() => {
    if (!playing) return;
    return () => {
      flushWatch(String(drop.id));
    };
  }, [playing, drop.id]);

  useEffect(() => {
    setPosition(0);
    setDuration(0);
  }, [drop.id]);

  function clearHold() {
    if (hold.current !== null) window.clearTimeout(hold.current);
    hold.current = null;
  }

  function onPointerDown(event: React.PointerEvent) {
    start.current = { x: event.clientX, y: event.clientY };
    held.current = false;
    clearHold();
    hold.current = window.setTimeout(() => {
      held.current = true;
      onSeek();
    }, 450);
  }

  function onPointerMove(event: React.PointerEvent) {
    const at = start.current;
    if (!at) return;
    if (Math.hypot(event.clientX - at.x, event.clientY - at.y) > 10)
      clearHold();
  }

  function onPointerUp() {
    clearHold();
    start.current = null;
    if (held.current) {
      window.setTimeout(() => {
        held.current = false;
      }, 60);
    }
  }

  function open() {
    if (held.current) return;
    onOpen();
  }

  const played =
    duration > 0 && Number.isFinite(position)
      ? Math.min(100, Math.max(0, (position / duration) * 100))
      : 0;

  return (
    <article
      ref={card}
      className="-m-2 min-w-0 rounded-[12px] p-1 transition-colors duration-150 hover:bg-ink-6"
      onMouseEnter={onHoverIn}
      onMouseLeave={onHoverOut}
    >
      <div
        role="link"
        tabIndex={0}
        aria-label={clipTitle(drop)}
        onClick={open}
        onKeyDown={(event) => {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            open();
          }
        }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={() => {
          clearHold();
          start.current = null;
        }}
        className="cursor-pointer rounded-[12px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
      >
        <div className="relative aspect-video overflow-hidden rounded-[12px] bg-solid">
          {still ? (
            <AuthedImage
              src={still}
              alt=""
              className="absolute inset-0 size-full object-cover"
            />
          ) : null}
          {playing ? (
            <video
              ref={video}
              src={source.src ?? undefined}
              playsInline
              muted={muted}
              autoPlay
              preload="auto"
              className="absolute inset-0 size-full object-cover"
              onLoadedMetadata={(event) => {
                setDuration(event.currentTarget.duration || 0);
              }}
              onTimeUpdate={(event) => {
                const node = event.currentTarget;
                setPosition(node.currentTime);
                reportWatch(
                  String(drop.id),
                  Math.floor(node.currentTime),
                  Math.floor(node.duration || 0),
                );
              }}
              onPause={() => flushWatch(String(drop.id))}
              onEnded={() => flushWatch(String(drop.id))}
            />
          ) : null}
          {length && !seeking ? (
            <span className="absolute bottom-2 right-2 rounded-[4px] bg-[color-mix(in_srgb,var(--solid)_80%,transparent)] px-1.5 py-[1px] text-[12px] font-semibold tabular-nums text-white">
              {length}
            </span>
          ) : null}
          {playing ? (
            <button
              type="button"
              onClick={(event) => {
                event.stopPropagation();
                setMuted((value) => !value);
              }}
              aria-label={muted ? "Unmute" : "Mute"} title={muted ? "Unmute" : "Mute"}
              className="absolute right-2 top-2 flex size-7 items-center justify-center rounded-full bg-[color-mix(in_srgb,var(--solid)_55%,transparent)] text-white backdrop-blur-sm transition-colors hover:bg-[color-mix(in_srgb,var(--solid)_75%,transparent)]"
            >
              {muted ? (
                <VolumeX className="size-[15px]" aria-hidden />
              ) : (
                <Volume2 className="size-[15px]" aria-hidden />
              )}
            </button>
          ) : null}
          {seeking ? (
            <div
              className="absolute inset-0"
              onClick={(event) => {
                event.stopPropagation();
                onSeekClose();
              }}
              onPointerDown={(event) => event.stopPropagation()}
            >
              <span className="pointer-events-none absolute bottom-2.5 right-2 rounded-[4px] bg-[color-mix(in_srgb,var(--solid)_62%,transparent)] px-1.5 py-0.5 text-[12px] font-medium tabular-nums text-white">
                {clockText(position)} / {clockText(duration)}
              </span>
              <div
                className="group/bar absolute inset-x-0 bottom-0 h-2.5"
                onClick={(event) => event.stopPropagation()}
                onPointerDown={(event) => event.stopPropagation()}
              >
                <div className="absolute inset-x-0 bottom-0 h-1 bg-[color-mix(in_srgb,var(--solid)_55%,transparent)] transition-[height] duration-100 group-hover/bar:h-1.5">
                  <span
                    className="absolute inset-y-0 left-0 bg-accent"
                    style={{ width: `${played}%` }}
                  />
                  <span
                    className="pointer-events-none absolute top-1/2 size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-accent"
                    style={{ left: `${played}%` }}
                  />
                  <input
                    type="range"
                    min={0}
                    max={Math.max(1, duration)}
                    step={0.1}
                    value={Math.min(position, duration || 1)}
                    disabled={duration <= 0}
                    aria-label={tr("Seek")} title={tr("Seek")}
                    onChange={(event) => {
                      event.stopPropagation();
                      const node = video.current;
                      if (!node) return;
                      try {
                        node.currentTime = Number(event.target.value);
                      } catch {
                        return;
                      }
                      setPosition(Number(event.target.value));
                    }}
                    onClick={(event) => event.stopPropagation()}
                    className="absolute inset-0 h-full w-full cursor-pointer appearance-none bg-transparent opacity-0"
                  />
                </div>
              </div>
            </div>
          ) : null}
        </div>

        <div className="mt-3 flex items-start gap-3">
          <Avatar user={drop.author} size={36} />
          <div className="min-w-0 flex-1">
            <p className="line-clamp-2 text-[15px] font-semibold leading-[18px] text-ink">
              {clipTitle(drop)}
            </p>
            <p className="truncate text-[13px] text-dim">
              {clipAuthor(drop)}
            </p>
            <p className="truncate text-[11.5px] text-dim">{clipViews(drop)}</p>
          </div>
        </div>
      </div>
    </article>
  );
}
