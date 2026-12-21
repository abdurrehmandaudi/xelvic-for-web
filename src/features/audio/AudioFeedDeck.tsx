import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Bookmark,
  Gauge,
  ListMusic,
  ListVideo,
  LoaderCircle,
  MessageCircle,
  Music2,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Share2,
  SkipBack,
  SkipForward,
  Timer,
  Volume2,
  VolumeX,
  RotateCw
} from "lucide-react";
import { AuthedImage } from "@/components/media/Media";
import { Avatar } from "@/components/ui/Avatar";
import { CommentsModal } from "@/features/drops/CommentsModal";
import { KeepButton } from "@/features/drops/KeepButton";
import { cn } from "@/utils/cn";
import { ago, duration } from "@/utils/format";
import { audioService } from "@/services/audio.service";
import { dropsService } from "@/services/drops.service";
import { useAuth } from "@/hooks/useAuth";
import { usePlayer } from "@/hooks/usePlayer";
import { useToast } from "@/hooks/useToast";
import { useSaved } from "@/hooks/useSaved";
import { savedKindOfSound } from "@/store/saved";
import { coverTone, seedOf, waveShape } from "./parts";
import { RowLike, rowQueue, rowTrack } from "./rows";
import type { AudioRow, Drop, Track, UserCard } from "@/types/api";
import { tr } from "@/i18n/live";

function DeckArt({ row }: { row: AudioRow }) {
  const src = row.cover?.content_url || row.cover?.thumbnail_url;
  if (src) {
    return (
      <AuthedImage src={src} alt="" className="absolute inset-0 size-full" quiet />
    );
  }
  return (
    <span
      className="absolute inset-0 flex items-center justify-center text-white"
      style={{ backgroundColor: coverTone(seedOf(row.seed)) }}
    >
      <Music2 className="size-14" aria-hidden />
    </span>
  );
}

function DeckAge({ row, live }: { row: AudioRow; live: boolean }) {
  const detail = useQuery({
    queryKey: ["drop-age", String(row.id)],
    queryFn: () => dropsService.detail<{ drop: Drop }>("drops", String(row.id)),
    enabled: live && row.source === "drop",
    staleTime: 5 * 60_000,
    retry: false,
  });
  const at = detail.data?.drop?.created_at;
  if (!at) return null;
  return (
    <p className="mt-1 text-[12.5px] text-white/65 [text-shadow:0_1px_8px_rgb(0_0_0_/_0.45)]">
      {ago(at)}
    </p>
  );
}

function DeckMute() {
  const player = usePlayer();
  const muted = player.volume <= 0.001;
  return (
    <div className="group/vol flex h-10 items-center rounded-full bg-[color-mix(in_srgb,var(--page)_40%,transparent)] text-ink backdrop-blur-md transition-colors duration-150 hover:bg-[color-mix(in_srgb,var(--page)_75%,transparent)]">
      <button
        type="button"
        onClick={() => player.setVolume(muted ? 0.9 : 0)}
        title={muted ? "Unmute" : "Mute"}
        aria-label={muted ? "Unmute" : "Mute"}
        aria-pressed={muted}
        className="flex size-10 shrink-0 items-center justify-center rounded-full transition-colors duration-150 hover:text-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
      >
        {muted ? (
          <VolumeX className="size-5" aria-hidden />
        ) : (
          <Volume2 className="size-5" aria-hidden />
        )}
      </button>
      <div className="pointer-events-none flex h-10 w-0 items-center overflow-hidden opacity-0 transition-[width,opacity] duration-200 group-hover/vol:pointer-events-auto group-hover/vol:w-28 group-hover/vol:pr-3 group-hover/vol:opacity-100 group-focus-within/vol:pointer-events-auto group-focus-within/vol:w-28 group-focus-within/vol:pr-3 group-focus-within/vol:opacity-100">
        <input
          type="range"
          min={0}
          max={1}
          step={0.01}
          value={player.volume}
          onChange={(event) => player.setVolume(Number(event.target.value))}
          aria-label={tr("Volume")}
          title={tr("Sound level")}
          className="range-theme h-1 w-24 rounded-full"
          style={{
            background: `linear-gradient(to right, var(--accent) ${Math.round(player.volume * 100)}%, color-mix(in srgb, var(--ink) 14%, transparent) ${Math.round(player.volume * 100)}%)`,
          }}
        />
      </div>
    </div>
  );
}

function DeckSave({ row }: { row: AudioRow }) {
  const { has, toggle } = useSaved();
  const track = rowTrack(row);
  const kind = savedKindOfSound(track);
  const saved = has(kind, String(track.id));
  return (
    <button
      type="button"
      onClick={() => void toggle(kind, String(track.id))}
      title={saved ? "Saved" : "Save"}
      aria-label={saved ? "Remove from saved" : "Save"}
      aria-pressed={saved}
      className={cn(
        "flex size-10 items-center justify-center rounded-full bg-[color-mix(in_srgb,var(--page)_40%,transparent)] backdrop-blur-md transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40",
        saved ? "text-accent" : "text-ink hover:text-accent",
      )}
    >
      <Bookmark
        className={cn("size-[18px]", saved && "fill-current")}
        aria-hidden
      />
    </button>
  );
}

function WaveSeek({
  seed,
  progress,
  live,
  playing,
  onSeek,
}: {
  seed: number;
  progress: number;
  live: boolean;
  playing: boolean;
  onSeek: (ratio: number) => void;
}) {
  const bars = useMemo(() => waveShape(seed, 50), [seed]);
  const box = useRef<HTMLDivElement>(null);
  const ratioAt = (clientX: number) => {
    const rect = box.current?.getBoundingClientRect();
    if (!rect || !rect.width) return 0;
    return Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
  };
  const ratio = Math.min(1, Math.max(0, progress));
  return (
    <div
      ref={box}
      role="slider"
      aria-label={tr("Seek")}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(ratio * 100)}
      tabIndex={live ? 0 : -1}
      onPointerDown={
        live
          ? (event) => {
              event.currentTarget.setPointerCapture(event.pointerId);
              onSeek(ratioAt(event.clientX));
            }
          : undefined
      }
      onPointerMove={
        live
          ? (event) => {
              if (event.buttons === 1) onSeek(ratioAt(event.clientX));
            }
          : undefined
      }
      onKeyDown={
        live
          ? (event) => {
              if (event.key === "ArrowLeft") {
                event.preventDefault();
                onSeek(Math.max(0, ratio - 0.05));
              }
              if (event.key === "ArrowRight") {
                event.preventDefault();
                onSeek(Math.min(1, ratio + 0.05));
              }
            }
          : undefined
      }
      className={cn(
        "relative flex h-11 w-full touch-none items-center gap-[2px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40",
        live ? "cursor-pointer" : "cursor-default",
      )}
    >
      {bars.map((height, index) => (
        <span
          key={index}
          className={cn(
            "min-w-0 flex-1 origin-bottom rounded-full transition-colors duration-150",
            index / bars.length < ratio
              ? "bg-accent"
              : "bg-[color-mix(in_srgb,var(--ink)_18%,transparent)]",
          )}
          style={{
            height: `${Math.round(10 + (height / 100) * 28)}px`,
            ...(playing
              ? {
                  animation: `xelvic-wave-pulse ${700 + (index % 5) * 90}ms ease-in-out ${(index % 7) * 45}ms infinite`,
                }
              : {}),
          }}
        />
      ))}
      <span
        className="pointer-events-none absolute inset-y-1 w-[2px] -translate-x-1/2 rounded-full bg-accent"
        style={{ left: `${ratio * 100}%` }}
      />
    </div>
  );
}

function DeckAction({
  icon,
  label,
  on,
  onClick,
  disabled,
  title,
}: {
  icon: ReactNode;
  label: string;
  on?: boolean;
  onClick?: () => void;
  disabled?: boolean;
  title?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={title ?? label}
      aria-label={title ?? label}
      className="flex w-10 flex-col items-center gap-1 text-dim transition-colors duration-150 hover:text-ink disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
    >
      <span className="flex h-[34px] items-center justify-center">{icon}</span>
      <span
        className={cn(
          "text-[10px] font-medium tabular-nums",
          on && "text-accent",
        )}
      >
        {label}
      </span>
    </button>
  );
}

export function AudioFeedDeck({
  rows,
  start,
  next,
  hasMore,
  onShare,
  onAddToPlaylist,
  onShowPlayer,
}: {
  rows: AudioRow[];
  start: number;
  next?: string;
  hasMore?: boolean;
  onShare?: (track: Track) => void;
  onAddToPlaylist?: (track: Track) => void;
  onShowPlayer?: () => void;
}) {
  const player = usePlayer();
  const { user } = useAuth();
  const { toast } = useToast();
  const [deck, setDeck] = useState<AudioRow[]>(rows);
  const [at, setAt] = useState(start);
  const [cursor, setCursor] = useState(next ?? "");
  const [more, setMore] = useState(Boolean(hasMore));
  const [commentDrop, setCommentDrop] = useState<Drop | null>(null);
  const [commentBusy, setCommentBusy] = useState<string | null>(null);
  const [timerMin, setTimerMin] = useState(0);
  const timerRef = useRef<number | null>(null);
  const playingRef = useRef(false);
  const scroller = useRef<HTMLDivElement>(null);
  const atRef = useRef(start);
  const deckRef = useRef(deck);
  const syncing = useRef(false);
  const syncTarget = useRef(-1);
  const syncTimer = useRef<number | null>(null);
  const wheelAccum = useRef(0);
  const wheelLast = useRef(0);
  const fetching = useRef(false);
  const started = useRef(false);
  const play = player.play;
  const currentId = player.current?.id;
  const currentKind = player.current?.kind;

  useEffect(() => {
    deckRef.current = deck;
  }, [deck]);

  useEffect(() => {
    playingRef.current = player.playing;
  }, [player.playing]);

  useEffect(
    () => () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
      if (syncTimer.current) window.clearTimeout(syncTimer.current);
    },
    [],
  );

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    requestAnimationFrame(() => {
      const el = scroller.current;
      if (el) el.scrollTop = Math.max(0, start) * el.clientHeight;
    });
    const row = rows[start];
    if (row) play(rowTrack(row), rows.map(rowTrack));
  }, [rows, start, play]);

  useEffect(() => {
    if (!currentId) return;
    const index = deckRef.current.findIndex(
      (row) => String(row.id) === String(currentId),
    );
    if (index < 0 || index === atRef.current) return;
    beginSync(index);
    atRef.current = index;
    setAt(index);
    const el = scroller.current;
    if (el) {
      el.scrollTo({ top: index * el.clientHeight, behavior: "smooth" });
    }
  }, [currentId, currentKind]);

  function beginSync(target: number) {
    syncing.current = true;
    syncTarget.current = target;
    if (syncTimer.current) window.clearTimeout(syncTimer.current);
    syncTimer.current = window.setTimeout(() => {
      syncing.current = false;
      syncTarget.current = -1;
    }, 700);
  }

  function endSync() {
    if (syncTimer.current) window.clearTimeout(syncTimer.current);
    syncing.current = false;
    syncTarget.current = -1;
  }

  function cycleTimer() {
    const options = [0, 15, 30, 60];
    const next =
      options[(options.indexOf(timerMin) + 1) % options.length] ?? 0;
    setTimerMin(next);
    if (timerRef.current) window.clearTimeout(timerRef.current);
    if (next > 0) {
      timerRef.current = window.setTimeout(() => {
        if (playingRef.current) player.toggle();
        setTimerMin(0);
        toast({
          title: tr("Timer ended"),
          description: tr("Playback paused."),
          tone: "info",
        });
      }, next * 60_000);
    }
  }

  async function loadMore(index: number) {
    if (!more || fetching.current) return;
    if (index < deckRef.current.length - 2) return;
    fetching.current = true;
    try {
      const page = await audioService.feed({
        cursor: cursor || undefined,
        limit: 8,
      });
      const known = new Set(
        deckRef.current.map((row) => `${row.source ?? ""}:${row.id}`),
      );
      const added = (page.rows ?? []).filter(
        (row) => !known.has(`${row.source ?? ""}:${row.id}`),
      );
      if (added.length) {
        setDeck((list) => [...list, ...added]);
        setCursor(page.next ?? "");
        setMore(Boolean(page.has_more));
      } else {
        setMore(false);
      }
    } catch {
      setMore(false);
    } finally {
      fetching.current = false;
    }
  }

  function onScroll() {
    const el = scroller.current;
    if (!el || !el.clientHeight) return;
    const index = Math.min(
      deckRef.current.length - 1,
      Math.max(0, Math.round(el.scrollTop / el.clientHeight)),
    );
    if (syncing.current) {
      if (index === syncTarget.current) endSync();
      return;
    }
    if (index === atRef.current) return;
    atRef.current = index;
    setAt(index);
    const row = deckRef.current[index];
    if (row) player.play(rowTrack(row), rowQueue(deckRef.current));
    void loadMore(index);
  }

  const wheelTurn = useRef<(event: WheelEvent) => void>(() => {});
  wheelTurn.current = (event) => {
    if (Math.abs(event.deltaY) < 1) return;
    event.preventDefault();
    const now = Date.now();
    if (syncing.current) {
      wheelAccum.current = 0;
      wheelLast.current = now;
      return;
    }
    if (now - wheelLast.current > 160) wheelAccum.current = 0;
    wheelLast.current = now;
    wheelAccum.current += event.deltaY;
    if (Math.abs(wheelAccum.current) < 40) return;
    const direction = wheelAccum.current > 0 ? 1 : -1;
    wheelAccum.current = 0;
    scrollTo(atRef.current + direction);
  };

  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const onWheel = (event: WheelEvent) => wheelTurn.current(event);
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, []);

  function scrollTo(index: number) {
    const el = scroller.current;
    const target = Math.max(0, Math.min(deckRef.current.length - 1, index));
    if (!el) return;
    beginSync(target);
    atRef.current = target;
    setAt(target);
    el.scrollTo({ top: target * el.clientHeight, behavior: "smooth" });
    const row = deckRef.current[target];
    if (row) player.play(rowTrack(row), rowQueue(deckRef.current));
    void loadMore(target);
  }

  async function comments(row: AudioRow) {
    if (commentBusy) return;
    setCommentBusy(String(row.id));
    try {
      const answer = await dropsService.detail<{ drop: Drop }>(
        "drops",
        row.id,
      );
      if (answer.drop) setCommentDrop(answer.drop);
    } catch (error) {
      toast({
        title: tr("Could not open the comments"),
        description: error instanceof Error ? error.message : "Try again.",
        tone: "error",
      });
    } finally {
      setCommentBusy(null);
    }
  }

  return (
    <div className="flex h-full min-h-0 flex-col text-ink">
      <div
        ref={scroller}
        onScroll={onScroll}
        className="no-scrollbar h-full flex-1 snap-y snap-mandatory scroll-smooth overflow-y-auto overscroll-contain"
      >
        {deck.map((row, index) => {
          const track = rowTrack(row);
          const live =
            Boolean(currentId) &&
            String(currentId) === String(track.id) &&
            (currentKind ?? "") === (track.kind ?? "");
          const playing = live && player.playing;
          const total = live
            ? player.duration || track.seconds || 0
            : track.seconds || row.duration || 0;
          const progress =
            live && total > 0 ? Math.min(1, Math.max(0, player.time / total)) : 0;
          const authorId = row.artist_id ? String(row.artist_id) : "";
          const authorCard: UserCard | null =
            row.source === "drop" && authorId && authorId !== String(user?.id ?? "")
              ? {
                  id: authorId,
                  username: row.artist_slug ?? "",
                  name: row.artist ?? "",
                  avatar: row.artist_avatar ?? null,
                  initials: (row.artist ?? "?").slice(0, 1).toUpperCase(),
                }
              : null;
          return (
            <section
              key={`${row.source ?? ""}-${row.id}-${index}`}
              className="relative flex h-full snap-start flex-col overflow-hidden bg-page"
            >
              <div className="relative min-h-0 flex-1 overflow-hidden">
                <span
                  className="absolute inset-0 block bg-gradient-to-b from-card to-page"
                  aria-hidden
                >
                  <span className="absolute inset-0 block opacity-80">
                    <DeckArt row={row} />
                  </span>
                  <span className="absolute inset-0 bg-gradient-to-b from-black/20 via-transparent to-black/35" />
                </span>

                <div className="absolute inset-x-0 top-1/2 z-10 -translate-y-1/2 px-5 text-center">
                  <span
                    aria-hidden
                    className="pointer-events-none absolute -inset-x-2 -inset-y-12 -z-10 bg-[color-mix(in_srgb,var(--page)_20%,transparent)] backdrop-blur-md [mask-image:radial-gradient(ellipse_at_center,black_10%,transparent_74%)] [-webkit-mask-image:radial-gradient(ellipse_at_center,black_28%,transparent_74%)]"
                  />
                  <h2 className="line-clamp-2 text-[26px] font-bold leading-[1.12] text-white">
                    {track.title}
                  </h2>
                  <div className="mt-3 flex flex-wrap items-center justify-center gap-2 text-white">
                    <Avatar
                      name={row.artist || "Wave"}
                      src={row.artist_avatar ?? undefined}
                      size={26}
                    />
                    <span className="min-w-0 truncate text-[12.5px] font-medium [text-shadow:0_1px_8px_rgb(0_0_0_/_0.45)]">
                      @{row.artist_slug || row.artist}
                    </span>
                    {index === at && authorCard ? (
                      <KeepButton
                        author={authorCard}
                        className="ml-1 [text-shadow:none]"
                      />
                    ) : null}
                  </div>
                  <DeckAge row={row} live={index === at} />
                </div>

                <div className="absolute inset-x-0 bottom-3 z-10 flex items-end justify-between px-4">
                  <DeckMute />
                  <div className="flex flex-col items-center gap-2">
                    <DeckSave row={row} />
                    <button
                      type="button"
                      onClick={() => onAddToPlaylist?.(track)}
                      title={tr("Add to a playlist")}
                      aria-label={tr("Add to a playlist")}
                      className="flex size-10 items-center justify-center rounded-full bg-[color-mix(in_srgb,var(--page)_40%,transparent)] text-ink backdrop-blur-md transition-colors duration-150 hover:text-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
                    >
                      <Plus className="size-5" aria-hidden />
                    </button>
                    <button
                      type="button"
                      onClick={onShowPlayer}
                      title={tr("Open the queue")}
                      aria-label={tr("Open the queue")}
                      className="flex size-10 items-center justify-center rounded-full bg-[color-mix(in_srgb,var(--page)_40%,transparent)] text-ink backdrop-blur-md transition-colors duration-150 hover:text-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
                    >
                      <ListMusic className="size-[18px]" aria-hidden />
                    </button>
                  </div>
                </div>
              </div>

              <div className="relative z-10 shrink-0 bg-page px-4 pb-[calc(8px+env(safe-area-inset-bottom,0px))] pt-3">
                <WaveSeek
                  seed={seedOf(row.seed)}
                  progress={progress}
                  live={live}
                  playing={playing}
                  onSeek={(ratio) =>
                    player.seek(ratio * (player.duration || track.seconds || 0))
                  }
                />
                <div className="flex items-center justify-between text-[10.5px] tabular-nums text-dim">
                  <span>{duration(live ? player.time : 0)}</span>
                  <span>{duration(total)}</span>
                </div>

                <div className="mt-1 flex items-center justify-between px-1">
                  <button
                    type="button"
                    onClick={() => scrollTo(index - 1)}
                    disabled={index === 0}
                    aria-label={tr("Previous")} title={tr("Previous")}
                    className="flex size-10 items-center justify-center rounded-full text-ink transition-colors border hover:border-accent duration-150 hover:text-accent disabled:opacity-30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
                  >
                    <SkipBack className="size-5 fill-current" aria-hidden />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (!live) return;
                      player.seek(Math.max(0, player.time - 10));
                    }}
                    aria-label={tr("Back 10 seconds")} title={tr("Back 10 seconds")}
                    className="relative flex size-10 items-center justify-center rounded-full text-ink transition-colors duration-150 hover:text-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
                  >
                    <RotateCcw className="size-6" aria-hidden />
                    <span className="pointer-events-none absolute text-[8px] font-bold">
                      10
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (live) player.toggle();
                      else player.play(track, rowQueue(deckRef.current));
                    }}
                    aria-label={playing ? "Pause" : "Play"} title={playing ? "Pause" : "Play"}
                    className="flex size-[55px] shrink-0 items-center justify-center rounded-full bg-accent text-page focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
                  >
                    {live && player.loading ? (
                      <span className="size-6 animate-spin rounded-full border-2 border-[color-mix(in_srgb,var(--page)_35%,transparent)] border-t-[var(--page)]" />
                    ) : playing ? (
                      <Pause className="size-6 fill-current" aria-hidden />
                    ) : (
                      <Play className="ml-1 size-6 fill-current" aria-hidden />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (!live) return;
                      const limit = player.duration || track.seconds || 0;
                      player.seek(Math.min(limit, player.time + 10));
                    }}
                    aria-label={tr("Forward 10 seconds")} title={tr("Forward 10 seconds")}
                    className="relative flex size-10 items-center justify-center rounded-full text-ink transition-colors duration-150 hover:text-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
                  >
                    <RotateCw className="size-6" aria-hidden />
                    <span className="pointer-events-none absolute text-[8px] font-bold">
                      10
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => scrollTo(index + 1)}
                    disabled={index === deck.length - 1 && !more}
                    aria-label={tr("Next")} title={tr("Next")}
                    className="flex size-10 items-center justify-center border rounded-full text-ink hover:border-accent transition-colors duration-150 hover:text-accent disabled:opacity-30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
                  >
                    <SkipForward className="size-5 fill-current" aria-hidden />
                  </button>
                </div>

                <div className="my-2.5 h-px bg-line" />

                <div className="flex items-start justify-between px-0.5">
                  <DeckAction
                    icon={<RotateCcw className="size-[20px]" aria-hidden />}
                    label="Replay"
                    title={tr("Replay from the start")}
                    onClick={() => {
                      if (live) player.replay();
                      else player.play(track, rowQueue(deckRef.current));
                    }}
                  />
                  <div className="flex w-10 flex-col items-center gap-1" title={tr("Felt")}>
                    <span className="flex h-[34px] items-center justify-center">
                      <RowLike
                        key={`${row.id}-${index}`}
                        id={row.id}
                        liked={row.liked}
                        drop={row.source === "drop"}
                        size="md"
                      />
                    </span>
                    <span className="text-[10px] font-medium text-dim">
                      {tr("Felt")}
                    </span>
                  </div>
                  <div className="flex w-10 flex-col items-center gap-1">
                    <button
                      type="button"
                      onClick={() => void comments(row)}
                      disabled={
                        row.source !== "drop" || commentBusy === String(row.id)
                      }
                      aria-label={tr("Comments")}
                      title={tr("Comments")}
                      className="flex size-[34px] items-center justify-center rounded-full text-dim transition-colors duration-150 hover:text-ink disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
                    >
                      {commentBusy === String(row.id) ? (
                        <LoaderCircle className="size-[20px] animate-spin" aria-hidden />
                      ) : (
                        <MessageCircle className="size-[20px]" aria-hidden />
                      )}
                    </button>
                    <span className="text-[10px] font-medium text-dim">
                      {tr("Comment")}
                    </span>
                  </div>
                  <DeckAction
                    icon={<Share2 className="size-[20px]" aria-hidden />}
                    label="Share"
                    title={tr("Share")}
                    onClick={() => onShare?.(track)}
                  />
                  <DeckAction
                    icon={<Gauge className="size-[20px]" aria-hidden />}
                    label={`${player.speed}×`}
                    title={tr("Playback speed")}
                    on
                    onClick={player.cycleSpeed}
                  />
                  <DeckAction
                    icon={<Timer className="size-[20px]" aria-hidden />}
                    label={timerMin ? `${timerMin}m` : "Timer"}
                    title={tr("Sleep timer")}
                    on={timerMin > 0}
                    onClick={cycleTimer}
                  />
                  <DeckAction
                    icon={<ListVideo className="size-[20px]" aria-hidden />}
                    label="Auto"
                    title={tr("Auto next")}
                    on={player.autoNext}
                    onClick={player.toggleAutoNext}
                  />
                </div>

                {index === deck.length - 1 && !more ? (
                  <p className="mt-2 text-center text-[11.5px] text-dim">
                    {tr("That is the whole deal for now.")}
                  </p>
                ) : index === 0 && at === 0 && deck.length > 1 ? (
                  <p className="mt-2 text-center text-[11.5px] text-dim">
                    {tr("Swipe up for the next one")}
                  </p>
                ) : null}
              </div>
            </section>
          );
        })}
      </div>

      {commentDrop ? (
        <CommentsModal
          drop={commentDrop}
          open
          onClose={() => setCommentDrop(null)}
        />
      ) : null}
    </div>
  );
}