import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type MutableRefObject,
} from "react";
import {
  Check,
  ChevronLeft,
  Lock,
  Maximize,
  Minimize,
  Pause,
  Play,
  RectangleHorizontal,
  RotateCcw,
  RotateCw,
  Settings as SettingsIcon,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
} from "lucide-react";
import { cn } from "@/utils/cn";
import { claimEar, releaseEar } from "@/utils/playback";
import { useClipSound } from "@/hooks/useClipSound";
import { useMediaUrl } from "@/hooks/useMediaUrl";
import {
  clockText,
  qualityLabel,
  refreshDelay,
  tierForChoice,
  tokenExpiresAt,
} from "./model";
import type { QualityChoice, QualityTier } from "./model";
import { useClipSource } from "./useClipSource";
import { reportWatch, flushWatch } from "./watchSignals";
import { mediaSize } from "@/utils/format";
import { tr } from "@/i18n/live";

const RATES = [1, 0.5, 1.5, 2];
const LINGER = 3000;

export interface VideoPlayerProps {
  url: string;
  still?: string | null;
  ratio?: number;
  dropId?: string;
  startAt?: number;
  autoplay?: boolean;
  previous?: (() => void) | null;
  next?: (() => void) | null;
  onUpNext?: () => void;
  onFullscreen?: (open: boolean) => void;
  onEnded?: () => void;
  onRatio?: (ratio: number) => void;
  onRefresh?: () => void;
  onProgress?: (state: { at: number; playing: boolean }) => void;
  onTheater?: () => void;
  onMini?: () => void;
  qualities?: QualityTier[];
  quality?: QualityChoice;
  onQuality?: (choice: QualityChoice) => void;
  speed?: number;
  onSpeed?: (rate: number) => void;
  videoRef?: MutableRefObject<HTMLVideoElement | null>;
  className?: string;
}

export function VideoPlayer({
  url,
  still,
  dropId,
  startAt = 0,
  autoplay = true,
  previous,
  next,
  onUpNext,
  onFullscreen,
  onEnded,
  onRatio,
  onRefresh,
  onProgress,
  onTheater,
  onMini,
  qualities,
  quality,
  onQuality,
  speed = 1,
  onSpeed,
  videoRef,
  className,
}: VideoPlayerProps) {
  const { muted, toggle: toggleSound } = useClipSound();
  const tiers =
    qualities && qualities.length
      ? qualities
      : [{ kind: "auto" as const, url }];
  const [activeUrl, setActiveUrl] = useState(
    () => tierForChoice(tiers, quality ?? { kind: "auto" })?.url ?? url,
  );
  const source = useClipSource(activeUrl);
  const poster = useMediaUrl(still);
  const wanted = useMemo(() => {
    const list =
      qualities && qualities.length
        ? qualities
        : [{ kind: "auto" as const, url }];
    return tierForChoice(list, quality ?? { kind: "auto" })?.url ?? url;
  }, [qualities, quality, url]);

  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [buffering, setBuffering] = useState(false);
  const [duration, setDuration] = useState(0);
  const [position, setPosition] = useState(0);
  const [rate, setRate] = useState(speed);
  const [shown, setShown] = useState(true);
  const [locked, setLocked] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [sheet, setSheet] = useState<null | "root" | "speed" | "quality">(null);
  const [scrub, setScrub] = useState<number | null>(null);
  const [mark, setMark] = useState<1 | -1 | null>(null);
  const [asking, setAsking] = useState(false);
  const [volume, setVolume] = useState(1);
  const [notice, setNotice] = useState<string | null>(null);

  const root = useRef<HTMLDivElement>(null);
  const own = useRef<HTMLVideoElement | null>(null);
  const linger = useRef<number | null>(null);
  const markTimer = useRef<number | null>(null);
  const forgetAsk = useRef<number | null>(null);
  const tapTimer = useRef<number | null>(null);
  const lastTap = useRef<{ at: number; x: number; y: number } | null>(null);
  const downAt = useRef<{ x: number; y: number } | null>(null);
  const previewAt = useRef(-1);
  const pendingSeek = useRef<number | null>(null);
  const pendingPlay = useRef<boolean | null>(null);
  const opened = useRef(false);
  const scrubRef = useRef<number | null>(null);
  const hovering = useRef(false);
  const askedRefresh = useRef(false);
  const noticeTimer = useRef<number | null>(null);

  useEffect(() => {
    if (videoRef) videoRef.current = own.current;
  });

  useEffect(() => {
    setRate(speed);
  }, [speed]);

  useEffect(() => {
    const node = own.current;
    if (node) node.playbackRate = rate;
  }, [rate, source.src]);

  useEffect(() => {
    scrubRef.current = scrub;
  }, [scrub]);

  useEffect(() => {
    if (!wanted || wanted === activeUrl) return;
    const node = own.current;
    const at = node && Number.isFinite(node.currentTime) ? node.currentTime : 0;
    const resume = node ? !node.paused : autoplay;
    pendingSeek.current = at;
    pendingPlay.current = resume;
    askedRefresh.current = false;
    setReady(false);
    setFailed(false);
    setPosition(at);
    setActiveUrl(wanted);
  }, [wanted, activeUrl, autoplay]);

  useEffect(() => {
    if (!onRefresh) return;
    const tick = () => {
      const wait = refreshDelay(activeUrl);
      if (wait !== null && wait <= 30) onRefresh();
    };
    tick();
    const timer = window.setInterval(tick, 30_000);
    return () => window.clearInterval(timer);
  }, [activeUrl, onRefresh]);

  const arm = useCallback(() => {
    if (linger.current !== null) window.clearTimeout(linger.current);
    linger.current = null;
    linger.current = window.setTimeout(() => {
      if (!own.current || own.current.paused) return;
      if (scrubRef.current !== null) return;
      if (hovering.current) return;
      setShown(false);
    }, LINGER);
  }, []);

  useEffect(() => {
    if (!playing) {
      if (linger.current !== null) window.clearTimeout(linger.current);
      linger.current = null;
      if (hovering.current) setShown(true);
      return;
    }
    if (!hovering.current) arm();
    return () => {
      if (linger.current !== null) window.clearTimeout(linger.current);
      linger.current = null;
    };
  }, [playing, arm]);

  useEffect(() => {
    onFullscreen?.(fullscreen);
  }, [fullscreen, onFullscreen]);

  useEffect(() => {
    return () => {
      if (linger.current !== null) window.clearTimeout(linger.current);
      if (markTimer.current !== null) window.clearTimeout(markTimer.current);
      if (forgetAsk.current !== null) window.clearTimeout(forgetAsk.current);
      if (tapTimer.current !== null) window.clearTimeout(tapTimer.current);
      if (noticeTimer.current !== null) window.clearTimeout(noticeTimer.current);
      const node = own.current;
      if (node) releaseEar(node);
      if (dropId) flushWatch(dropId);
    };
  }, [dropId]);

  function play() {
    const node = own.current;
    if (!node) return;
    start(node);
  }

  function start(node: HTMLVideoElement) {
    void node.play().catch(() => setPlaying(false));
  }

  function pause() {
    own.current?.pause();
  }

  function togglePlay() {
    setShown(true);
    if (!own.current || !ready) return;
    if (own.current.paused) play();
    else pause();
  }

  function seekBy(seconds: number) {
    const node = own.current;
    if (!node || !Number.isFinite(node.duration)) return;
    const to = Math.min(Math.max(0, node.currentTime + seconds), node.duration);
    try {
      node.currentTime = to;
      setPosition(to);
    } catch {
      return;
    }
  }

  function showMark(side: 1 | -1) {
    setMark(side);
    if (markTimer.current !== null) window.clearTimeout(markTimer.current);
    markTimer.current = window.setTimeout(() => setMark(null), 800);
  }

  function say(words: string) {
    setNotice(words);
    if (noticeTimer.current !== null) window.clearTimeout(noticeTimer.current);
    noticeTimer.current = window.setTimeout(() => setNotice(null), 900);
  }

  function hear(next: number) {
    const value = Math.min(1, Math.max(0, Math.round(next * 100) / 100));
    setVolume(value);
    if (value === 0) {
      if (!muted) toggleSound();
      say("Muted");
      return;
    }
    if (muted) toggleSound();
    say(`Volume ${Math.round(value * 100)}%`);
  }

  function onKey(event: KeyboardEvent) {
    if (event.metaKey || event.ctrlKey || event.altKey || event.defaultPrevented) return;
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
    if (target?.tagName === "BUTTON" && (event.key === " " || event.key === "Enter")) {
      return;
    }
    if (event.key === " " || event.key === "k" || event.key === "K") {
      event.preventDefault();
      togglePlay();
      return;
    }
    if (event.key === "j" || event.key === "J") {
      event.preventDefault();
      showMark(-1);
      seekBy(-10);
      return;
    }
    if (event.key === "l" || event.key === "L") {
      event.preventDefault();
      showMark(1);
      seekBy(10);
      return;
    }
    if (event.key === "ArrowLeft") {
      event.preventDefault();
      seekBy(-5);
      return;
    }
    if (event.key === "ArrowRight") {
      event.preventDefault();
      seekBy(5);
      return;
    }
    if (event.key === "ArrowUp") {
      event.preventDefault();
      hear(volume + 0.05);
      return;
    }
    if (event.key === "ArrowDown") {
      event.preventDefault();
      hear(volume - 0.05);
      return;
    }
    if (event.key === "m" || event.key === "M") {
      event.preventDefault();
      say(muted ? "Sound on" : "Muted");
      toggleSound();
      return;
    }
    if (event.key === "f" || event.key === "F") {
      event.preventDefault();
      setFullscreen((value) => !value);
      return;
    }
    if (event.key === "t" || event.key === "T") {
      event.preventDefault();
      onTheater?.();
      return;
    }
    if (event.key === "i" || event.key === "I") {
      event.preventDefault();
      onMini?.();
      return;
    }
    if (event.key === "Escape" && fullscreen) setFullscreen(false);
  }

  const pressing = useRef(onKey);
  useEffect(() => {
    pressing.current = onKey;
  });
  useEffect(() => {
    const listen = (event: KeyboardEvent) => pressing.current(event);
    window.addEventListener("keydown", listen);
    return () => window.removeEventListener("keydown", listen);
  }, []);

  useEffect(() => {
    const node = own.current;
    if (node) node.volume = volume;
  }, [volume, activeUrl]);

  function handlePointerDown(event: React.PointerEvent) {
    downAt.current = { x: event.clientX, y: event.clientY };
  }

  function handlePointerMove(event: React.PointerEvent) {
    if (event.pointerType !== "mouse" || locked) return;
    setShown(true);
  }

  function handlePointerEnter(event: React.PointerEvent) {
    if (event.pointerType !== "mouse" || locked) return;
    hovering.current = true;
    setShown(true);
    if (linger.current !== null) window.clearTimeout(linger.current);
    linger.current = null;
  }

  function handlePointerLeave(event: React.PointerEvent) {
    if (event.pointerType !== "mouse") return;
    hovering.current = false;
    if (linger.current !== null) window.clearTimeout(linger.current);
    linger.current = null;
    setSheet(null);
    setShown(false);
  }

  function handlePointerUp(event: React.PointerEvent) {
    if (locked) return;
    const start = downAt.current;
    downAt.current = null;
    if (!start) return;
    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;
    if (Math.hypot(dx, dy) > 10) {
      if (fullscreen && onUpNext && dy < -40 && Math.abs(dy) > Math.abs(dx)) {
        onUpNext();
      }
      return;
    }
    const target = event.target as HTMLElement | null;
    if (target?.closest("button, input, a, [role='slider']")) return;
    const now = performance.now();
    const last = lastTap.current;
    if (
      last &&
      now - last.at <= 320 &&
      Math.hypot(event.clientX - last.x, event.clientY - last.y) <= 44
    ) {
      lastTap.current = null;
      if (tapTimer.current !== null) window.clearTimeout(tapTimer.current);
      tapTimer.current = null;
      const box = root.current?.getBoundingClientRect();
      const forward = box ? event.clientX >= box.left + box.width / 2 : true;
      showMark(forward ? 1 : -1);
      seekBy(forward ? 10 : -10);
      return;
    }
    lastTap.current = { at: now, x: event.clientX, y: event.clientY };
    const byMouse = event.pointerType === "mouse";
    if (tapTimer.current !== null) window.clearTimeout(tapTimer.current);
    tapTimer.current = window.setTimeout(() => {
      tapTimer.current = null;
      if (byMouse) togglePlay();
      else setShown((value) => !value);
    }, 240);
  }

  function chooseTier(tier: QualityTier) {
    const choice: QualityChoice = { kind: tier.kind, height: tier.height };
    onQuality?.(choice);
    setSheet(null);
    if (tier.url === activeUrl) return;
    const node = own.current;
    pendingSeek.current = node ? node.currentTime : 0;
    pendingPlay.current = node ? !node.paused : true;
    setReady(false);
    setFailed(false);
    setDuration(0);
    setPosition(pendingSeek.current);
    setActiveUrl(tier.url);
  }

  function chooseRate(value: number) {
    setRate(value);
    onSpeed?.(value);
    setSheet(null);
  }

  const total = duration || 0;
  const shownAt = scrub ?? position;
  const pct =
    total > 0 ? Math.min(100, Math.max(0, (shownAt / total) * 100)) : 0;
  const currentTier = tiers.find((tier) => tier.url === activeUrl) ?? tiers[0];
  const qualityText =
    tiers.length <= 1
      ? currentTier && currentTier.kind !== "auto"
        ? qualityLabel(currentTier)
        : "Auto (this clip)"
      : currentTier
        ? qualityLabel(currentTier)
        : "Auto";

  return (
    <div
      ref={root}
      className={cn(
        "select-none bg-black text-white",
        fullscreen ? "fixed inset-0 z-[70]" : "absolute inset-0",
        className,
      )}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerEnter={handlePointerEnter}
      onPointerLeave={handlePointerLeave}
      onPointerUp={handlePointerUp}
    >
      {poster.src && !ready ? (
        <div
          className="pointer-events-none absolute inset-0 overflow-hidden"
          aria-hidden
        >
          <img
            src={poster.src}
            alt=""
            className="size-full scale-110 object-cover opacity-70 blur-2xl"
          />
          <div className="absolute inset-0 bg-black/45" />
        </div>
      ) : null}

      {notice ? (
        <div className="pointer-events-none absolute inset-x-0 top-4 z-20 flex justify-center">
          <span className="rounded-full bg-black/70 px-3.5 py-1.5 text-[13px] font-semibold text-white backdrop-blur-sm">
            {notice}
          </span>
        </div>
      ) : null}

      <div className="absolute inset-0 flex items-center justify-center">
        <video
          ref={(node) => {
            own.current = node;
            if (videoRef) videoRef.current = node;
          }}
          src={source.src ?? undefined}
          poster={poster.src ?? undefined}
          playsInline
          preload="metadata"
          muted={muted}
          className={cn(
            "size-full object-contain",
            ready ? "opacity-100" : "opacity-0",
          )}
          onLoadedMetadata={(event) => {
            const node = event.currentTarget;
            const length = Number.isFinite(node.duration) ? node.duration : 0;
            setDuration(length);
            setReady(true);
            if (node.videoWidth > 0 && node.videoHeight > 0) {
              onRatio?.(node.videoWidth / node.videoHeight);
            }
            const at = pendingSeek.current ?? (opened.current ? 0 : startAt);
            const shouldPlay = pendingPlay.current ?? autoplay;
            pendingSeek.current = null;
            pendingPlay.current = null;
            if (at > 0) {
              try {
                node.currentTime = Math.min(at, length || at);
              } catch {
                setPosition(0);
              }
              setPosition(at);
            }
            opened.current = true;
            if (shouldPlay) {
              start(node);
            }
          }}
          onTimeUpdate={(event) => {
            const node = event.currentTarget;
            if (scrubRef.current !== null) return;
            setPosition(node.currentTime);
            onProgress?.({ at: node.currentTime, playing: !node.paused });
            if (dropId && !node.paused) {
              reportWatch(
                dropId,
                Math.floor(node.currentTime),
                Math.floor(node.duration || 0),
              );
            }
          }}
          onPlay={(event) => {
            setPlaying(true);
            setFailed(false);
            claimEar(event.currentTarget);
            onProgress?.({ at: event.currentTarget.currentTime, playing: true });
          }}
          onPause={(event) => {
            setPlaying(false);
            releaseEar(event.currentTarget);
            onProgress?.({ at: event.currentTarget.currentTime, playing: false });
            if (dropId) {
              const node = event.currentTarget;
              reportWatch(
                dropId,
                Math.floor(node.currentTime),
                Math.floor(node.duration || 0),
              );
              flushWatch(dropId);
            }
          }}
          onPlaying={() => {
            setReady(true);
            setBuffering(false);
          }}
          onWaiting={() => setBuffering(true)}
          onCanPlay={() => setBuffering(false)}
          onEnded={(event) => {
            releaseEar(event.currentTarget);
            if (dropId) flushWatch(dropId);
            onEnded?.();
          }}
          onError={() => {
            if (
              onRefresh &&
              !askedRefresh.current &&
              tokenExpiresAt(activeUrl) !== null
            ) {
              askedRefresh.current = true;
              onRefresh();
            }
            setFailed(true);
            setReady(false);
          }}
        />
      </div>

      {!failed && (!ready || buffering) ? (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <span className="size-8 animate-spin rounded-full border-[2.5px] border-[var(--accent)] border-t-transparent" />
        </div>
      ) : null}

      {failed ? (
        <div className="absolute inset-0 flex flex-col items-center justify-center px-6 text-center">
          <span className="text-[15px] font-semibold text-white/75">
            {tr("This clip will not play here.")}
          </span>
          <button
            type="button"
            onClick={() => {
              setFailed(false);
              if (onRefresh && tokenExpiresAt(activeUrl) !== null) onRefresh();
              own.current?.load();
              play();
            }}
            className="mt-3 rounded-full bg-white/15 px-4 py-2 text-[13px] font-bold text-white transition hover:bg-white/25"
          >
            {tr("Try again")}
          </button>
        </div>
      ) : null}

      {mark ? (
        <div className="pointer-events-none absolute inset-0">
          <div
            className={cn(
              "absolute top-1/2 -translate-x-1/2 -translate-y-1/2",
              mark === 1 ? "left-[77.5%]" : "left-[22.5%]",
            )}
          >
            <span className="relative flex size-[74px] animate-skip-mark items-center justify-center rounded-full bg-black/40 text-white">
              {mark === 1 ? (
                <RotateCw className="size-[42px]" strokeWidth={1.75} aria-hidden />
              ) : (
                <RotateCcw className="size-[42px]" strokeWidth={1.75} aria-hidden />
              )}
              <span className="absolute text-[13px] font-semibold leading-none tabular-nums">
                10
              </span>
            </span>
          </div>
        </div>
      ) : null}

      {!locked && shown && !failed ? (
        <div className="absolute inset-0 flex flex-col bg-gradient-to-t from-black/75 via-black/15 to-transparent">
          <div className="flex flex-1 items-center justify-center gap-4">
            {previous ? (
              <button
                type="button"
                onClick={previous}
                aria-label={tr("Previous")} title={tr("Previous")}
                className="flex size-11 items-center justify-center rounded-full text-white transition hover:bg-white/15"
              >
                <SkipBack className="size-7 fill-current" aria-hidden />
              </button>
            ) : null}
            <button
              type="button"
              onClick={togglePlay}
              aria-label={playing ? "Pause" : "Play"} title={playing ? "Pause" : "Play"}
              className="flex size-14 items-center justify-center rounded-full text-white transition hover:bg-white/15"
            >
              {playing ? (
                <Pause className="size-10 fill-current" aria-hidden />
              ) : (
                <Play className="size-10 fill-current" aria-hidden />
              )}
            </button>
            {next ? (
              <button
                type="button"
                onClick={next}
                aria-label={tr("Next")} title={tr("Next")}
                className="flex size-11 items-center justify-center rounded-full text-white transition hover:bg-white/15"
              >
                <SkipForward className="size-7 fill-current" aria-hidden />
              </button>
            ) : null}
          </div>

          <div className="px-2.5 pb-2">
            <input
              type="range"
              min={0}
              max={Math.max(1, total)}
              step={0.1}
              value={Math.min(shownAt, total || 1)}
              disabled={total <= 0}
              aria-label={tr("Seek")} title={tr("Seek")}
              style={
                {
                  "--seek": `${pct}%`,
                  "--range-rest": "rgb(255 255 255 / 0.32)",
                } as CSSProperties
              }
              onPointerDown={() => {
                if (linger.current !== null)
                  window.clearTimeout(linger.current);
                linger.current = null;
              }}
              onChange={(event) => {
                const next = Number(event.target.value);
                setScrub(next);
                if (Math.abs(next - previewAt.current) >= 0.4) {
                  previewAt.current = next;
                  const node = own.current;
                  if (node) {
                    try {
                      node.currentTime = next;
                    } catch {
                      return;
                    }
                  }
                }
              }}
              onPointerUp={(event) => {
                const next = Number(event.currentTarget.value);
                setScrub(null);
                previewAt.current = -1;
                const node = own.current;
                if (node) {
                  try {
                    node.currentTime = next;
                  } catch {
                    return;
                  }
                }
                arm();
              }}
              className="range-line h-5 w-full"
            />
            <div className="flex items-center gap-0.5">
              <span className="num ps-1 text-[12px] font-semibold tabular-nums">
                {clockText(shownAt)} / {clockText(total)}
              </span>
              <span className="flex-1" />
              <button
                type="button"
                onClick={() => {
                  setShown(true);
                  toggleSound();
                }}
                aria-label={muted ? "Unmute" : "Mute"} title={muted ? "Unmute" : "Mute"}
                className="flex size-9 items-center justify-center rounded-full text-white transition hover:bg-white/15"
              >
                {muted ? (
                  <VolumeX className="size-[19px]" aria-hidden />
                ) : (
                  <Volume2 className="size-[19px]" aria-hidden />
                )}
              </button>
              <button
                type="button"
                onClick={() => {
                  setShown(true);
                  setSheet("root");
                }}
                aria-label={tr("Settings")} title={tr("Settings")}
                className="flex size-9 items-center justify-center rounded-full text-white transition hover:bg-white/15"
              >
                <SettingsIcon className="size-[19px]" aria-hidden />
              </button>
              <button
                type="button"
                onClick={() => {
                  setShown(true);
                  onTheater?.();
                }}
                aria-label={tr("Theater mode")} title={tr("Theater mode")}
                className="flex size-9 items-center justify-center rounded-full text-white transition hover:bg-white/15"
              >
                <RectangleHorizontal className="size-[19px]" aria-hidden />
              </button>
              <button
                type="button"
                onClick={() => {
                  setShown(true);
                  setFullscreen((value) => !value);
                }}
                aria-label={fullscreen ? "Exit fullscreen" : "Fullscreen"} title={fullscreen ? "Exit fullscreen" : "Fullscreen"}
                className="flex size-9 items-center justify-center rounded-full text-white transition hover:bg-white/15"
              >
                {fullscreen ? (
                  <Minimize className="size-[19px]" aria-hidden />
                ) : (
                  <Maximize className="size-[19px]" aria-hidden />
                )}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {locked ? (
        <div className="absolute inset-0">
          <div className="absolute right-2 top-2">
            <button
              type="button"
              onClick={() => {
                if (asking) {
                  setAsking(false);
                  setLocked(false);
                  if (forgetAsk.current !== null)
                    window.clearTimeout(forgetAsk.current);
                  forgetAsk.current = null;
                  return;
                }
                setAsking(true);
                if (forgetAsk.current !== null)
                  window.clearTimeout(forgetAsk.current);
                forgetAsk.current = window.setTimeout(
                  () => setAsking(false),
                  4000,
                );
              }}
              aria-label={tr("Unlock")} title={tr("Unlock")}
              className="flex size-11 items-center justify-center rounded-full bg-black/45 text-white"
            >
              <Lock className="size-5" aria-hidden />
            </button>
          </div>
          {asking ? (
            <button
              type="button"
              onClick={() => {
                setAsking(false);
                setLocked(false);
                if (forgetAsk.current !== null)
                  window.clearTimeout(forgetAsk.current);
                forgetAsk.current = null;
              }}
              aria-label={tr("Unlock")} title={tr("Unlock")}
              className="absolute left-1/2 top-1/2 flex size-16 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-black/55 text-white"
            >
              <Lock className="size-7" aria-hidden />
            </button>
          ) : null}
        </div>
      ) : null}

      {sheet ? (
        <>
          <button
            type="button"
            className="absolute inset-0 z-10"
            onClick={() => setSheet(null)}
            aria-label={tr("Close settings")} title={tr("Close settings")}
          />
          <div className="absolute bottom-14 right-2 z-20 w-[min(268px,calc(100%-16px))] overflow-hidden rounded-[10px] bg-[rgb(28_28_28/0.96)] py-1.5 text-white shadow-[0_6px_24px_rgb(0_0_0/0.45)] backdrop-blur">
            {sheet !== "root" ? (
              <button
                type="button"
                onClick={() => setSheet("root")}
                className="flex w-full items-center gap-2 px-2.5 py-2 text-left text-[13px] font-medium text-white/70 transition hover:bg-white/10 hover:text-white"
              >
                <ChevronLeft className="size-4" aria-hidden />
                {sheet === "speed" ? "Playback speed" : "Quality"}
              </button>
            ) : null}
            {sheet === "root" ? (
              <>
                <MenuRow
                  title={tr("Playback speed")}
                  value={rate === 1 ? "Normal" : `${rate}×`}
                  onClick={() => setSheet("speed")}
                />
                <MenuRow
                  title={tr("Quality")}
                  value={qualityText}
                  onClick={
                    tiers.length > 1 ? () => setSheet("quality") : undefined
                  }
                />
                <MenuRow
                  title={tr("Lock screen")}
                  onClick={() => {
                    setLocked(true);
                    setSheet(null);
                  }}
                />
              </>
            ) : sheet === "speed" ? (
              RATES.map((value) => (
                <MenuRow
                  key={value}
                  title={value === 1 ? "Normal" : `${value}×`}
                  onClick={() => chooseRate(value)}
                  selected={rate === value}
                />
              ))
            ) : (
              tiers.map((tier) => (
                <MenuRow
                  key={`${tier.kind}-${tier.height ?? 0}`}
                  title={qualityLabel(tier)}
                  value={tier.bytes ? mediaSize(tier.bytes) : undefined}
                  onClick={() => chooseTier(tier)}
                  selected={tier.url === activeUrl}
                />
              ))
            )}
          </div>
        </>
      ) : null}
    </div>
  );
}

function MenuRow({
  title,
  value,
  onClick,
  selected,
}: {
  title: string;
  value?: string;
  onClick?: () => void;
  selected?: boolean;
}) {
  const body = (
    <>
      <span className="flex-1 truncate">{title}</span>
      {value ? (
        <span className="text-[12.5px] text-white/55">{value}</span>
      ) : null}
      {selected ? (
        <Check className="size-4 text-accent" aria-hidden />
      ) : onClick ? (
        <span className="size-4" aria-hidden />
      ) : null}
    </>
  );
  if (!onClick) {
    return (
      <span className="flex w-full items-center gap-2 px-3 py-2 text-[13.5px]">
        {body}
      </span>
    );
  }
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex w-full items-center gap-2 px-3 py-2 text-left text-[13.5px] transition hover:bg-white/10"
    >
      {body}
    </button>
  );
}
