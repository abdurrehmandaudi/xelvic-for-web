import {
  lazy,
  Suspense,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
} from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  useInfiniteQuery,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import {
  BarChart3,
  Check,
  Download,
  Headphones,
  Link2,
  ListMusic,
  LoaderCircle,
  MoreVertical,
  Music2,
  Pause,
  Play,
  Plus,
  Search,
  SkipBack,
  SkipForward,
  UserRound,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { Avatar } from "@/components/ui/Avatar";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/overlays/Modal";
import { EmptyState, ErrorState, PageSkeleton } from "@/components/ui/States";
import { AuthedImage } from "@/components/media/Media";
import { audioService } from "@/services/audio.service";
import { STORAGE_KEYS } from "@/constants/storage";
import { cn } from "@/utils/cn";
import { count, duration } from "@/utils/format";
import {
  CoverArt,
  coverTone,
  playCount,
  seedOf,
  trackLine,
  trackUnder,
  waveShape,
} from "@/features/audio/parts";
import {
  AudioRowTile,
  PlaylistCover,
  RowLike,
  moodName,
  playlistLine,
  playlistWhose,
  rowQueue,
  rowTrack,
} from "@/features/audio/rows";
import type { AudioPanelChoice } from "@/features/audio/AudioPanel";
import { useDownloads } from "@/hooks/useDownloads";
import { uploadAsset } from "@/utils/upload";
import { useAuth } from "@/hooks/useAuth";
import { usePlayer } from "@/hooks/usePlayer";
import { useToast } from "@/hooks/useToast";
import type {
  AudioBoard,
  AudioCategory,
  AudioCatalogue,
  AudioLanguage,
  AudioMood,
  AudioRow,
  AudioCreator,
  Playlist,
  Track,
} from "@/types/api";
import { tr } from "@/i18n/live";

const DropComposer = lazy(() =>
  import("@/features/drops/DropComposer").then((module) => ({
    default: module.DropComposer,
  })),
);

const AudioPanel = lazy(() =>
  import("@/features/audio/AudioPanel").then((module) => ({
    default: module.AudioPanel,
  })),
);

function linkToken(value: string) {
  const text = value.trim();
  if (!text) return null;
  const parts = text.split(/[/?#]/).filter(Boolean);
  const marker = parts.findIndex((part) => part === "s" || part === "shared");
  if (marker >= 0 && parts[marker + 1]) return parts[marker + 1];
  if (parts.length === 1) return parts[0];
  return null;
}

function sleeveSrc(row: AudioRow) {
  return row.cover?.thumbnail_url || row.cover?.content_url || null;
}

function TinyWave({
  playing,
  className,
}: {
  playing: boolean;
  className?: string;
}) {
  return (
    <span className={cn("flex h-3 items-end gap-[2px]", className)} aria-hidden>
      {[55, 100, 70].map((height, index) => (
        <span
          key={index}
          className="w-[2px] rounded-full bg-accent"
          style={{
            height: `${height}%`,
            transformOrigin: "bottom",
            animation: playing
              ? `voice-dance 700ms ease-in-out ${index * 120}ms infinite`
              : undefined,
          }}
        />
      ))}
    </span>
  );
}

function readRecentSearches(): string[] {
  try {
    const value = JSON.parse(
      localStorage.getItem(STORAGE_KEYS.recentSearches) || "[]",
    ) as unknown;
    return Array.isArray(value)
      ? value
          .filter((item): item is string => typeof item === "string")
          .slice(0, 6)
      : [];
  } catch {
    return [];
  }
}

function rememberSearch(word: string) {
  const text = word.trim();
  if (!text) return;
  try {
    const next = [
      text,
      ...readRecentSearches().filter(
        (one) => one.toLowerCase() !== text.toLowerCase(),
      ),
    ].slice(0, 6);
    localStorage.setItem(STORAGE_KEYS.recentSearches, JSON.stringify(next));
  } catch {
    // A private window can refuse storage.
  }
}

function SuggestionRow({ word }: { word: string }) {
  return (
    <span className="flex items-center gap-3 px-2.5 py-2.5">
      <Search className="size-[18px] shrink-0 text-dim" aria-hidden />
      <span className="min-w-0 truncate text-[13px] font-medium">{word}</span>
    </span>
  );
}

function trackKey(row: { id: string | number; source?: string }) {
  return `${row.source === "drop" ? "drop" : "track"}:${row.id}`;
}

function TrackResult({
  row,
  onPlay,
  onAdd,
}: {
  row: AudioRow;
  onPlay: () => void;
  onAdd: () => void;
}) {
  const track = rowTrack(row);
  return (
    <span className="flex items-center gap-3 px-2.5 py-2">
      <button
        type="button"
        onClick={(event) => {
          event.stopPropagation();
          onPlay();
        }}
        className="flex min-w-0 flex-1 items-center gap-3 text-left"
      >
        <Sleeve row={row} size={40} radius={10} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[13px] font-semibold">
            {track.title}
          </span>
          <span className="block truncate text-[11.5px] text-dim">
            {row.kind === "podcast" ? "Episode" : "Song"} · {track.artist}
          </span>
        </span>
      </button>
      <button
        type="button"
        onClick={(event) => {
          event.stopPropagation();
          onAdd();
        }}
        className="flex size-8 shrink-0 items-center justify-center rounded-full border border-line text-dim transition-colors duration-150 hover:border-accent/40 hover:text-accent"
        aria-label={`Add ${track.title} to a playlist`} title={`Add ${track.title} to a playlist`}
      >
        <Plus className="size-4" aria-hidden />
      </button>
    </span>
  );
}

function PersonResult({ person }: { person: AudioCreator }) {
  return (
    <span className="flex items-center gap-3 px-2.5 py-2">
      <Avatar name={person.name} src={person.avatar ?? undefined} size={36} />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[13px] font-semibold">
          {person.name || person.username}
        </span>
        <span className="block truncate text-[11.5px] text-dim">
          @{person.username}
        </span>
      </span>
    </span>
  );
}

function PlaylistResult({ playlist }: { playlist: Playlist }) {
  return (
    <span className="flex items-center gap-3 px-2.5 py-2">
      <span className="relative block size-10 shrink-0 overflow-hidden rounded-[10px]">
        <PlaylistArtwork playlist={playlist} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[13px] font-semibold">
          {playlist.name}
        </span>
        <span className="block truncate text-[11.5px] text-dim">
          {playlistLine(playlist)}
        </span>
      </span>
    </span>
  );
}

function SeekWave({
  seed,
  progress,
  playing,
  onSeek,
  className,
}: {
  seed: number;
  progress: number;
  playing: boolean;
  onSeek: (ratio: number) => void;
  className?: string;
}) {
  const heights = useMemo(() => waveShape(seed, 75), [seed]);
  const bar = useRef<HTMLDivElement>(null);
  const ratioAt = (clientX: number) => {
    const box = bar.current?.getBoundingClientRect();
    if (!box || !box.width) return 0;
    return Math.min(1, Math.max(0, (clientX - box.left) / box.width));
  };
  return (
    <div
      ref={bar}
      role="slider"
      aria-label={tr("Seek")}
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
      className={cn(
        "flex h-12 touch-none items-end gap-[2px] rounded-[4px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40",
        className,
      )}
    >
      {heights.map((height, index) => (
        <span
          key={index}
          className={cn(
            "min-w-0 flex-1 rounded-t-[2px]",
            index / heights.length < progress ? "bg-accent" : "bg-line",
          )}
          style={{
            height: `${Math.max(14, height)}%`,
            transformOrigin: "bottom",
            animation: playing
              ? `xelvic-wave-pulse ${900 + (index % 4) * 90}ms ease-in-out ${index * 26}ms infinite`
              : undefined,
          }}
        />
      ))}
    </div>
  );
}

function LevelBar({
  value,
  onChange,
  label,
}: {
  value: number;
  onChange: (value: number) => void;
  label: string;
}) {
  const bar = useRef<HTMLDivElement>(null);
  const ratioAt = (clientX: number) => {
    const box = bar.current?.getBoundingClientRect();
    if (!box || !box.width) return 0;
    return Math.min(1, Math.max(0, (clientX - box.left) / box.width));
  };
  return (
    <div
      ref={bar}
      role="slider"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(value * 100)}
      tabIndex={0}
      onPointerDown={(event) => {
        event.currentTarget.setPointerCapture(event.pointerId);
        onChange(ratioAt(event.clientX));
      }}
      onPointerMove={(event) => {
        if (event.buttons === 1) onChange(ratioAt(event.clientX));
      }}
      onKeyDown={(event) => {
        if (event.key === "ArrowLeft") {
          event.preventDefault();
          onChange(Math.max(0, value - 0.05));
        }
        if (event.key === "ArrowRight") {
          event.preventDefault();
          onChange(Math.min(1, value + 0.05));
        }
      }}
      className="relative h-6 w-24 cursor-pointer touch-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
    >
      <span className="absolute inset-x-0 top-1/2 h-1 -translate-y-1/2 rounded-full bg-line" />
      <span
        className="absolute left-0 top-1/2 h-1 -translate-y-1/2 rounded-full bg-accent"
        style={{ width: `${Math.round(value * 100)}%` }}
      />
      <span
        className="pointer-events-none absolute top-1/2 size-3 -translate-x-1/2 -translate-y-1/2 rounded-full bg-accent"
        style={{ left: `${Math.round(value * 100)}%` }}
      />
    </div>
  );
}

function Sleeve({
  row,
  size = 44,
  radius,
}: {
  row: AudioRow;
  size?: number;
  radius?: number;
}) {
  const src = sleeveSrc(row);
  const r = radius ?? Math.round(size * 0.22);
  return (
    <span
      className="relative block shrink-0 overflow-hidden"
      style={{ width: size, height: size, borderRadius: r }}
    >
      {src ? (
        <AuthedImage src={src} alt="" className="size-full" quiet />
      ) : (
        <CoverArt
          seed={seedOf(row.seed)}
          podcast={row.kind === "podcast"}
          size={size}
          radius={r}
        />
      )}
    </span>
  );
}

function Artwork({ row }: { row: AudioRow }) {
  const src = sleeveSrc(row);
  if (src) {
    return (
      <AuthedImage
        src={src}
        alt=""
        className="absolute inset-0 size-full rounded-xl"
        quiet
      />
    );
  }
  return (
    <span
      className="absolute inset-0 flex items-center justify-center text-white"
      style={{ backgroundColor: coverTone(seedOf(row.seed)) }}
    >
      <Music2 className="size-8" aria-hidden />
    </span>
  );
}

function PlaylistArtwork({ playlist }: { playlist: Playlist }) {
  const src =
    playlist.cover?.thumbnail_url ||
    playlist.cover?.content_url ||
    playlist.cover_url;
  if (src) {
    return (
      <AuthedImage
        src={src}
        alt=""
        className="absolute inset-0 size-full"
        quiet
      />
    );
  }
  return (
    <span
      className="absolute inset-0 flex items-center justify-center text-white"
      style={{ backgroundColor: coverTone(seedOf(playlist.seed)) }}
    >
      <ListMusic className="size-8" aria-hidden />
    </span>
  );
}

function Heading({
  children,
  action,
  onAction,
  small,
}: {
  children: React.ReactNode;
  action?: string;
  onAction?: () => void;
  small?: boolean;
}) {
  return (
    <div
      className={cn(
        "flex items-end justify-between gap-4",
        small ? "mb-2.5" : "mb-3.5",
      )}
    >
      <h2
        className={cn(
          "min-w-0 truncate font-semibold tracking-[-0.01em]",
          small ? "text-[15px]" : "text-[17px]",
        )}
      >
        {children}
      </h2>
      {action ? (
        <button
          type="button"
          onClick={onAction}
          className="shrink-0 text-[12.5px] font-medium text-dim transition-colors duration-150 hover:text-accent"
        >
          {action}
        </button>
      ) : null}
    </div>
  );
}

function PlayDisc({ playing }: { playing: boolean }) {
  return (
    <span className="flex size-10 items-center justify-center rounded-full bg-[rgb(10_10_16_/_0.5)] text-white backdrop-blur-sm">
      {playing ? (
        <Pause className="size-4 fill-current" aria-hidden />
      ) : (
        <Play className="ml-0.5 size-4 fill-current" aria-hidden />
      )}
    </span>
  );
}

function RankCard({
  row,
  onOpen,
}: {
  row: AudioRow;
  rank: number;
  onOpen: (row: AudioRow) => void;
}) {
  const player = usePlayer();
  const track = rowTrack(row);
  const on = player.current?.id === track.id;
  const playing = on && player.playing;
  return (
    <button
      type="button"
      onClick={() => onOpen(row)}
      className="group w-[168px] shrink-0 text-left focus-visible:outline-none"
    >
      <span className="relative block h-[168px] w-[168px] overflow-hidden rounded-[14px]">
        <Artwork row={row} />
        <span
          className={cn(
            "absolute bottom-2.5 right-2.5 transition-opacity duration-150",
            on
              ? "opacity-100"
              : "opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100",
          )}
        >
          <PlayDisc playing={playing} />
        </span>
      </span>
      <span
        className={cn(
          "mt-1 flex items-center gap-2",
          on ? "text-accent" : "text-ink",
        )}
      >
        {on ? <TinyWave playing={playing} /> : null}
        <span className="min-w-0 truncate text-[13px] font-medium">
          {track.title}
        </span>
      </span>
      <span className="block truncate text-[11.5px] text-dim">
        {track.artist}
      </span>
    </button>
  );
}

function ShelfCard({
  row,
  onOpen,
}: {
  row: AudioRow;
  onOpen: (row: AudioRow) => void;
}) {
  const player = usePlayer();
  const track = rowTrack(row);
  const on = player.current?.id === track.id;
  const playing = on && player.playing;
  return (
    <button
      type="button"
      onClick={() => onOpen(row)}
      className="group block w-full text-left focus-visible:outline-none"
    >
      <span className="relative block aspect-square w-full overflow-hidden rounded-[14px]">
        <Artwork row={row} />
        <span
          className={cn(
            "absolute bottom-2 right-2 transition-opacity duration-150",
            on
              ? "opacity-100"
              : "opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100",
          )}
        >
          <PlayDisc playing={playing} />
        </span>
      </span>
      <span
        className={cn(
          "mt-1 flex items-center gap-2",
          on ? "text-accent" : "text-ink",
        )}
      >
        {on ? <TinyWave playing={playing} /> : null}
        <span className="min-w-0 truncate text-[13px] font-medium">
          {track.title}
        </span>
      </span>
      <span className="block truncate text-[11.5px] text-dim">
        {track.artist}
      </span>
    </button>
  );
}

function TrackRow({
  row,
  rows,
  onMore,
  onOpen,
}: {
  row: AudioRow;
  rows: AudioRow[];
  onMore?: (row: AudioRow) => void;
  onOpen?: (row: AudioRow) => void;
}) {
  const player = usePlayer();
  const track = rowTrack(row);
  const on = player.current?.id === track.id;
  const playing = on && player.playing;
  const queue = rowQueue(rows);
  const hear = () => {
    player.play(track, queue);
    onOpen?.(row);
  };
  return (
    <div className="group flex items-center gap-3 border-b border-line py-1.5 last:border-b-0">
      <button
        type="button"
        onClick={hear}
        className="group/sleeve relative shrink-0 overflow-hidden rounded-[10px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
        aria-label={playing ? `Pause ${track.title}` : `Play ${track.title}`} title={playing ? `Pause ${track.title}` : `Play ${track.title}`}
      >
        <Sleeve row={row} size={42} radius={10} />
        <span
          className={cn(
            "absolute inset-0 flex items-center justify-center rounded-[10px] bg-[rgb(10_10_16_/_0.45)] transition-opacity duration-150",
            on ? "opacity-100" : "opacity-0 group-hover/sleeve:opacity-100",
          )}
        >
          {playing ? (
            <Pause className="size-4 fill-current text-white" aria-hidden />
          ) : (
            <Play
              className="ml-0.5 size-4 fill-current text-white"
              aria-hidden
            />
          )}
        </span>
        {playing ? (
          <span
            className="pointer-events-none absolute inset-0 rounded-[10px] ring-2 ring-accent"
            aria-hidden
          />
        ) : null}
      </button>
      <button type="button" onClick={hear} className="min-w-0 flex-1 text-left">
        <span
          className={cn(
            "flex items-center gap-2",
            on ? "text-accent" : "text-ink",
          )}
        >
          {on ? <TinyWave playing={playing} /> : null}
          <span className="min-w-0 truncate text-[13.5px] font-medium">
            {trackLine(track)}
          </span>
        </span>
        <span className="block truncate text-[12px] text-dim">
          {trackUnder(track)}
        </span>
      </button>
      <span className="hidden shrink-0 text-[11.5px] tabular-nums text-dim sm:block">
        {duration(track.seconds)}
      </span>
      <RowLike id={row.id} liked={row.liked} drop={row.source === "drop"} />
      <button
        type="button"
        onClick={hear}
        className={cn(
          "flex size-9 shrink-0 items-center justify-center rounded-full border transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40",
          on
            ? "border-transparent bg-accent text-on-accent"
            : "border-line text-dim hover:border-accent/40 hover:text-accent",
        )}
        aria-label={playing ? "Pause" : `Play ${track.title}`} title={playing ? "Pause" : `Play ${track.title}`}
      >
        {playing ? (
          <Pause className="size-4 fill-current" aria-hidden />
        ) : (
          <Play className="ml-0.5 size-4 fill-current" aria-hidden />
        )}
      </button>
      {onMore ? (
        <button
          type="button"
          onClick={() => onMore(row)}
          className="flex size-8 shrink-0 items-center justify-center rounded-full text-dim transition-colors duration-150 hover:bg-ink-6 hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
          aria-label={`More about ${track.title}`} title={`More about ${track.title}`}
        >
          <MoreVertical className="size-[18px]" aria-hidden />
        </button>
      ) : null}
    </div>
  );
}

function PlaylistTile({
  playlist,
  onOpen,
}: {
  playlist: Playlist;
  onOpen: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onOpen}
      className="group block w-full text-left focus-visible:outline-none"
    >
      <span className="relative block aspect-square w-full overflow-hidden rounded-[16px]">
        <PlaylistArtwork playlist={playlist} />
        {playlist.count ? (
          <span className="absolute bottom-2 right-2 opacity-0 transition-opacity duration-150 group-hover:opacity-100 group-focus-visible:opacity-100">
            <PlayDisc playing={false} />
          </span>
        ) : null}
      </span>
      <span className="mt-2.5 block truncate text-[13px] font-medium">
        {playlist.name}
      </span>
      <span className="block truncate text-[11.5px] text-dim">
        {playlistLine(playlist)} · {playlistWhose(playlist)}
      </span>
    </button>
  );
}

function NewPlaylistTile({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="group block w-full text-left focus-visible:outline-none"
    >
      <span className="relative flex aspect-square w-full items-center justify-center overflow-hidden rounded-[16px] border border-dashed border-[color-mix(in_srgb,var(--ink)_22%,transparent)] bg-[color-mix(in_srgb,var(--ink)_2%,transparent)] transition-colors duration-150 group-hover:border-accent/50 group-hover:bg-[var(--accent-soft)] group-focus-visible:border-accent/50 group-focus-visible:bg-[var(--accent-soft)]">
        <span className="flex size-11 items-center justify-center rounded-full bg-[color-mix(in_srgb,var(--accent)_13%,transparent)] text-accent transition-[background-color,color,transform] duration-150 group-hover:scale-[1.06] group-hover:bg-accent group-hover:text-on-accent">
          <Plus className="size-5" aria-hidden />
        </span>
      </span>
      <span className="mt-2.5 block truncate text-[13px] font-medium transition-colors duration-150 group-hover:text-accent">
        {tr("New playlist")}
      </span>
      <span className="block truncate text-[11.5px] text-dim">
        {tr("Name it and pick a picture")}
      </span>
    </button>
  );
}

function MakerTile({
  name,
  under,
  avatar,
  to,
  onClick,
}: {
  name: string;
  under: string;
  avatar?: string;
  to?: string;
  onClick?: () => void;
}) {
  const body = (
    <>
      <span className="flex size-[72px] items-center justify-center overflow-hidden rounded-full">
        <Avatar name={name} src={avatar} size={72} />
      </span>
      <span className="mt-2 w-full truncate text-[12.5px] font-medium">
        {name}
      </span>
      <span className="w-full truncate text-[11px] text-dim">{under}</span>
    </>
  );
  if (to) {
    return (
      <Link
        to={to}
        className="flex min-w-0 flex-col items-center text-center focus-visible:outline-none"
      >
        {body}
      </Link>
    );
  }
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex min-w-0 flex-col items-center text-center focus-visible:outline-none"
    >
      {body}
    </button>
  );
}

function FilterRow({
  label,
  values,
  picked,
  nameOf,
  onPick,
}: {
  label: string;
  values: string[];
  picked?: string;
  nameOf?: (value: string) => string;
  onPick: (value: string) => void;
}) {
  return (
    <div className="pt-4">
      <p className="pb-1.5 text-[11px] font-medium text-dim">{label}</p>
      <div className="no-scrollbar flex h-9 items-center gap-2 overflow-x-auto">
        {values.map((value) => (
          <button
            key={value}
            type="button"
            onClick={() => onPick(value)}
            aria-pressed={picked === value}
            className={cn(
              "shrink-0 rounded-full border px-3.5 py-1.5 text-[12.5px] font-medium transition-colors duration-150",
              picked === value
                ? "border-accent/50 bg-[color-mix(in_srgb,var(--accent)_12%,transparent)] text-accent"
                : "border-line bg-card text-ink hover:border-accent/40",
            )}
          >
            {nameOf ? nameOf(value) : value}
          </button>
        ))}
      </div>
    </div>
  );
}

function CategoryShelf({
  category,
  languages,
  moods,
  current,
  onClose,
}: {
  category: AudioCategory;
  languages: AudioLanguage[];
  moods: AudioMood[];
  current?: string;
  onClose: () => void;
}) {
  const { toast } = useToast();
  const [language, setLanguage] = useState<string | undefined>(
    category.key === "language" ? current || undefined : undefined,
  );
  const [mood, setMood] = useState<string | undefined>(undefined);
  const languageShelf = category.key === "language" && languages.length > 0;
  const moodShelf = category.key === "mood" && moods.length > 0;

  const shelf = useInfiniteQuery({
    queryKey: ["audio-shelf", category.key, language ?? "", mood ?? "", ""],
    queryFn: ({ pageParam }) =>
      audioService.shelf(category.key, {
        page: Number(pageParam),
        language: language || undefined,
        mood: mood || undefined,
      }),
    initialPageParam: 1,
    getNextPageParam: (last) =>
      last.has_more ? (last.page ?? 1) + 1 : undefined,
    staleTime: 60_000,
  });

  const rows = useMemo(
    () => (shelf.data?.pages ?? []).flatMap((page) => page.rows ?? []),
    [shelf.data],
  );
  const first = shelf.data?.pages?.[0];
  const foot = useRef<HTMLDivElement>(null);
  const { hasNextPage, isFetchingNextPage, fetchNextPage } = shelf;

  useEffect(() => {
    const node = foot.current;
    if (!node || !hasNextPage || isFetchingNextPage) return;
    const watcher = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) void fetchNextPage();
      },
      { rootMargin: "1200px 0px" },
    );
    watcher.observe(node);
    return () => watcher.disconnect();
  }, [hasNextPage, isFetchingNextPage, fetchNextPage, rows.length]);

  function pickLanguage(code: string) {
    if (code === language) return;
    const pick = languages.find((one) => one.code === code);
    if ((pick?.total ?? 0) <= 0) {
      toast({
        title: `No audio in ${pick?.name || code.toUpperCase()} yet.`,
        tone: "error",
      });
      return;
    }
    setLanguage(code);
  }

  function pickMood(next: string) {
    if (next === mood) return;
    const pick = moods.find((one) => one.key === next);
    if ((pick?.total ?? 0) <= 0) {
      toast({ title: `No audio in ${moodName(next)} yet.`, tone: "error" });
      return;
    }
    setMood(next);
  }

  const outcome = (first?.outcome ?? "").toLowerCase();
  const insufficient =
    outcome.includes("insufficient") ||
    outcome.includes("no_data") ||
    outcome.includes("nodata") ||
    outcome.includes("browse");

  return (
    <section className="mt-6">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <h2 className="text-[17px] font-semibold tracking-[-0.01em]">
            {category.title}
          </h2>
          {category.subtitle ? (
            <p className="mt-1 text-[12.5px] leading-[1.4] text-dim">
              {category.subtitle}
            </p>
          ) : null}
        </div>
        <button
          type="button"
          onClick={onClose}
          className="shrink-0 rounded-full border border-line px-3 py-1.5 text-[12px] font-medium text-dim transition-colors duration-150 hover:border-accent/40 hover:text-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
        >
          {tr("Show all")}
        </button>
      </div>

      {languageShelf ? (
        <FilterRow
          label="Language"
          values={languages.map((one) => one.code)}
          picked={language}
          nameOf={(code) =>
            languages.find((one) => one.code === code)?.name ||
            code.toUpperCase()
          }
          onPick={pickLanguage}
        />
      ) : null}
      {moodShelf ? (
        <FilterRow
          label="Mood"
          values={moods.map((one) => one.key)}
          picked={mood}
          nameOf={moodName}
          onPick={pickMood}
        />
      ) : null}

      {shelf.isLoading ? (
        <div className="mt-6 flex items-center justify-center py-16">
          <LoaderCircle className="size-5 animate-spin text-dim" aria-hidden />
        </div>
      ) : shelf.isError ? (
        <div className="mt-4 rounded-[16px] border border-line bg-card">
          <ErrorState
            error={shelf.error}
            onRetry={() => void shelf.refetch()}
          />
        </div>
      ) : !rows.length ? (
        <div className="mt-4 rounded-[16px] border border-line bg-card">
          <EmptyState
            icon={<Headphones className="size-6" />}
            title={tr("Nothing here yet")}
            body={
              insufficient && (first?.why || first?.outcome)
                ? first?.why || first?.outcome
                : "No audio is on this shelf right now."
            }
          />
        </div>
      ) : (
        <>
          {first?.outcome === "browse" && first?.why ? (
            <p className="mt-3 text-[12.5px] leading-[1.35] text-dim">
              {first.why}
            </p>
          ) : null}
          <div className="mt-3 rounded-[16px] border border-line bg-card px-1.5 py-1">
            {rows.map((row) => (
              <AudioRowTile
                key={`${row.source ?? "row"}-${row.id}`}
                row={row}
                rows={rows}
              />
            ))}
          </div>
          <div ref={foot} />
          {isFetchingNextPage ? (
            <div className="flex justify-center py-5">
              <LoaderCircle
                className="size-5 animate-spin text-dim"
                aria-hidden
              />
            </div>
          ) : hasNextPage ? (
            <div className="h-6" />
          ) : (
            <p className="py-5 text-center text-[12px] text-dim">
              {tr("That is everything on this shelf.")}
            </p>
          )}
        </>
      )}
    </section>
  );
}

export function AudioPage() {
  const [typed, setTyped] = useState("");
  const [asked, setAsked] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [recentWords, setRecentWords] = useState<string[]>(readRecentSearches);
  const [createOpen, setCreateOpen] = useState(false);
  const [name, setName] = useState("");
  const [cover, setCover] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);
  const [linkOpen, setLinkOpen] = useState(false);
  const [linkValue, setLinkValue] = useState("");
  const [moreRow, setMoreRow] = useState<AudioRow | null>(null);
  const [pickTrack, setPickTrack] = useState<AudioRow | null>(null);
  const newShelfFor = useRef<AudioRow | null>(null);
  const [addingTo, setAddingTo] = useState<string | null>(null);
  const [postOpen, setPostOpen] = useState(false);
  const [lastVolume, setLastVolume] = useState(0.9);
  const [panel, setPanel] = useState<AudioPanelChoice | null>(null);
  const [panelReady, setPanelReady] = useState(false);
  const [category, setCategory] = useState<AudioCategory | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const searchBox = useRef<HTMLDivElement>(null);
  const pause = useRef<number | null>(null);
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const player = usePlayer();
  const { user } = useAuth();
  const { toast } = useToast();
  const downloads = useDownloads();

  const home = useQuery({
    queryKey: ["audio-home"],
    queryFn: () => audioService.home(),
    staleTime: 120_000,
    refetchOnWindowFocus: true,
    refetchOnReconnect: true,
  });
  const catalogue = useQuery<AudioCatalogue>({
    queryKey: ["audio-categories"],
    queryFn: () => audioService.categories(),
    staleTime: 300_000,
    retry: false,
  });
  const drops = useQuery({
    queryKey: ["audio-feed", "section"],
    queryFn: () => audioService.feed({ limit: 8 }),
    staleTime: 60_000,
  });
  const search = useQuery({
    queryKey: ["audio-search", asked],
    queryFn: () => audioService.search(asked),
    enabled: searchOpen && asked.length > 0,
    staleTime: 20_000,
  });

  useEffect(() => {
    if (!searchOpen) return;
    const onDown = (event: PointerEvent) => {
      if (!searchBox.current?.contains(event.target as Node)) {
        setSearchOpen(false);
        setActive(-1);
      }
    };
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, [searchOpen]);

  const setBarHidden = player.setBarHidden;

  useEffect(() => {
    setBarHidden(Boolean(panel));
    return () => setBarHidden(false);
  }, [panel, setBarHidden]);

  useEffect(() => {
    if (panel) setPanelReady(true);
  }, [panel]);

  useEffect(() => {
    if (pause.current) window.clearTimeout(pause.current);
    if (!typed.trim()) {
      setAsked("");
      return;
    }
    pause.current = window.setTimeout(() => setAsked(typed.trim()), 260);
    return () => {
      if (pause.current) window.clearTimeout(pause.current);
    };
  }, [typed]);

  const hero = home.data?.hero ?? null;
  const playlists = home.data?.playlists ?? [];
  const recent = home.data?.recent ?? [];
  const podcasts = home.data?.podcasts ?? [];
  const artists = home.data?.artists ?? [];
  const board: AudioBoard | undefined = home.data?.trending;
  const recoRows = drops.data?.rows ?? [];
  const mine = playlists.filter((playlist) => playlist.mine);
  const given = playlists.filter(
    (playlist) => !playlist.mine && playlist.shared,
  );
  const theirs = playlists.filter(
    (playlist) => !playlist.mine && !playlist.shared,
  );
  const held = useQuery({
    queryKey: [
      "audio-playlist-keys",
      mine.map((one) => `${one.id}:${one.count ?? 0}`).join(","),
    ],
    queryFn: async () => {
      const keys: Record<string, true> = {};
      const details = await Promise.all(
        mine.map((one) => audioService.playlist(String(one.id))),
      );
      details.forEach((detail, index) => {
        const id = String(mine[index]?.id ?? "");
        detail.tracks.forEach((row) => {
          keys[`${id}|${trackKey(row)}`] = true;
        });
      });
      return keys;
    },
    enabled: Boolean(pickTrack) && mine.length > 0,
    staleTime: 60_000,
  });
  const recentTitle =
    home.data?.recent_source === "mine" ? "Recently played" : "Start here";
  const featured = player.current ?? hero;
  const featuredPlaying = Boolean(player.current && player.playing);
  const heroLabel =
    home.data?.hero_source === "fresh" ? "Start here" : "Last played";
  const featuredLabel = player.current
    ? player.playing
      ? "Now playing"
      : "Paused"
    : heroLabel;
  const categories = (catalogue.data?.categories ?? []).filter(
    (one) => one.key !== "viral",
  );
  const leading = board?.boards?.find((chart) => chart.rows.length > 0);
  const empty =
    !hero &&
    !recent.length &&
    !playlists.length &&
    !leading &&
    !(board?.creators ?? []).length;

  async function invalidate() {
    await queryClient.invalidateQueries({ queryKey: ["audio-home"] });
    await queryClient.invalidateQueries({ queryKey: ["audio-playlist-keys"] });
  }

  function playHero() {
    if (!featured) return;
    if (player.current?.id === featured.id) {
      player.toggle();
      return;
    }
    player.play(featured, recent.length ? recent : [featured]);
    setPanel({ kind: "player", source: featuredLabel });
  }

  function openRow(row: AudioRow, rows: AudioRow[], source?: string) {
    setPanel({ kind: "player", source });
    player.play(rowTrack(row), rowQueue(rows));
  }

  function openPlaylist(playlist: Playlist) {
    setPanel({ kind: "playlist", playlist });
  }

  function addTrackToPlaylist(track: Track) {
    setPickTrack({
      id: track.id,
      title: track.title,
      name: track.title,
      artist: track.artist,
      kind: track.kind,
      source: track.source,
      seed: track.seed,
      seconds: track.seconds,
      cover: track.cover,
    });
  }

  function openDeck(row: AudioRow) {
    const index = recoRows.findIndex(
      (one) => String(one.id) === String(row.id),
    );
    setPanel({
      kind: "drops",
      rows: index > 0 ? recoRows.slice(index) : recoRows,
      start: 0,
      next: drops.data?.next,
      hasMore: Boolean(drops.data?.has_more),
    });
  }

  const featuredCurrent = Boolean(
    featured && player.current?.id === featured.id,
  );
  const featuredTime = featuredCurrent ? player.time : 0;
  const featuredLength =
    featuredCurrent && player.duration > 0
      ? player.duration
      : (featured?.seconds ?? 0);
  const featuredProgress =
    featuredLength > 0 ? Math.min(1, featuredTime / featuredLength) : 0;
  const featuredLiked =
    featured && home.data?.hero?.id === featured.id
      ? home.data.hero.liked
      : featured
        ? home.data?.recent?.find(
            (one) => String(one.id) === String(featured.id),
          )?.liked
        : undefined;
  const muted = player.volume <= 0.001;
  const queue = player.queue.length ? player.queue : recent;
  const queueAt = queue.findIndex((one) => one.id === featured?.id);
  const nextUp = (
    queueAt >= 0
      ? [...queue.slice(queueAt + 1), ...queue.slice(0, queueAt)]
      : queue
  ).slice(0, 4);

  function seekHero(ratio: number) {
    if (!featured) return;
    if (!featuredCurrent) {
      player.play(featured, recent.length ? recent : [featured]);
      return;
    }
    player.seek(
      Math.max(0, ratio) * (player.duration || featured.seconds || 0),
    );
  }

  function toggleMute() {
    if (muted) {
      player.setVolume(lastVolume || 0.9);
      return;
    }
    setLastVolume(player.volume);
    player.setVolume(0);
  }

  async function createPlaylist() {
    if (!name.trim()) {
      toast({ title: tr("Give the playlist a name"), tone: "error" });
      return;
    }
    setSaving(true);
    try {
      let coverId: string | undefined;
      if (cover) coverId = (await uploadAsset(cover, { kind: "image" })).id;
      const made = await audioService.createPlaylist({
        name: name.trim(),
        cover: coverId ?? null,
      });
      const forTrack = newShelfFor.current;
      newShelfFor.current = null;
      let added = false;
      if (forTrack) {
        try {
          await audioService.addTrack(
            made.playlist.id,
            forTrack.id,
            forTrack.source === "drop",
          );
          added = true;
        } catch {
          added = false;
        }
      }
      await invalidate();
      setCreateOpen(false);
      setName("");
      setCover(null);
      if (forTrack) {
        toast(
          added
            ? { title: "Added to the new playlist", tone: "success" }
            : {
                title: "Playlist made",
                description: "The track did not go on it.",
                tone: "error",
              },
        );
        return;
      }
      toast({ title: tr("Playlist made"), tone: "success" });
      navigate(`/app/audio/${made.playlist.id}`);
    } catch (error) {
      toast({
        title: tr("Could not make that playlist"),
        description: error instanceof Error ? error.message : "Try again.",
        tone: "error",
      });
    } finally {
      setSaving(false);
    }
  }

  async function addToPlaylist(playlist: Playlist) {
    if (!pickTrack || addingTo) return;
    setAddingTo(playlist.id);
    try {
      await audioService.addTrack(
        playlist.id,
        pickTrack.id,
        pickTrack.source === "drop",
      );
      await invalidate();
      toast({ title: tr("Added to the playlist"), tone: "success" });
      setPickTrack(null);
    } catch (error) {
      toast({
        title: tr("Could not add that track"),
        description: error instanceof Error ? error.message : "Try again.",
        tone: "error",
      });
    } finally {
      setAddingTo(null);
    }
  }

  function openLink() {
    const token = linkToken(linkValue);
    if (!token) {
      toast({ title: tr("That is not a link."), tone: "error" });
      return;
    }
    setLinkOpen(false);
    setLinkValue("");
    navigate(`/s/${encodeURIComponent(token)}`);
  }

  function searchArtist(artist: string) {
    setMoreRow(null);
    pickSearch(artist);
    setSearchOpen(true);
  }

  function openCategory(category: AudioCategory) {
    setCategory((current) => (current?.key === category.key ? null : category));
  }

  const words = asked.trim();
  const found = search.data;

  function pickSearch(word: string) {
    setTyped(word);
    setAsked(word);
    rememberSearch(word);
    setRecentWords(readRecentSearches());
    setActive(-1);
  }

  type Entry = { key: string; node: ReactNode; run: () => void };
  const entries: Entry[] = [];
  if (!words) {
    recentWords.forEach((word) => {
      entries.push({
        key: `recent-${word}`,
        node: <SuggestionRow word={word} />,
        run: () => pickSearch(word),
      });
    });
  } else {
    const suggestions = [
      ...new Set(
        [
          ...(found?.people ?? []).map((one) => one.name),
          ...(found?.tracks ?? []).map((one) => one.artist),
        ].filter((one): one is string => Boolean(one && one.trim())),
      ),
    ]
      .filter((one) => one.toLowerCase() !== words.toLowerCase())
      .slice(0, 3);
    const queue = (found?.tracks ?? []).map((one) =>
      rowTrack({ ...one, source: one.source ?? "catalogue" }),
    );

    suggestions.forEach((word) => {
      entries.push({
        key: `suggest-${word}`,
        node: <SuggestionRow word={word} />,
        run: () => pickSearch(word),
      });
    });
    (found?.people ?? []).slice(0, 3).forEach((person) => {
      entries.push({
        key: `person-${person.id}`,
        node: <PersonResult person={person} />,
        run: () => {
          rememberSearch(words);
          setRecentWords(readRecentSearches());
          setSearchOpen(false);
          navigate(`/app/u/${person.username ?? ""}`);
        },
      });
    });
    (found?.playlists ?? []).slice(0, 3).forEach((playlist) => {
      entries.push({
        key: `playlist-${playlist.id}`,
        node: <PlaylistResult playlist={playlist} />,
        run: () => {
          rememberSearch(words);
          setRecentWords(readRecentSearches());
          setSearchOpen(false);
          navigate(`/app/audio/${playlist.id}`);
        },
      });
    });
    (found?.tracks ?? []).slice(0, 6).forEach((track) => {
      const row = { ...track, source: track.source ?? "catalogue" } as AudioRow;
      const play = () => {
        rememberSearch(words);
        setRecentWords(readRecentSearches());
        player.play(rowTrack(row), queue);
      };
      entries.push({
        key: `track-${track.id}`,
        node: (
          <TrackResult
            row={row}
            onPlay={play}
            onAdd={() => setPickTrack(row)}
          />
        ),
        run: play,
      });
    });
  }

  function onSearchKey(event: ReactKeyboardEvent<HTMLInputElement>) {
    if (event.key === "Escape") {
      event.preventDefault();
      setSearchOpen(false);
      setActive(-1);
      return;
    }
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      if (!entries.length) return;
      event.preventDefault();
      setActive((current) => {
        const step = event.key === "ArrowDown" ? 1 : -1;
        const next = current + step;
        if (next < 0) return entries.length - 1;
        if (next >= entries.length) return 0;
        return next;
      });
      return;
    }
    if (event.key === "Enter") {
      event.preventDefault();
      if (active >= 0 && entries[active]) {
        entries[active].run();
        return;
      }
      const word = typed.trim();
      if (word) {
        setAsked(word);
        rememberSearch(word);
        setRecentWords(readRecentSearches());
      }
    }
  }

  const searchPanel = searchOpen ? (
    <div className="absolute left-0 right-0 top-[calc(100%+8px)] z-50 overflow-hidden rounded-[10px] border border-line bg-card shadow-[0_20px_48px_-24px_color-mix(in_srgb,var(--ink)_45%,transparent)]">
      <div className="max-h-[min(70vh,520px)] overflow-y-auto p-1.5 scroll-thin">
        {entries.map((entry, index) => (
          <div
            key={entry.key}
            role="option"
            aria-selected={index === active}
            onMouseEnter={() => setActive(index)}
            onClick={entry.run}
            className={cn(
              "cursor-pointer rounded-[10px] transition-colors duration-150",
              index === active &&
                "bg-[color-mix(in_srgb,var(--ink)_5%,transparent)]",
            )}
          >
            {entry.node}
          </div>
        ))}
        {words && search.isLoading ? (
          <div className="flex justify-center py-6">
            <LoaderCircle className="size-4 animate-spin text-dim" />
          </div>
        ) : null}
        {!words && !entries.length ? (
          <p className="px-3 py-6 text-center text-[12.5px] text-dim">
            {tr("Type to search songs, shows and people.")}
          </p>
        ) : null}
        {words && !search.isLoading && !entries.length ? (
          <p className="px-3 py-6 text-center text-[12.5px] text-dim">
            {tr("Nothing for “")}{words}{tr("”.")}
          </p>
        ) : null}
      </div>
      <div className="flex items-center justify-between border-t border-line px-3 py-2 text-[10.5px] text-dim">
        <span>{tr("↑↓ to move")}</span>
        <span>{tr("Enter to open · Esc to close")}</span>
      </div>
    </div>
  ) : null;

  return (
    <div className="min-h-dvh text-ink">
      <header className="sticky top-0 z-30 border-b border-line bg-[color-mix(in_srgb,var(--page)_92%,transparent)] backdrop-blur-xl">
        <div className="mx-auto flex h-14 w-full max-w-[1600px] items-center gap-3 px-4 sm:px-6 lg:px-8">
          <Link
            to={user ? `/app/u/${user.username}` : "/app"}
            aria-label={tr("Your profile")} title={tr("Your profile")}
            className="hidden shrink-0 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 sm:block"
          >
            <Avatar user={user} name={user?.name} size={36} />
          </Link>
          <h1 className="hidden min-w-0 shrink-0 truncate text-[22px] font-semibold tracking-[-0.02em] sm:block">
            {tr("Wave")}
          </h1>
          <div className="ml-auto flex min-w-0 flex-1 items-center justify-end gap-2 sm:gap-3">
            <div
              ref={searchBox}
              className="relative min-w-0 flex-1 sm:max-w-[420px]"
            >
              <div className="flex h-10 items-center gap-2.5 rounded-full border border-line bg-card px-3 focus-within:border-accent/50">
                <Search className="size-5 shrink-0 text-dim" aria-hidden />
                <input
                  value={typed}
                  onChange={(event) => {
                    setTyped(event.target.value);
                    setSearchOpen(true);
                    setActive(-1);
                  }}
                  onFocus={() => setSearchOpen(true)}
                  onKeyDown={onSearchKey}
                  placeholder={tr("Search songs, shows, people")}
                  className="h-full min-w-0 flex-1 bg-transparent text-[13.5px] outline-none placeholder:text-dim"
                  autoComplete="off"
                  spellCheck={false}
                  aria-label={tr("Search the catalogue")} title={tr("Search the catalogue")}
                  aria-expanded={searchOpen}
                />
                {typed ? (
                  <button
                    type="button"
                    onClick={() => {
                      setTyped("");
                      setAsked("");
                      setActive(-1);
                    }}
                    className="flex size-6 shrink-0 items-center justify-center rounded-full text-dim transition-colors duration-150 hover:text-ink"
                    aria-label={tr("Clear search")} title={tr("Clear search")}
                  >
                    <X className="size-4" />
                  </button>
                ) : null}
              </div>
              {searchPanel}
            </div>
            <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
              <Link
                to="/app/audio/studio"
                className="hidden size-10 items-center justify-center rounded-full text-dim transition-colors duration-150 hover:bg-ink-6 hover:text-ink lg:flex"
                aria-label={tr("Your studio")} title={tr("Your studio")}
              >
                <BarChart3 className="size-[19px]" />
              </Link>
              <button
                type="button"
                onClick={() => setLinkOpen(true)}
                className="hidden size-10 items-center justify-center rounded-full text-dim transition-colors duration-150 hover:bg-ink-6 hover:text-ink lg:flex"
                aria-label={tr("Open a playlist link")} title={tr("Open a playlist link")}
              >
                <Link2 className="size-[19px]" />
              </button>
              <button
                type="button"
                onClick={() => setPanel({ kind: "downloads" })}
                className="relative flex size-10 shrink-0 items-center justify-center rounded-full text-dim transition-colors duration-150 hover:bg-ink-6 hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
                aria-label={tr("Downloaded")}
                title={tr("Downloaded")}
              >
                <Download className="size-[19px]" aria-hidden />
                {downloads.length ? (
                  <span className="absolute right-1 top-1 flex h-[15px] min-w-[15px] items-center justify-center rounded-full bg-accent px-1 text-[9px] font-semibold leading-none text-on-accent">
                    {downloads.length}
                  </span>
                ) : null}
              </button>
              <Button
                size="sm"
                className="h-10 w-10 min-h-10 shrink-0 rounded-full px-0 sm:w-auto sm:px-2.5"
                onClick={() => setPostOpen(true)}
                icon={<Plus className="size-[18px]" aria-hidden />}
                aria-label={tr("Add post")} title={tr("Add post")}
              >
                <span className="hidden text-[13.5px] sm:inline">{tr("Add Post")}</span>
              </Button>
            </div>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-[1600px] px-1 pb-[calc(104px+env(safe-area-inset-bottom,0px))] md:pb-16 lg:px-2">
        <div className={cn("flex items-start", panel ? "gap-2" : undefined)}>
          <div className="min-w-0 flex-1">
            {home.isLoading ? (
              <PageSkeleton rows={3} />
            ) : home.isError ? (
              <div className="mt-6 rounded-[20px] border border-line bg-card">
                <ErrorState
                  error={home.error}
                  onRetry={() => void home.refetch()}
                />
              </div>
            ) : (
              <>
                {featured ? (
                  <section className="mt-2 overflow-hidden rounded-[16px] border border-line bg-card">
                    <div
                      className={cn(
                        "grid gap-6 p-2 sm:p-3 lg:grid-cols-[200px_minmax(0,1fr)_260px] lg:items-center lg:gap-[32px]",
                        panel && "xl:grid-cols-[180px_minmax(0,1fr)]",
                      )}
                    >
                      <div className="mx-auto w-[200px] max-w-full">
                        <button
                          type="button"
                          onClick={playHero}
                          className="group relative block w-full rounded-xl shadow-[0_8px_20px_-26px_rgb(19_19_26_/_0.55)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
                          aria-label={
                            featuredPlaying
                              ? "Pause"
                              : `Play ${trackLine(featured)}`
                          } title={
                            featuredPlaying
                              ? "Pause"
                              : `Play ${trackLine(featured)}`
                          }
                        >
                          <span className="block aspect-square w-full overflow-hidden rounded-xl">
                            <Artwork row={featured} />
                          </span>
                          <span
                            className={cn(
                              "absolute inset-0 flex items-center justify-center rounded-xl bg-[rgb(10_10_16_/_0.26)] transition-opacity duration-150",
                              featuredPlaying
                                ? "opacity-100"
                                : "opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100",
                            )}
                          >
                            {featuredPlaying ? (
                              <span
                                className="flex h-10 items-end gap-[3px] rounded-full bg-[rgb(10_10_16_/_0.42)] px-4 py-2 backdrop-blur-sm"
                                aria-hidden
                              >
                                {[45, 72, 100, 58, 86].map((height, index) => (
                                  <span
                                    key={index}
                                    className="w-[4px] rounded-full bg-accent"
                                    style={{
                                      height: `${height}%`,
                                      transformOrigin: "bottom",
                                      animation: `voice-dance 700ms ease-in-out ${index * 110}ms infinite`,
                                    }}
                                  />
                                ))}
                              </span>
                            ) : (
                              <span className="flex size-12 items-center justify-center rounded-full bg-accent text-on-accent">
                                <Play
                                  className="ml-0.5 size-5 fill-current"
                                  aria-hidden
                                />
                              </span>
                            )}
                          </span>
                        </button>
                      </div>

                      <div className="min-w-0">
                        <h2 className="mt-1 line-clamp-2 break-words text-[24px] font-semibold leading-[1.12] tracking-[-0.02em] sm:text-[28px]">
                          {trackLine(featured)}
                        </h2>
                        <p className="mt-0.5 truncate text-[13px] text-dim">
                          {trackUnder(featured)}
                        </p>

                        <SeekWave
                          seed={seedOf(featured.seed)}
                          progress={featuredProgress}
                          playing={featuredPlaying}
                          onSeek={seekHero}
                          className="mt-1 h-[70px] w-full"
                        />
                        <div className="mt-0.5 flex w-full items-center justify-between text-[11px] tabular-nums text-dim">
                          <span>{duration(featuredTime)}</span>
                          <span>{duration(featuredLength)}</span>
                        </div>

                        <div className="mt-1 flex flex-wrap items-center gap-3">
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => player.previous()}
                              className="flex size-10 items-center justify-center rounded-full border border-line text-ink transition-colors duration-150 hover:border-accent/40 hover:text-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
                              aria-label={tr("Previous")} title={tr("Previous")}
                            >
                              <SkipBack
                                className="size-4 fill-current"
                                aria-hidden
                              />
                            </button>
                            <button
                              type="button"
                              onClick={playHero}
                              className="flex size-11 items-center justify-center rounded-full bg-accent text-on-accent transition-transform duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
                              aria-label={
                                featuredPlaying
                                  ? "Pause"
                                  : `Play ${trackLine(featured)}`
                              } title={
                                featuredPlaying
                                  ? "Pause"
                                  : `Play ${trackLine(featured)}`
                              }
                            >
                              {featuredPlaying ? (
                                <Pause
                                  className="size-[18px] fill-current"
                                  aria-hidden
                                />
                              ) : (
                                <Play
                                  className="ml-0.5 size-[18px] fill-current"
                                  aria-hidden
                                />
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() => player.next()}
                              className="flex size-10 items-center justify-center rounded-full border border-line text-ink transition-colors duration-150 hover:border-accent/40 hover:text-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
                              aria-label={tr("Next")} title={tr("Next")}
                            >
                              <SkipForward
                                className="size-4 fill-current"
                                aria-hidden
                              />
                            </button>
                          </div>
                          <RowLike
                            id={featured.id}
                            liked={
                              typeof featuredLiked === "boolean"
                                ? featuredLiked
                                : featured.liked
                            }
                            drop={
                              featured.source === "drop" ||
                              featured.kind === "sound"
                            }
                            size="lg"
                          />
                          <span className="text-[12px] tabular-nums text-dim">
                            {playCount(featured.plays)}
                          </span>
                          <div className="group/vol ml-auto hidden items-center sm:flex">
                            <button
                              type="button"
                              onClick={toggleMute}
                              className="flex size-9 shrink-0 items-center justify-center rounded-full text-dim transition-colors duration-150 hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
                              aria-label={muted ? "Unmute" : "Mute"} title={muted ? "Unmute" : "Mute"}
                              aria-pressed={muted}
                            >
                              {muted ? (
                                <VolumeX className="size-[18px]" aria-hidden />
                              ) : (
                                <Volume2 className="size-[18px]" aria-hidden />
                              )}
                            </button>
                            <span className="block max-w-0 overflow-hidden opacity-0 transition-[max-width,opacity] duration-200 ease-out group-hover/vol:max-w-24 group-hover/vol:opacity-100 group-focus-within/vol:max-w-24 group-focus-within/vol:opacity-100">
                              <LevelBar
                                value={player.volume}
                                onChange={player.setVolume}
                                label="Volume"
                              />
                            </span>
                          </div>
                        </div>
                      </div>

                      {nextUp.length && !panel ? (
                        <div className="hidden min-w-0 lg:block">
                          <p className="text-[11.5px] font-medium text-dim">
                            {tr("Up next")}
                          </p>
                          <div className="mt-2">
                            {nextUp.map((one) => (
                              <button
                                key={one.id}
                                type="button"
                                onClick={() => player.play(one, queue)}
                                className="flex w-full items-center gap-2.5 rounded-lg p-1 text-left transition-colors duration-150 hover:bg-[color-mix(in_srgb,var(--ink)_4%,transparent)]"
                              >
                                <Sleeve row={one} size={36} radius={6} />
                                <span className="min-w-0 flex-1">
                                  <span className="block truncate text-[12.5px] font-medium">
                                    {one.title}
                                  </span>
                                  <span className="block truncate text-[11px] text-dim">
                                    {one.artist}
                                  </span>
                                </span>
                              </button>
                            ))}
                          </div>
                        </div>
                      ) : null}
                    </div>
                  </section>
                ) : null}

                {categories.length ? (
                  <div className="mt-2 flex flex-wrap gap-2">
                    {categories.map((one) => {
                      const emptyShelf = one.total <= 0;
                      const active = category?.key === one.key;
                      return (
                        <button
                          key={one.key}
                          type="button"
                          onClick={() => openCategory(one)}
                          title={emptyShelf ? "Nothing here yet" : undefined}
                          aria-pressed={active}
                          className={cn(
                            "rounded-full border px-3.5 py-1.5 text-[12.5px] font-semibold transition-colors duration-150",
                            active
                              ? "border-accent/50 bg-[color-mix(in_srgb,var(--accent)_12%,transparent)] text-accent"
                              : emptyShelf
                                ? "border-line text-dim"
                                : "border-line text-ink hover:border-accent/40 hover:text-accent",
                          )}
                        >
                          {one.title}
                        </button>
                      );
                    })}
                  </div>
                ) : null}

                {category ? (
                  <CategoryShelf
                    key={`${category.key}-${catalogue.data?.current ?? ""}`}
                    category={category}
                    languages={catalogue.data?.languages ?? []}
                    moods={catalogue.data?.moods ?? []}
                    current={catalogue.data?.current ?? ""}
                    onClose={() => setCategory(null)}
                  />
                ) : empty ? (
                  <div className="mt-6 rounded-[20px] border border-line bg-card">
                    <EmptyState
                      icon={<Headphones className="size-6" />}
                      title={tr("Nothing on the shelves")}
                      body="The catalogue is empty. Look again in a moment."
                      action={
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => void home.refetch()}
                        >
                          {tr("Look again")}
                        </Button>
                      }
                    />
                  </div>
                ) : (
                  <>
                    {leading ? (
                      <section className="mt-4">
                        <Heading
                          action="See all"
                          onAction={() => navigate("/app/audio/board")}
                        >
                          {tr("Trending now")}
                        </Heading>
                        <div
                          className={cn(
                            "no-scrollbar -mx-4 flex gap-3 overflow-x-auto px-4 sm:-mx-6 sm:px-6",
                            panel ? "xl:mx-0 xl:px-0" : "lg:-mx-8 lg:px-8",
                          )}
                        >
                          {leading.rows.slice(0, 10).map((row, index) => (
                            <RankCard
                              key={row.id}
                              row={row}
                              rank={index + 1}
                              onOpen={(one) =>
                                openRow(one, leading.rows, "Trending now")
                              }
                            />
                          ))}
                        </div>
                      </section>
                    ) : null}

                    {recoRows.length ? (
                      <section className="mt-5">
                        <Heading>{tr("Wave drops")}</Heading>
                        <div className="grid grid-cols-2 gap-x-2 gap-y-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
                          {recoRows.map((row) => (
                            <ShelfCard
                              key={row.id}
                              row={row}
                              onOpen={(one) => openDeck(one)}
                            />
                          ))}
                        </div>
                      </section>
                    ) : null}

                    {user ? (
                      <section className="mt-5">
                        <Heading>{tr("Your playlists")}</Heading>
                        <div className="grid grid-cols-2 gap-x-2 gap-y-4 sm:grid-cols-3 lg:grid-cols-5 xl:grid-cols-6">
                          <NewPlaylistTile
                            onClick={() => setCreateOpen(true)}
                          />
                          {mine.map((playlist) => (
                            <PlaylistTile
                              key={playlist.id}
                              playlist={playlist}
                              onOpen={() => openPlaylist(playlist)}
                            />
                          ))}
                        </div>
                      </section>
                    ) : null}

                    {given.length ? (
                      <section className="mt-5">
                        <Heading>{tr("Shared with you")}</Heading>
                        <div className="grid grid-cols-2 gap-x-4 gap-y-5 sm:grid-cols-3 lg:grid-cols-5 xl:grid-cols-6">
                          {given.map((playlist) => (
                            <PlaylistTile
                              key={playlist.id}
                              playlist={playlist}
                              onOpen={() => openPlaylist(playlist)}
                            />
                          ))}
                        </div>
                      </section>
                    ) : null}

                    {theirs.length ? (
                      <section className="mt-5">
                        <Heading>{tr("Playlists")}</Heading>
                        <div className="grid grid-cols-2 gap-x-4 gap-y-5 sm:grid-cols-3 lg:grid-cols-5 xl:grid-cols-6">
                          {theirs.map((playlist) => (
                            <PlaylistTile
                              key={playlist.id}
                              playlist={playlist}
                              onOpen={() => openPlaylist(playlist)}
                            />
                          ))}
                        </div>
                      </section>
                    ) : null}

                    {recent.length ? (
                      <section className="mt-5">
                        <Heading
                          action="Play all"
                          onAction={() => {
                            const first = recent[0];
                            if (first) player.play(first, recent);
                          }}
                        >
                          {recentTitle}
                        </Heading>
                        <div className="grid gap-x-10 lg:grid-cols-2">
                          {recent.map((track) => (
                            <TrackRow
                              key={track.id}
                              row={{ ...track, source: track.source ?? "catalogue" }}
                              rows={recent.map((one) => ({
                                ...one,
                                source: one.source ?? "catalogue",
                              }))}
                              onMore={(row) => setMoreRow(row)}
                            />
                          ))}
                        </div>
                      </section>
                    ) : null}

                    {podcasts.length ? (
                      <section className="mt-5">
                        <Heading>{tr("Podcasts")}</Heading>
                        <div className="grid gap-x-10 lg:grid-cols-2">
                          {podcasts.map((track) => (
                            <TrackRow
                              key={track.id}
                              row={{ ...track, source: track.source ?? "catalogue" }}
                              rows={podcasts.map((one) => ({
                                ...one,
                                source: one.source ?? "catalogue",
                              }))}
                              onMore={(row) => setMoreRow(row)}
                            />
                          ))}
                        </div>
                      </section>
                    ) : null}

                    {artists.length ? (
                      <section className="mt-5">
                        <Heading>{tr("Artists")}</Heading>
                        <div className="grid grid-cols-4 gap-4 sm:grid-cols-5 lg:grid-cols-6 xl:grid-cols-8">
                          {artists.map((artist, index) =>
                            artist.slug ? (
                              <MakerTile
                                key={artist.slug || artist.name || index}
                                name={artist.name}
                                under={playCount(artist.listeners).replace(
                                  " plays",
                                  " monthly",
                                )}
                                to={`/app/audio/artist/${encodeURIComponent(artist.slug)}`}
                              />
                            ) : (
                              <MakerTile
                                key={artist.name || index}
                                name={artist.name}
                                under={playCount(artist.listeners).replace(
                                  " plays",
                                  " monthly",
                                )}
                                onClick={() => searchArtist(artist.name)}
                              />
                            ),
                          )}
                        </div>
                      </section>
                    ) : null}

                    {board?.creators?.length ? (
                      <section className="mt-5">
                        <Heading>
                          {artists.length ? "Makers" : "Artists"}
                        </Heading>
                        <div className="grid grid-cols-5 gap-4 sm:grid-cols-6 lg:grid-cols-10 xl:grid-cols-12">
                          {board.creators.map((person) => (
                            <MakerTile
                              key={person.id}
                              name={person.name}
                              under={`${count(person.plays)} ${person.plays === 1 ? "play" : "plays"}`}
                              avatar={person.avatar ?? undefined}
                              to={`/app/u/${encodeURIComponent(person.username)}/posts?tab=audios`}
                            />
                          ))}
                        </div>
                      </section>
                    ) : null}
                  </>
                )}
              </>
            )}
          </div>
          {panelReady ? (
            <Suspense fallback={null}>
              <AudioPanel
                choice={panel}
                onClose={() => setPanel(null)}
                onAddToPlaylist={addTrackToPlaylist}
                onShowPlayer={() => setPanel({ kind: "player" })}
              />
            </Suspense>
          ) : null}
        </div>
      </main>

      <Modal
        open={createOpen}
        onClose={() => {
          setCreateOpen(false);
          newShelfFor.current = null;
        }}
        title={tr("New playlist")}
        description="A name and, if you like, a cover."
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setCreateOpen(false)}>
              {tr("Cancel")}
            </Button>
            <Button onClick={() => void createPlaylist()} loading={saving}>
              {tr("Make it")}
            </Button>
          </div>
        }
      >
        <div className="space-y-4 px-5 py-4">
          <label className="block">
            <span className="mb-1.5 block text-[11px] font-semibold text-dim">
              {tr("Name")}
            </span>
            <input
              value={name}
              onChange={(event) => setName(event.target.value)}
              maxLength={400}
              placeholder={tr("Late night")}
              className="min-h-10 w-full rounded-control border border-line bg-card px-4 py-3 text-ink transition-[border-color,box-shadow] duration-[160ms] placeholder:text-dim-80 focus:border-accent focus:shadow-field-focus focus:outline-none"
            />
          </label>
          <div>
            <span className="mb-1.5 block text-[11px] font-semibold text-dim">
              {tr("Cover")}
            </span>
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="flex w-full items-center gap-3 rounded-[14px] border border-dashed border-line p-3 text-left transition-colors duration-150 hover:border-accent/40"
            >
              <span className="flex size-12 items-center justify-center rounded-[12px] bg-[var(--accent-soft)] text-accent">
                <ListMusic className="size-5" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[12px] font-semibold">
                  {cover ? cover.name : "Choose a picture"}
                </span>
                <span className="block text-[10px] text-dim">
                  {tr("Optional · up to 16 MB")}
                </span>
              </span>
            </button>
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(event) => setCover(event.target.files?.[0] ?? null)}
            />
          </div>
        </div>
      </Modal>

      <Modal
        open={linkOpen}
        onClose={() => setLinkOpen(false)}
        title={tr("A playlist link")}
        description="Paste the whole link. A link somebody sent works without an account."
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setLinkOpen(false)}>
              {tr("Cancel")}
            </Button>
            <Button onClick={openLink}>{tr("Open")}</Button>
          </div>
        }
      >
        <div className="px-5 py-4">
          <input
            value={linkValue}
            onChange={(event) => setLinkValue(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") openLink();
            }}
            autoFocus
            maxLength={300}
            placeholder={tr("https://.../s/...")}
            className="min-h-10 w-full rounded-control border border-line bg-card px-4 py-3 text-ink transition-[border-color,box-shadow] duration-[160ms] placeholder:text-dim-80 focus:border-accent focus:shadow-field-focus focus:outline-none"
            autoComplete="off"
            spellCheck={false}
          />
        </div>
      </Modal>

      <Modal
        open={Boolean(moreRow)}
        onClose={() => setMoreRow(null)}
        title={moreRow ? (moreRow.title ?? moreRow.name) : undefined}
        description={moreRow?.artist}
      >
        {moreRow ? (
          <div className="p-2 pb-3">
            <div className="flex items-center gap-3 px-3 py-2">
              <Sleeve row={moreRow} size={44} radius={12} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-[14px] font-semibold">
                  {moreRow.title ?? moreRow.name}
                </p>
                <p className="truncate text-[12px] text-dim">
                  {moreRow.artist}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                setPickTrack(moreRow);
                setMoreRow(null);
              }}
              className="flex w-full items-center gap-3 rounded-[12px] px-3 py-3 text-left transition-colors duration-150 hover:bg-[color-mix(in_srgb,var(--ink)_5%,transparent)]"
            >
              <ListMusic className="size-[18px] text-dim" />
              <span>
                <span className="block text-[13px] font-semibold">
                  {tr("Add to a playlist")}
                </span>
                <span className="block text-[11.5px] text-dim">
                  {tr("Yours, or a new one named here.")}
                </span>
              </span>
            </button>
            {moreRow.artist ? (
              <button
                type="button"
                onClick={() => searchArtist(moreRow.artist ?? "")}
                className="flex w-full items-center gap-3 rounded-[12px] px-3 py-3 text-left transition-colors duration-150 hover:bg-[color-mix(in_srgb,var(--ink)_5%,transparent)]"
              >
                <UserRound className="size-[18px] text-dim" />
                <span className="text-[13px] font-semibold">
                  {tr("More from")} {moreRow.artist}
                </span>
              </button>
            ) : null}
          </div>
        ) : null}
      </Modal>

      <Modal
        open={Boolean(pickTrack)}
        onClose={() => setPickTrack(null)}
        title={tr("Add to a playlist")}
        description={
          pickTrack
            ? `Where should “${pickTrack.title ?? pickTrack.name}” go?`
            : undefined
        }
      >
        <div className="p-2 pb-3">
          {mine.length ? (
            <>
              {mine.map((playlist) => {
                const already = Boolean(
                  held.data?.[
                    `${playlist.id}|${pickTrack ? trackKey(pickTrack) : ""}`
                  ],
                );
                return (
                  <button
                    key={playlist.id}
                    type="button"
                    disabled={addingTo !== null || already || held.isLoading}
                    onClick={() => void addToPlaylist(playlist)}
                    title={already ? "Already on this playlist" : undefined}
                    className="flex w-full items-center gap-3 rounded-[12px] px-3 py-2.5 text-left transition-colors duration-150 hover:bg-[color-mix(in_srgb,var(--ink)_5%,transparent)] disabled:opacity-60"
                  >
                    <PlaylistCover playlist={playlist} size={42} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[13px] font-semibold">
                        {playlist.name}
                      </span>
                      <span className="block truncate text-[11px] text-dim">
                        {already ? "Already on it" : playlistLine(playlist)}
                      </span>
                    </span>
                    {already ? (
                      <Check className="size-4 text-accent" aria-hidden />
                    ) : addingTo === playlist.id ? (
                      <LoaderCircle className="size-4 animate-spin text-dim" />
                    ) : (
                      <Plus className="size-4 text-dim" />
                    )}
                  </button>
                );
              })}
              <button
                type="button"
                onClick={() => {
                  newShelfFor.current = pickTrack;
                  setPickTrack(null);
                  setCreateOpen(true);
                }}
                className="flex w-full items-center gap-3 rounded-[12px] px-3 py-2.5 text-left transition-colors duration-150 hover:bg-[color-mix(in_srgb,var(--ink)_5%,transparent)]"
              >
                <span className="flex size-[42px] items-center justify-center rounded-[12px] border border-dashed border-line text-dim">
                  <Plus className="size-4" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[13px] font-semibold">
                    {tr("New playlist")}
                  </span>
                  <span className="block text-[11px] text-dim">
                    {tr("Named here, and this track goes on it.")}
                  </span>
                </span>
              </button>
            </>
          ) : (
            <div className="px-3 py-6 text-center">
              <p className="text-[13px] font-semibold">{tr("No playlists yet")}</p>
              <p className="mt-1 text-[11.5px] text-dim">
                {tr("Make one, then this track has somewhere to go.")}
              </p>
              <Button
                size="sm"
                className="mt-4"
                onClick={() => {
                  newShelfFor.current = pickTrack;
                  setPickTrack(null);
                  setCreateOpen(true);
                }}
              >
                {tr("Make a playlist")}
              </Button>
            </div>
          )}
        </div>
      </Modal>

      <Suspense fallback={null}>
        {postOpen ? (
          <DropComposer
            open
            mode="sound"
            onClose={() => setPostOpen(false)}
            onCreated={() =>
              void queryClient.invalidateQueries({ queryKey: ["audio-home"] })
            }
          />
        ) : null}
      </Suspense>
    </div>
  );
}
