import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowUpRight,
  ChevronDown,
  Download,
  ListMusic,
  LoaderCircle,
  Pause,
  Play,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
  Trash2,
} from "lucide-react";
import { AuthedImage } from "@/components/media/Media";
import { cn } from "@/utils/cn";
import { duration } from "@/utils/format";
import { audioService } from "@/services/audio.service";
import { AudioFeedDeck } from "./AudioFeedDeck";
import {
  downloadKey,
  downloadTrack,
  removeDownload,
  trackOfDownload,
  type DownloadRow,
} from "./downloads";
import { useDownloads } from "@/hooks/useDownloads";
import { useToast } from "@/hooks/useToast";
import { usePlayer } from "@/hooks/usePlayer";
import {
  CoverArt,
  seedOf,
  trackLine,
  trackUnder,
  waveShape,
} from "./parts";
import {
  playlistLine,
  playlistWhose,
  RowLike,
  rowQueue,
  rowTrack,
} from "./rows";
import type { AudioRow, Playlist, Track } from "@/types/api";

export type AudioPanelChoice =
  | { kind: "player"; source?: string }
  | { kind: "drops"; rows: AudioRow[]; start: number; next?: string; hasMore?: boolean }
  | { kind: "downloads" }
  | { kind: "playlist"; playlist: Playlist };

function PanelCover({ row, size }: { row: AudioRow; size: number }) {
  const src = row.cover?.thumbnail_url || row.cover?.content_url;
  const radius = Math.round(size * 0.22);
  if (src) {
    return (
      <span
        className="block shrink-0 overflow-hidden"
        style={{ width: size, height: size, borderRadius: radius }}
      >
        <AuthedImage src={src} alt="" className="size-full" quiet />
      </span>
    );
  }
  return (
    <CoverArt
      seed={seedOf(row.seed)}
      podcast={row.kind === "podcast"}
      size={size}
      radius={radius}
    />
  );
}

function TrackCover({ track, size }: { track: Track; size: number }) {
  const src =
    track.cover?.thumbnail_url || track.cover?.content_url || track.cover_url;
  const radius = Math.round(size * 0.22);
  if (src) {
    return (
      <span
        className="block shrink-0 overflow-hidden"
        style={{ width: size, height: size, borderRadius: radius }}
      >
        <AuthedImage src={src} alt="" className="size-full" quiet />
      </span>
    );
  }
  return (
    <CoverArt
      seed={seedOf(track.seed)}
      podcast={track.kind === "podcast"}
      size={size}
      radius={radius}
    />
  );
}

function PanelHeading({ children }: { children: ReactNode }) {
  return (
    <h3 className="px-4 pb-2 pt-4 text-[13.5px] font-semibold tracking-[-0.01em]">
      {children}
    </h3>
  );
}

function PanelRow({ row, rows }: { row: AudioRow; rows: AudioRow[] }) {
  const player = usePlayer();
  const track = rowTrack(row);
  const on = player.current?.id === track.id;
  const playing = on && player.playing;
  return (
    <button
      type="button"
      onClick={() => {
        if (on) {
          player.toggle();
          return;
        }
        player.play(track, rowQueue(rows));
      }}
      className="flex w-full items-center gap-3 rounded-[12px] px-2 py-2 text-left transition-colors duration-150 hover:bg-[color-mix(in_srgb,var(--ink)_4%,transparent)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
    >
      <span className="relative block shrink-0">
        <PanelCover row={row} size={42} />
        <span
          className={cn(
            "absolute inset-0 flex items-center justify-center rounded-[9px] bg-[rgb(10_10_16_/_0.45)] transition-opacity duration-150",
            on ? "opacity-100" : "opacity-0",
          )}
        >
          {playing ? (
            <Pause className="size-3.5 fill-current text-white" aria-hidden />
          ) : (
            <Play className="ml-0.5 size-3.5 fill-current text-white" aria-hidden />
          )}
        </span>
      </span>
      <span className="min-w-0 flex-1">
        <span
          className={cn(
            "block truncate text-[12.5px] font-medium",
            on ? "text-accent" : "text-ink",
          )}
        >
          {row.title ?? row.name}
        </span>
        <span className="block truncate text-[11px] text-dim">{row.artist}</span>
      </span>
      <span className="shrink-0 text-[10.5px] tabular-nums text-dim">
        {duration(row.seconds ?? row.duration ?? 0)}
      </span>
    </button>
  );
}

function PlaylistArt({ playlist }: { playlist: Playlist }) {
  const src =
    playlist.cover?.thumbnail_url ||
    playlist.cover?.content_url ||
    playlist.cover_url;
  if (src) {
    return (
      <AuthedImage src={src} alt="" className="absolute inset-0 size-full" quiet />
    );
  }
  return (
    <span className="absolute inset-0 flex items-center justify-center bg-[color-mix(in_srgb,var(--accent)_10%,var(--card))] text-accent">
      <ListMusic className="size-10" aria-hidden />
    </span>
  );
}

function Deck({ track }: { track: Track }) {
  const src =
    track.cover?.thumbnail_url || track.cover?.content_url || track.cover_url;
  return (
    <div className="relative mx-auto mt-1 h-[232px] w-full" aria-hidden>
      <span className="pointer-events-none absolute left-[-2%] top-1/2 size-[300px] -translate-y-[60%] rounded-full bg-[radial-gradient(circle,color-mix(in_srgb,var(--accent)_34%,transparent)_0%,color-mix(in_srgb,var(--accent)_14%,transparent)_58%,transparent_100%)]" />
      <span className="absolute left-1/2 top-1/2 block size-[177px] -translate-x-[calc(50%-70px)] -translate-y-1/2 rounded-full border border-[rgb(255_255_255_/_0.08)] bg-[var(--solid)]">
        <span className="absolute inset-[13px] rounded-full border border-[rgb(255_255_255_/_0.05)]" />
        <span className="absolute inset-[27px] rounded-full border border-[rgb(255_255_255_/_0.05)]" />
        <span className="absolute inset-[41px] rounded-full border border-[rgb(255_255_255_/_0.05)]" />
        <span className="absolute left-1/2 top-1/2 flex size-[58px] -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-accent">
          <span className="block size-[11px] rounded-full bg-[var(--solid)]" />
        </span>
      </span>
      <span className="absolute left-1/2 top-1/2 block h-[206px] w-[206px] -translate-x-[calc(50%+13px)] -translate-y-1/2 overflow-hidden rounded-[24px] shadow-[0_20px_34px_-14px_color-mix(in_srgb,var(--solid)_55%,transparent)]">
        {src ? (
          <AuthedImage src={src} alt="" className="size-full" quiet />
        ) : (
          <CoverArt
            seed={seedOf(track.seed)}
            podcast={track.kind === "podcast"}
            size={190}
            radius={24}
          />
        )}
      </span>
    </div>
  );
}

function PlayerWave({
  seed,
  progress,
  onSeek,
}: {
  seed: number;
  progress: number;
  onSeek: (ratio: number) => void;
}) {
  const bars = useMemo(() => waveShape(seed, 44), [seed]);
  const box = useRef<HTMLDivElement>(null);
  const ratioAt = (clientX: number) => {
    const rect = box.current?.getBoundingClientRect();
    if (!rect || !rect.width) return 0;
    return Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
  };
  return (
    <div
      ref={box}
      role="slider"
      aria-label="Seek"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(progress * 100)}
      tabIndex={0}
      onPointerDown={(event) => {
        event.currentTarget.setPointerCapture(event.pointerId);
        onSeek(ratioAt(event.clientX));
      }}
      onPointerMove={(event) => {
        if (event.buttons === 1) onSeek(ratioAt(event.clientX));
      }}
      onKeyDown={(event) => {
        if (event.key === "ArrowLeft") {
          event.preventDefault();
          onSeek(Math.max(0, progress - 0.05));
        }
        if (event.key === "ArrowRight") {
          event.preventDefault();
          onSeek(Math.min(1, progress + 0.05));
        }
      }}
      className="relative mt-3 flex h-16 w-full cursor-pointer touch-none items-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
    >
      {bars.map((height, index) => (
        <span key={index} className="flex min-w-0 flex-1 justify-center">
          <span
            className={cn(
              "block w-[3px] rounded-[2px]",
              index / bars.length < progress ? "bg-accent" : "bg-line",
            )}
            style={{ height: `${Math.round(6 + (height / 100) * 46)}px` }}
          />
        </span>
      ))}
      <span
        className="pointer-events-none absolute top-1/2 flex size-[18px] -translate-y-1/2 items-center justify-center rounded-full border-[1.6px] border-accent bg-card shadow-[0_0_10px_1px_color-mix(in_srgb,var(--accent)_45%,transparent)]"
        style={{ left: `calc(${Math.round(progress * 100)}% - 9px)` }}
      >
        <span className="block size-[6px] rounded-full bg-accent" />
      </span>
    </div>
  );
}

function QueueRow({ track }: { track: Track }) {
  const player = usePlayer();
  const on = player.current?.id === track.id;
  const playing = on && player.playing;
  return (
    <button
      type="button"
      onClick={() => player.play(track, player.queue)}
      className={cn(
        "flex w-full items-center gap-3 rounded-[14px] border bg-card px-2.5 py-2 text-left transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40",
        on ? "border-accent/45" : "border-line hover:border-accent/30",
      )}
    >
      <TrackCover track={track} size={44} />
      <span className="min-w-0 flex-1">
        <span
          className={cn(
            "block truncate text-[12.5px] font-medium",
            on ? "text-accent" : "text-ink",
          )}
        >
          {trackLine(track)}
        </span>
        <span className="block truncate text-[11px] text-dim">
          {trackUnder(track)}
        </span>
      </span>
      <span className="shrink-0 text-[10.5px] tabular-nums text-dim">
        {duration(track.seconds ?? 0)}
      </span>
      <span
        className={cn(
          "flex size-8 shrink-0 items-center justify-center rounded-full border text-accent",
          on ? "border-accent" : "border-accent/50",
        )}
      >
        {playing ? (
          <Pause className="size-3.5 fill-current" aria-hidden />
        ) : (
          <Play className="ml-0.5 size-3.5 fill-current" aria-hidden />
        )}
      </span>
    </button>
  );
}

function PlayerBody({ source }: { source?: string }) {
  const player = usePlayer();
  const downloads = useDownloads();
  const { toast } = useToast();
  const [saving, setSaving] = useState(false);
  const track = player.current;
  const isDrop = Boolean(
    track && (track.source === "drop" || track.kind === "sound"),
  );
  const detail = useQuery({
    queryKey: ["audio-track", track ? String(track.id) : "none"],
    queryFn: () => audioService.track(String(track?.id ?? "")),
    enabled: Boolean(track) && !isDrop,
    staleTime: 15_000,
    refetchOnWindowFocus: true,
    refetchInterval: 20_000,
    retry: false,
  });
  const fresh = detail.data?.liked;
  const kept = track
    ? downloads.some((row) => row.key === downloadKey(track))
    : false;

  if (!track) {
    return (
      <div className="px-6 py-16 text-center">
        <p className="text-[13px] font-medium">Nothing is playing</p>
        <p className="mt-1 text-[12px] leading-[1.4] text-dim">
          Pick something from the shelves and it opens here.
        </p>
      </div>
    );
  }

  async function keep() {
    if (!track || saving) return;
    const key = downloadKey(track);
    setSaving(true);
    try {
      if (kept) {
        await removeDownload(key);
        toast({ title: "Removed from downloads", tone: "success" });
      } else {
        await downloadTrack(track);
        toast({
          title: "Kept on this browser",
          description: "It plays from here without the network.",
          tone: "success",
        });
      }
    } catch (error) {
      toast({
        title: kept ? "Could not remove it" : "Could not download that",
        description: error instanceof Error ? error.message : "Try again.",
        tone: "error",
      });
    } finally {
      setSaving(false);
    }
  }

  const total = player.duration || track.seconds || 0;
  const progress = total > 0 ? Math.min(1, Math.max(0, player.time / total)) : 0;
  const drop = track.source === "drop" || track.kind === "sound";
  const ahead = player.index >= 0 ? player.queue.slice(player.index + 1) : [];

  return (
    <div className="pb-3">
      <div className="flex items-center justify-center gap-1.5 px-4 pt-2">
        <span className="text-[11.5px] text-dim">Playing from</span>
        <span className="truncate text-[11.5px] font-medium">
          {source || "Audio"}
        </span>
      </div>

      <Deck track={track} />

      <div className="mt-1 flex items-start gap-2 px-4">
        <div className="min-w-0 flex-1">
          <h2 className="line-clamp-2 text-[20px] font-semibold leading-[1.16] tracking-[-0.02em]">
            {trackLine(track)}
          </h2>
          <p className="mt-1 truncate text-[12.5px] text-dim">
            {trackUnder(track)}
          </p>
          {player.failed ? (
            <p className="mt-1.5 text-[11.5px] text-dim">
              Could not play this track
            </p>
          ) : null}
        </div>
        <div className="flex shrink-0 items-center">
          <RowLike
            key={track.id}
            id={track.id}
            liked={typeof fresh === "boolean" ? fresh : track.liked}
            drop={drop}
            size="md"
          />
          <button
            type="button"
            onClick={() => void keep()}
            disabled={saving}
            aria-pressed={kept}
            aria-label={kept ? "Remove from downloads" : "Download"}
            title={kept ? "Remove from downloads" : "Download"}
            className={cn(
              "flex size-[34px] shrink-0 items-center justify-center rounded-full transition-colors duration-150 disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40",
              kept ? "text-accent" : "text-dim hover:text-ink",
            )}
          >
            {saving ? (
              <LoaderCircle className="size-4 animate-spin" aria-hidden />
            ) : (
              <Download className="size-[19px]" aria-hidden />
            )}
          </button>
        </div>
      </div>

      <div className="px-4">
        <PlayerWave
          seed={seedOf(track.seed)}
          progress={progress}
          onSeek={(ratio) => player.seek(ratio * (total || 0))}
        />
        <div className="mt-0.5 flex items-center justify-between text-[11px] tabular-nums text-dim">
          <span>{duration(player.time)}</span>
          <span>{duration(total)}</span>
        </div>
      </div>

      <div className="mt-1 flex items-center justify-between px-3">
        <button
          type="button"
          onClick={player.toggleShuffle}
          aria-pressed={player.shuffle}
          aria-label="Shuffle"
          className={cn(
            "flex size-[46px] items-center justify-center rounded-full transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40",
            player.shuffle
              ? "bg-[color-mix(in_srgb,var(--accent)_16%,transparent)] text-accent"
              : "bg-[color-mix(in_srgb,var(--ink)_5%,transparent)] text-dim hover:text-ink",
          )}
        >
          <Shuffle className="size-[19px]" aria-hidden />
        </button>

        <button
          type="button"
          onClick={player.previous}
          aria-label="Previous"
          className="flex size-11 items-center justify-center rounded-full text-ink transition-colors duration-150 hover:text-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
        >
          <SkipBack className="size-[30px] fill-current" aria-hidden />
        </button>

        <button
          type="button"
          onClick={player.toggle}
          aria-label={player.playing ? "Pause" : "Play"}
          className="flex size-[88px] shrink-0 items-center justify-center rounded-full bg-[color-mix(in_srgb,var(--accent)_16%,transparent)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
        >
          <span className="flex size-[72px] items-center justify-center rounded-full bg-accent text-on-accent shadow-[0_8px_22px_2px_color-mix(in_srgb,var(--accent)_45%,transparent)]">
            {player.loading ? (
              <span className="size-6 animate-spin rounded-full border-2 border-[color-mix(in_srgb,var(--on-accent)_30%,transparent)] border-t-[var(--on-accent)]" />
            ) : player.playing ? (
              <Pause className="size-8 fill-current" aria-hidden />
            ) : (
              <Play className="ml-1 size-8 fill-current" aria-hidden />
            )}
          </span>
        </button>

        <button
          type="button"
          onClick={player.next}
          aria-label="Next"
          className="flex size-11 items-center justify-center rounded-full text-ink transition-colors duration-150 hover:text-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
        >
          <SkipForward className="size-[30px] fill-current" aria-hidden />
        </button>

        <button
          type="button"
          onClick={player.toggleRepeat}
          aria-pressed={player.repeat}
          aria-label="Repeat one"
          className={cn(
            "flex size-[46px] items-center justify-center rounded-full transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40",
            player.repeat
              ? "bg-[color-mix(in_srgb,var(--accent)_16%,transparent)] text-accent"
              : "bg-[color-mix(in_srgb,var(--ink)_5%,transparent)] text-dim hover:text-ink",
          )}
        >
          <Repeat1 className="size-[19px]" aria-hidden />
        </button>
      </div>

      {ahead.length ? (
        <div className="mt-5 border-t border-line pb-1">
          <div className="flex items-baseline justify-between gap-3 px-4 pb-2 pt-4">
            <h3 className="text-[15px] font-semibold tracking-[-0.01em]">
              Up next
            </h3>
            <span className="text-[11px] text-dim">
              {ahead.length} in the queue
            </span>
          </div>
          <div className="space-y-1 px-3">
            {ahead.slice(0, 6).map((one) => (
              <QueueRow key={`${one.id}-${one.kind ?? ""}`} track={one} />
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}

function DownloadsBody() {
  const rows = useDownloads();
  const player = usePlayer();
  const { toast } = useToast();
  const queue = rows.map(trackOfDownload);

  async function takeOff(row: DownloadRow) {
    try {
      await removeDownload(row.key);
    } catch (error) {
      toast({
        title: "Could not take that off",
        description: error instanceof Error ? error.message : "Try again.",
        tone: "error",
      });
    }
  }

  if (!rows.length) {
    return (
      <div className="px-6 py-12 text-center">
        <span className="mx-auto flex size-12 items-center justify-center rounded-full bg-[var(--accent-soft)] text-accent">
          <Download className="size-5" aria-hidden />
        </span>
        <p className="mt-3 text-[13px] font-medium">Nothing downloaded here yet</p>
        <p className="mt-1 text-[12px] leading-[1.4] text-dim">
          Downloads kept in the phone app live on that phone. Download a track
          from the player here and it appears in this list, on this browser.
        </p>
      </div>
    );
  }

  return (
    <div className="px-2 pt-2">
      <p className="px-2 pb-2 text-[11.5px] text-dim">
        {rows.length === 1
          ? "1 track kept on this browser"
          : `${rows.length} tracks kept on this browser`}
      </p>
      {rows.map((row) => {
        const track = trackOfDownload(row);
        const on = player.current?.id === track.id;
        const playing = on && player.playing;
        return (
          <div
            key={row.key}
            className="flex items-center gap-1 rounded-[12px] px-1 transition-colors duration-150 hover:bg-[color-mix(in_srgb,var(--ink)_4%,transparent)]"
          >
            <button
              type="button"
              onClick={() => {
                if (on) {
                  player.toggle();
                  return;
                }
                player.play(track, queue);
              }}
              className="flex min-w-0 flex-1 items-center gap-3 rounded-[12px] px-1 py-2 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
            >
              <span className="relative block shrink-0">
                <TrackCover track={track} size={44} />
                <span
                  className={cn(
                    "absolute inset-0 flex items-center justify-center rounded-[10px] bg-[rgb(10_10_16_/_0.45)] transition-opacity duration-150",
                    on ? "opacity-100" : "opacity-0",
                  )}
                >
                  {playing ? (
                    <Pause className="size-3.5 fill-current text-white" aria-hidden />
                  ) : (
                    <Play className="ml-0.5 size-3.5 fill-current text-white" aria-hidden />
                  )}
                </span>
              </span>
              <span className="min-w-0 flex-1">
                <span
                  className={cn(
                    "block truncate text-[12.5px] font-medium",
                    on ? "text-accent" : "text-ink",
                  )}
                >
                  {row.title}
                </span>
                <span className="block truncate text-[11px] text-dim">
                  {row.artist}
                </span>
              </span>
              <span className="shrink-0 text-[10.5px] tabular-nums text-dim">
                {duration(row.seconds ?? 0)}
              </span>
            </button>
            <button
              type="button"
              onClick={() => void takeOff(row)}
              className="flex size-8 shrink-0 items-center justify-center rounded-full text-dim transition-colors duration-150 hover:bg-ink-6 hover:text-[var(--bad)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
              aria-label={`Remove ${row.title} from downloads`}
            >
              <Trash2 className="size-4" aria-hidden />
            </button>
          </div>
        );
      })}
    </div>
  );
}

function PlaylistBody({
  playlist,
  onClose,
}: {
  playlist: Playlist;
  onClose: () => void;
}) {
  const player = usePlayer();
  const detail = useQuery({
    queryKey: ["playlist", playlist.id],
    queryFn: () => audioService.playlist(playlist.id),
    staleTime: 30_000,
  });
  const tracks = detail.data?.tracks ?? [];
  const rows = tracks.map((one) => ({ ...one, source: "catalogue" }) as AudioRow);
  const first = rows[0];

  return (
    <div className="pb-3">
      <div className="px-4 pt-4">
        <div className="relative aspect-square w-full overflow-hidden rounded-[20px] shadow-[0_18px_44px_-30px_color-mix(in_srgb,var(--ink)_55%,transparent)]">
          <PlaylistArt playlist={playlist} />
        </div>
        <h2 className="mt-4 text-[19px] font-semibold leading-[1.2] tracking-[-0.02em]">
          {playlist.name}
        </h2>
        <p className="mt-1 text-[12.5px] text-dim">
          {playlistLine(playlist)} · {playlistWhose(playlist)}
        </p>
        <div className="mt-4 flex items-center gap-2">
          <button
            type="button"
            disabled={!first}
            onClick={() => {
              if (first) player.play(rowTrack(first), rowQueue(rows));
            }}
            className="flex h-11 flex-1 items-center justify-center gap-2 rounded-full bg-accent px-5 text-[13px] font-semibold text-on-accent transition-transform duration-150 hover:scale-[1.01] active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 disabled:opacity-55"
          >
            <Play className="ml-0.5 size-4 fill-current" aria-hidden />
            Play all
          </button>
          <Link
            to={`/app/audio/${playlist.id}`}
            onClick={onClose}
            className="flex h-11 shrink-0 items-center gap-1.5 rounded-full border border-line px-4 text-[12.5px] font-medium text-ink transition-colors duration-150 hover:border-accent/40 hover:text-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
          >
            Open page
            <ArrowUpRight className="size-3.5 text-dim" aria-hidden />
          </Link>
        </div>
      </div>

      <div className="mt-5 border-t border-line">
        <PanelHeading>Tracks</PanelHeading>
        {detail.isLoading ? (
          <div className="flex items-center gap-2 px-4 pb-3 text-[12px] text-dim">
            <LoaderCircle className="size-3.5 animate-spin" aria-hidden />
            Loading...
          </div>
        ) : detail.isError ? (
          <div className="px-4 pb-3">
            <p className="text-[12px] leading-[1.4] text-dim">
              The tracks could not be loaded.
            </p>
            <button
              type="button"
              onClick={() => void detail.refetch()}
              className="mt-2 text-[12px] font-semibold text-accent"
            >
              Try again
            </button>
          </div>
        ) : rows.length ? (
          <div className="px-2">
            {rows.map((row) => (
              <PanelRow key={row.id} row={row} rows={rows} />
            ))}
          </div>
        ) : (
          <p className="px-4 pb-3 text-[12px] leading-[1.4] text-dim">
            Nothing has been put on this playlist yet.
          </p>
        )}
      </div>
    </div>
  );
}

export function AudioPanel({
  choice,
  onClose,
}: {
  choice: AudioPanelChoice;
  onClose: () => void;
}) {
  const body = useRef<HTMLDivElement>(null);
  const key =
    choice.kind === "playlist" ? `playlist-${choice.playlist.id}` : choice.kind;

  useEffect(() => {
    if (choice.kind !== "playlist") return;
    body.current?.scrollTo({ top: 0 });
  }, [key, choice.kind]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <>
      <div
        className="fixed inset-0 z-40 bg-[rgb(10_10_16_/_0.34)] xl:hidden"
        onClick={onClose}
        aria-hidden
      />
      <aside
        aria-label={
          choice.kind === "playlist"
            ? "Playlist"
            : choice.kind === "drops"
              ? "Audio drops"
              : choice.kind === "downloads"
                ? "Downloaded"
                : "Player"
        }
        className="fixed inset-y-0 right-0 z-50 flex w-full max-w-[440px] flex-col border-l border-line bg-page shadow-[-24px_0_60px_-40px_color-mix(in_srgb,var(--ink)_60%,transparent)] xl:sticky xl:top-20 xl:bottom-auto xl:z-auto xl:max-h-[calc(100dvh-11rem)] xl:w-[380px] xl:max-w-none xl:shrink-0 xl:self-start xl:overflow-hidden xl:rounded-[20px] xl:border xl:bg-card xl:shadow-none"
      >
        <div className="flex shrink-0 items-center gap-1 border-b border-line px-2 pb-2 pt-[calc(8px+env(safe-area-inset-top,0px))]">
          <button
            type="button"
            onClick={onClose}
            className="flex size-9 shrink-0 items-center justify-center rounded-full text-dim transition-colors duration-150 hover:bg-ink-6 hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
            aria-label="Close"
          >
            <ChevronDown className="size-[22px]" aria-hidden />
          </button>
          {choice.kind === "drops" || choice.kind === "downloads" ? (
            <p className="min-w-0 flex-1 truncate text-center text-[12.5px] font-medium text-dim">
              {choice.kind === "drops" ? "Audio drops" : "Downloaded"}
            </p>
          ) : (
            <span className="min-w-0 flex-1" />
          )}
          <span className="size-9 shrink-0" aria-hidden />
        </div>

        <div
          ref={body}
          className={cn(
            "min-h-0 flex-1",
            choice.kind === "drops"
              ? "overflow-hidden"
              : "overflow-y-auto pb-[calc(20px+env(safe-area-inset-bottom,0px))] xl:pb-2",
          )}
        >
          {choice.kind === "player" ? (
            <PlayerBody source={choice.source} />
          ) : choice.kind === "drops" ? (
            <AudioFeedDeck
              rows={choice.rows}
              start={choice.start}
              next={choice.next}
              hasMore={choice.hasMore}
            />
          ) : choice.kind === "downloads" ? (
            <DownloadsBody />
          ) : (
            <PlaylistBody playlist={choice.playlist} onClose={onClose} />
          )}
        </div>
      </aside>
    </>
  );
}