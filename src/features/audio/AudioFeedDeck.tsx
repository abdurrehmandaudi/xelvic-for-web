import { useEffect, useRef, useState } from "react";
import {
  ListVideo,
  LoaderCircle,
  MessageCircle,
  Music2,
  Pause,
  Play,
  Repeat,
  SkipBack,
  SkipForward,
} from "lucide-react";
import { AuthedImage } from "@/components/media/Media";
import { CommentsModal } from "@/features/drops/CommentsModal";
import { cn } from "@/utils/cn";
import { duration } from "@/utils/format";
import { audioService } from "@/services/audio.service";
import { dropsService } from "@/services/drops.service";
import { usePlayer } from "@/hooks/usePlayer";
import { useToast } from "@/hooks/useToast";
import { coverTone, seedOf } from "./parts";
import { RowLike, rowQueue, rowTrack } from "./rows";
import type { AudioRow, Drop } from "@/types/api";

function DeckArt({ row }: { row: AudioRow }) {
  const src = row.cover?.thumbnail_url || row.cover?.content_url;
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

function Scrubber({
  progress,
  live,
  onSeek,
}: {
  progress: number;
  live: boolean;
  onSeek: (ratio: number) => void;
}) {
  const bar = useRef<HTMLDivElement>(null);
  const ratioAt = (clientX: number) => {
    const rect = bar.current?.getBoundingClientRect();
    if (!rect || !rect.width) return 0;
    return Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
  };
  const ratio = Math.min(1, Math.max(0, progress));
  return (
    <div
      ref={bar}
      role="slider"
      aria-label="Seek"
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
        "relative h-6 w-full touch-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40",
        live ? "cursor-pointer" : "cursor-default",
      )}
    >
      <span className="absolute inset-x-0 top-1/2 h-1 -translate-y-1/2 rounded-full bg-[color-mix(in_srgb,var(--ink)_14%,transparent)]" />
      <span
        className="absolute left-0 top-1/2 h-1 -translate-y-1/2 rounded-full bg-accent"
        style={{ width: `${ratio * 100}%` }}
      />
      <span
        className="absolute top-1/2 size-3 -translate-y-1/2 rounded-full border-2 border-page bg-accent"
        style={{ left: `calc(${ratio * 100}% - 6px)` }}
      />
    </div>
  );
}

function Chip({
  icon,
  label,
  lit,
  onClick,
  disabled,
}: {
  icon?: React.ReactNode;
  label: string;
  lit?: boolean;
  onClick?: () => void;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={cn(
        "flex h-[34px] items-center gap-1.5 rounded-full border px-3 text-[12px] font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40",
        lit
          ? "border-[color-mix(in_srgb,var(--accent)_30%,transparent)] bg-[color-mix(in_srgb,var(--accent)_14%,transparent)] text-accent"
          : "border-[color-mix(in_srgb,var(--ink)_8%,transparent)] bg-[color-mix(in_srgb,var(--ink)_6%,transparent)] text-ink",
        disabled && "opacity-35",
      )}
    >
      {icon}
      {label}
    </button>
  );
}

export function AudioFeedDeck({
  rows,
  start,
  next,
  hasMore,
}: {
  rows: AudioRow[];
  start: number;
  next?: string;
  hasMore?: boolean;
}) {
  const player = usePlayer();
  const { toast } = useToast();
  const [deck, setDeck] = useState<AudioRow[]>(rows);
  const [at, setAt] = useState(start);
  const [cursor, setCursor] = useState(next ?? "");
  const [more, setMore] = useState(Boolean(hasMore));
  const [commentDrop, setCommentDrop] = useState<Drop | null>(null);
  const [commentBusy, setCommentBusy] = useState<string | null>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const atRef = useRef(start);
  const deckRef = useRef(deck);
  const syncing = useRef(false);
  const fetching = useRef(false);
  const started = useRef(false);
  const play = player.play;
  const currentId = player.current?.id;
  const currentKind = player.current?.kind;

  useEffect(() => {
    deckRef.current = deck;
  }, [deck]);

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
    syncing.current = true;
    atRef.current = index;
    setAt(index);
    const el = scroller.current;
    if (el) {
      el.scrollTo({ top: index * el.clientHeight, behavior: "smooth" });
    }
    window.setTimeout(() => {
      syncing.current = false;
    }, 480);
  }, [currentId, currentKind]);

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
    if (index === atRef.current) return;
    atRef.current = index;
    setAt(index);
    if (syncing.current) return;
    const row = deckRef.current[index];
    if (row) player.play(rowTrack(row), rowQueue(deckRef.current));
    void loadMore(index);
  }

  function scrollTo(index: number) {
    const el = scroller.current;
    const target = Math.max(0, Math.min(deckRef.current.length - 1, index));
    if (!el) return;
    atRef.current = target;
    setAt(target);
    el.scrollTo({ top: target * el.clientHeight, behavior: "smooth" });
    const row = deckRef.current[target];
    if (row) player.play(rowTrack(row), rowQueue(deckRef.current));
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
        title: "Could not open the comments",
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
        className="no-scrollbar h-full flex-1 snap-y snap-mandatory overflow-y-auto overscroll-contain"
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
          const tint = `color-mix(in srgb, ${coverTone(seedOf(row.seed))} 20%, transparent)`;
          return (
            <section
              key={`${row.source ?? ""}-${row.id}-${index}`}
              className="flex h-full snap-start flex-col overflow-hidden px-4 pb-[calc(16px+env(safe-area-inset-bottom,0px))] pt-2"
            >
              <div className="flex min-h-0 flex-1 items-center justify-center">
                <div
                  className="relative aspect-square h-[min(100%,340px)] w-auto max-w-full overflow-hidden rounded-[28px] p-[7%]"
                  style={{ backgroundColor: tint }}
                >
                  <div className="relative size-full overflow-hidden rounded-[22px]">
                    <DeckArt row={row} />
                  </div>
                </div>
              </div>

              <div className="mx-auto mt-5 w-full max-w-[460px] shrink-0">
                <h2 className="line-clamp-2 text-[22px] font-semibold leading-[1.18] tracking-[-0.02em]">
                  {track.title}
                </h2>
                <p className="mt-1 truncate text-[13px] text-dim">
                  {track.kind === "podcast"
                    ? [track.title, track.artist].filter(Boolean).join(" · ")
                    : track.artist}
                </p>

                <div className="mt-3">
                  <Scrubber
                    progress={progress}
                    live={live}
                    onSeek={(ratio) =>
                      player.seek(ratio * (player.duration || track.seconds || 0))
                    }
                  />
                  <div className="flex items-center justify-between text-[11px] tabular-nums text-dim">
                    <span>{duration(live ? player.time : 0)}</span>
                    <span>{duration(total)}</span>
                  </div>
                </div>

                <div className="mt-3 flex items-center justify-center gap-3">
                  <div className="flex w-11 shrink-0 justify-center">
                    <RowLike
                      key={`${row.id}-${index}`}
                      id={row.id}
                      liked={row.liked}
                      drop={row.source === "drop"}
                      size="md"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => scrollTo(index - 1)}
                    disabled={index === 0}
                    aria-label="Previous"
                    className="flex size-[52px] shrink-0 items-center justify-center rounded-full bg-[color-mix(in_srgb,var(--ink)_8%,transparent)] text-ink transition-colors duration-150 hover:bg-[color-mix(in_srgb,var(--ink)_12%,transparent)] disabled:opacity-30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
                  >
                    <SkipBack className="size-6 fill-current" aria-hidden />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (live) player.toggle();
                      else player.play(track, rowQueue(deckRef.current));
                    }}
                    aria-label={playing ? "Pause" : "Play"}
                    className="flex size-[68px] shrink-0 items-center justify-center rounded-full bg-accent text-on-accent shadow-[0_0_18px_color-mix(in_srgb,var(--accent)_32%,transparent)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
                  >
                    {live && player.loading ? (
                      <span className="size-6 animate-spin rounded-full border-2 border-[color-mix(in_srgb,var(--on-accent)_30%,transparent)] border-t-[var(--on-accent)]" />
                    ) : playing ? (
                      <Pause className="size-7 fill-current" aria-hidden />
                    ) : (
                      <Play className="ml-1 size-7 fill-current" aria-hidden />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => scrollTo(index + 1)}
                    disabled={index === deck.length - 1 && !more}
                    aria-label="Next"
                    className="flex size-[52px] shrink-0 items-center justify-center rounded-full bg-[color-mix(in_srgb,var(--ink)_8%,transparent)] text-ink transition-colors duration-150 hover:bg-[color-mix(in_srgb,var(--ink)_12%,transparent)] disabled:opacity-30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
                  >
                    <SkipForward className="size-6 fill-current" aria-hidden />
                  </button>
                  <div className="flex w-11 shrink-0 justify-center">
                    {row.source === "drop" ? (
                      <button
                        type="button"
                        onClick={() => void comments(row)}
                        disabled={commentBusy === String(row.id)}
                        aria-label="Comments"
                        className="flex size-[34px] items-center justify-center rounded-full text-dim transition-colors duration-150 hover:text-ink disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
                      >
                        {commentBusy === String(row.id) ? (
                          <LoaderCircle className="size-[19px] animate-spin" aria-hidden />
                        ) : (
                          <MessageCircle className="size-[19px]" aria-hidden />
                        )}
                      </button>
                    ) : null}
                  </div>
                </div>

                <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
                  <Chip
                    icon={<Repeat className="size-[15px]" aria-hidden />}
                    label="Replay"
                    onClick={() => {
                      if (live) player.replay();
                      else player.play(track, rowQueue(deckRef.current));
                    }}
                  />
                  <Chip
                    label={`${player.speed}×`}
                    lit
                    onClick={player.cycleSpeed}
                  />
                  <Chip
                    icon={<ListVideo className="size-[15px]" aria-hidden />}
                    label="Auto next"
                    lit={player.autoNext}
                    onClick={player.toggleAutoNext}
                  />
                </div>

                {index === deck.length - 1 && !more ? (
                  <p className="mt-3 text-center text-[12px] text-dim">
                    That is the whole deal for now.
                  </p>
                ) : index === 0 && at === 0 && deck.length > 1 ? (
                  <p className="mt-3 text-center text-[12px] text-dim">
                    Swipe up for the next one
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