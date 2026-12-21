import { releaseExportFile } from "@/features/editor/exportFiles";
import {
  lazy,
  Suspense,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from "react";
import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { useStudio } from "@/routes/StudioRoutes";
import {
  Baby,
  BarChart3,
  Check,
  ChevronDown,
  Clapperboard,
  Globe,
  Hash,
  ImagePlus,
  ListMusic,
  Loader2,
  MapPin,
  Mic,
  Music2,
  Pause,
  Play,
  Plus,
  ShieldAlert,
  SlidersHorizontal,
  Smile,
  Store,
  Trash2,
  Upload,
  Users,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { Avatar } from "@/components/ui/Avatar";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/overlays/Modal";
import { SoundRecorder } from "@/features/audio/SoundRecorder";
import { ClipDropZone } from "@/features/videos/ClipDropZone";
import { readClipFacts } from "@/features/videos/clipFacts";
import {
  clipNote,
  runDropPost,
  runVibePost,
  runVideoPost,
  stableIds,
  type PostShape,
} from "@/features/uploads/jobs";
import { useUploads } from "@/hooks/useUploads";
import { usePasteFiles } from "@/hooks/usePasteFiles";
import { readAudioTags } from "@/features/audio/tags";
import { CoverArt, seedOf, waveShape } from "@/features/audio/parts";
import { cn } from "@/utils/cn";
import { errorMessage } from "@/utils/errors";
import { duration } from "@/utils/format";
import { uploadAsset } from "@/utils/upload";
import { useToast } from "@/hooks/useToast";
import { useAuth } from "@/hooks/useAuth";
import { audioService } from "@/services/audio.service";
import { collabsService } from "@/services/collabs.service";
import { circlesService } from "@/services/circles.service";
import { dropsService } from "@/services/drops.service";
import { productsService } from "@/services/products.service";
import { searchService } from "@/services/search.service";
import { socialService } from "@/services/social.service";
import type { Asset, Drop, ID, Playlist, UserCard } from "@/types/api";
import { dropIsVibe } from "./model";
import { framePicture, shrinkPicture, stillFromClip } from "./coverFrame";
import { tr } from "@/i18n/live";

const EmojiPicker = lazy(() =>
  import("@/features/emoji/EmojiPicker").then((module) => ({
    default: module.EmojiPicker,
  })),
);

/**
 * The shapes a picture drop may reserve, as `kDropShapes` in the app has them.
 *
 * Empty is the picture's own shape and is where the chooser starts, so nothing
 * is cropped unless the poster asks for the crop. The key is what the wire
 * carries and the label is what the chip says.
 */
const shapes = [
  { key: "", label: "Original" },
  { key: "4/5", label: "Portrait" },
  { key: "1/1", label: "Square" },
  { key: "16/9", label: "Wide" },
  { key: "9/16", label: "Tall" },
];

/**
 * The lengths a poll may be left open for, as `kPollWindows` offers them.
 *
 * The server keeps a moment and takes a length, so a client may only ask for
 * one of these lengths rather than work out a date on its own clock. A week at
 * the outside: a question still collecting answers a month later is a question
 * nobody is thinking about.
 */
const windows = [
  { hours: null as number | null, label: "Never" },
  { hours: 1, label: "1 hour" },
  { hours: 24, label: "1 day" },
  { hours: 72, label: "3 days" },
  { hours: 168, label: "1 week" },
];

/** The shelves a sound names itself by — the app's `kSoundKinds`, in its order. */
const soundKinds = [
  { key: "general", label: "General" },
  { key: "music", label: "Music" },
  { key: "podcast", label: "Podcast" },
  { key: "news", label: "News" },
  { key: "story", label: "Story" },
  { key: "devotional", label: "Devotional" },
  { key: "sports", label: "Sports" },
  { key: "education", label: "Education" },
  { key: "tone", label: "Tone" },
  { key: "audiobook", label: "Audiobook" },
  { key: "interview", label: "Interview" },
  { key: "comedy", label: "Comedy" },
];

/** How many pictures and clips one drop may carry — `kDropGalleryLimit`. */
const GALLERY = 10;

const CLIP_HOURS = 6;

function clipSeconds(file: File): Promise<number> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const probe = document.createElement("video");
    let settled = false;
    const cleanup = () => {
      probe.onloadedmetadata = null;
      probe.onerror = null;
      // Clearing the source before releasing the blob URL lets the browser
      // tear down the temporary decoder immediately. Without this, a failed
      // or repeated clip probe can retain a decoder until the element is
      // garbage-collected, which is especially costly for long videos.
      probe.removeAttribute("src");
      probe.load();
      URL.revokeObjectURL(url);
    };
    const finish = (result: number | Error) => {
      if (settled) return;
      settled = true;
      cleanup();
      if (result instanceof Error) reject(result);
      else resolve(result);
    };
    probe.preload = "metadata";
    probe.onloadedmetadata = () => finish(probe.duration);
    probe.onerror = () => finish(new Error("Could not read that clip."));
    probe.src = url;
  });
}

export type ComposerMode =
  | "drop"
  | "note"
  | "vibe"
  | "sound"
  | "poll"
  | "video";

/** One object URL for one chosen file, revoked when the choice changes. */
function useObjectUrl(file: File | null): string | null {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!file) {
      setUrl(null);
      return;
    }
    const made = URL.createObjectURL(file);
    setUrl(made);
    return () => {
      window.setTimeout(() => URL.revokeObjectURL(made), 1000);
    };
  }, [file]);
  return url;
}

/** The same, for a run of chosen files. */
function useObjectUrls(files: File[]): string[] {
  const [urls, setUrls] = useState<string[]>([]);
  useEffect(() => {
    const made = files.map((file) => URL.createObjectURL(file));
    setUrls(made);
    return () => {
      window.setTimeout(
        () => made.forEach((url) => URL.revokeObjectURL(url)),
        1000,
      );
    };
  }, [files]);
  return urls;
}

function PlaceSheet({
  open,
  current,
  onClose,
  onPick,
}: {
  open: boolean;
  current: string;
  onClose: () => void;
  onPick: (name: string | null) => void;
}) {
  const [query, setQuery] = useState(current);
  const [settled, setSettled] = useState("");

  useEffect(() => {
    if (!open) return;
    setQuery(current);
    setSettled("");
  }, [open, current]);

  useEffect(() => {
    const timer = window.setTimeout(() => setSettled(query.trim()), 340);
    return () => window.clearTimeout(timer);
  }, [query]);

  const found = useQuery({
    queryKey: ["places", settled],
    queryFn: () => searchService.places(settled),
    enabled: open && settled.length > 1,
    staleTime: 120_000,
  });
  const rows = settled.length > 1 ? (found.data ?? []) : [];
  const typed = query.trim();

  return (
    <Modal open={open} onClose={onClose} title={tr("Place")} size="sm">
      <div className="px-3 pb-3">
        <label className="block">
          <span className="sr-only">{tr("Search for a place")}</span>
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            maxLength={80}
            placeholder={tr("Search for a place")}
            className="w-full rounded-control border border-line bg-card px-4 text-ink transition-[border-color,box-shadow] duration-[160ms] placeholder:text-dim-80 focus:border-accent focus:shadow-field-focus focus:outline-none min-h-10 py-2 text-[13px]"
          />
        </label>
        <div className="mt-2 space-y-0.5">
          {typed ? (
            <button
              type="button"
              onClick={() => onPick(typed)}
              className="flex w-full items-center gap-3 rounded-[10px] px-2.5 py-2.5 text-left transition-colors duration-150 hover:bg-ink-5"
            >
              <MapPin className="size-4 flex-none text-accent" aria-hidden />
              <span className="min-w-0 flex-1 truncate text-[13.5px] font-semibold text-ink">
                {typed}
              </span>
            </button>
          ) : null}
          {found.isFetching && settled.length > 1 ? (
            <p className="px-2.5 py-2 text-[12px] text-dim">{tr("Looking...")}</p>
          ) : null}
          {rows
            .filter((name) => name !== typed)
            .map((name) => (
              <button
                key={name}
                type="button"
                onClick={() => onPick(name)}
                className="flex w-full items-center gap-3 rounded-[10px] px-2.5 py-2.5 text-left transition-colors duration-150 hover:bg-ink-5"
              >
                <MapPin className="size-4 flex-none text-dim" aria-hidden />
                <span className="min-w-0 flex-1 truncate text-[13.5px] text-ink">
                  {name}
                </span>
              </button>
            ))}
          {!typed && !rows.length ? (
            <p className="px-2.5 py-2 text-[12px] leading-[1.45] text-dim">
              {tr("Name the place, or search for it. What you choose is what the post wears.")}
            </p>
          ) : null}
        </div>
        {current ? (
          <button
            type="button"
            onClick={() => onPick(null)}
            className="mt-1 flex w-full items-center gap-2.5 rounded-[10px] px-2.5 py-2.5 text-left text-[13px] font-semibold text-[var(--bad)] transition-colors duration-150 hover:bg-ink-5"
          >
            <X className="size-4" aria-hidden />
            {tr("Take the place off")}
          </button>
        ) : null}
      </div>
    </Modal>
  );
}

/**
 * A person picker: a search box, the matches the server would accept, and the
 * people already chosen as chips above it.
 *
 * Nothing is added to what the search answers. A name that cannot be mentioned
 * — or cannot be asked onto a post — is a name that is not on the list rather
 * than one refused after it has been tapped.
 */
function PeoplePicker({
  label,
  line,
  hint,
  chosen,
  onAdd,
  onRemove,
  fetcher,
}: {
  label: string;
  line: string;
  hint: string;
  chosen: UserCard[];
  onAdd: (person: UserCard) => void;
  onRemove: (person: UserCard) => void;
  fetcher: (query: string) => Promise<UserCard[]>;
}) {
  const [query, setQuery] = useState("");
  const [settled, setSettled] = useState("");

  useEffect(() => {
    const timer = window.setTimeout(() => setSettled(query.trim()), 320);
    return () => window.clearTimeout(timer);
  }, [query]);

  const search = useQuery({
    queryKey: ["people", label, settled],
    queryFn: () => fetcher(settled),
    enabled: settled.length >= 1,
    staleTime: 60_000,
  });

  const hits = useMemo(
    () =>
      (search.data ?? [])
        .filter(
          (person) =>
            !chosen.some((row) => String(row.id) === String(person.id)),
        )
        .slice(0, 12),
    [search.data, chosen],
  );

  return (
    <div className="rounded-lg border border-line bg-card px-2 py-1">
      <div className="flex items-center justify-between gap-2">
        <p className="flex items-center gap-1.5 text-[12.5px] font-semibold text-ink">
          <Users className="size-3.5 text-accent" aria-hidden /> {label}
        </p>
        <span className="text-[11px] text-dim">{line}</span>
      </div>
      {chosen.length ? (
        <div className="mt-1 flex flex-wrap gap-1.5">
          {chosen.map((person) => (
            <button
              key={String(person.id)}
              type="button"
              onClick={() => onRemove(person)}
              className="flex items-center gap-1.5 rounded-full border border-line bg-surface-2 px-2 py-1 text-[11px] font-semibold"
              aria-label={`Remove ${person.name || person.username}`}
              title={`Remove ${person.name || person.username}`}
            >
              <Avatar user={person} size={18} />
              {person.name || person.username}
              <X className="size-3" />
            </button>
          ))}
        </div>
      ) : null}
      <input
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        placeholder={hint}
        maxLength={40}
        className="mt-2 h-10 w-full rounded-lg border border-line bg-card px-3.5 text-[13px] text-ink transition-[border-color,box-shadow] duration-[160ms] placeholder:text-dim-80 focus:border-accent focus:shadow-field-focus focus:outline-none"
      />
      {settled.length >= 1 ? (
        <div className="mt-1 max-h-[180px] overflow-y-auto rounded-lg border border-line scroll-thin">
          {search.isFetching && !hits.length ? (
            <p className="px-3 py-1 text-[10.5px] text-dim">{tr("Searching…")}</p>
          ) : hits.length ? (
            hits.map((person) => (
              <button
                key={String(person.id)}
                type="button"
                onClick={() => {
                  onAdd(person);
                  setQuery("");
                }}
                className="flex w-full items-center gap-2.5 px-3 py-1 text-left transition hover:bg-[color-mix(in_srgb,var(--ink)_4%,transparent)]"
              >
                <Avatar user={person} size={30} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[13px] font-semibold">
                    {person.name || person.username}
                  </span>
                  <span className="block truncate text-[10px] text-dim">
                    @{person.username}
                  </span>
                </span>
                <Plus className="size-3.5 text-dim" />
              </button>
            ))
          ) : (
            <p className="px-3 py-2 text-[10.5px] text-dim">
              {search.isError
                ? "That search did not come back."
                : "Nobody by that name."}
            </p>
          )}
        </div>
      ) : null}
    </div>
  );
}

/** One poll answer's picture, drawn at thumbnail size while it is chosen. */
function AnswerPicture({ file }: { file: File }) {
  const url = useObjectUrl(file);
  return url ? (
    <img src={url} alt="" className="size-8 rounded-[6px] object-cover" />
  ) : null;
}

function SoundPlayer({
  src,
  onPlayingChange,
  onProgress,
}: {
  src: string;
  onPlayingChange?: (playing: boolean) => void;
  onProgress?: (time: number, total: number) => void;
}) {
  const ref = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [total, setTotal] = useState(0);
  const progress = useRef(onProgress);

  useEffect(() => {
    progress.current = onProgress;
  }, [onProgress]);

  useEffect(() => {
    onPlayingChange?.(playing);
  }, [playing, onPlayingChange]);

  useEffect(
    () => () => {
      onPlayingChange?.(false);
      progress.current?.(0, 0);
    },
    [onPlayingChange],
  );

  useEffect(() => {
    setTime(0);
    setTotal(0);
    setPlaying(false);
    progress.current?.(0, 0);
  }, [src]);

  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    const onTime = () => {
      setTime(node.currentTime);
      progress.current?.(
        node.currentTime,
        Number.isFinite(node.duration) ? node.duration : 0,
      );
    };
    const onDuration = () => {
      const length = Number.isFinite(node.duration) ? node.duration : 0;
      setTotal(length);
      progress.current?.(node.currentTime, length);
    };
    const onPlay = () => setPlaying(true);
    const onPause = () => setPlaying(false);
    node.addEventListener("timeupdate", onTime);
    node.addEventListener("loadedmetadata", onDuration);
    node.addEventListener("durationchange", onDuration);
    node.addEventListener("play", onPlay);
    node.addEventListener("pause", onPause);
    node.addEventListener("ended", onPause);
    return () => {
      node.removeEventListener("timeupdate", onTime);
      node.removeEventListener("loadedmetadata", onDuration);
      node.removeEventListener("durationchange", onDuration);
      node.removeEventListener("play", onPlay);
      node.removeEventListener("pause", onPause);
      node.removeEventListener("ended", onPause);
    };
  }, []);

  const ratio = total ? Math.min(1, Math.max(0, time / total)) : 0;

  return (
    <div className="flex items-center gap-3">
      <audio ref={ref} src={src} preload="metadata" className="hidden" />
      <button
        type="button"
        onClick={() => {
          const node = ref.current;
          if (!node) return;
          if (node.paused) void node.play().catch(() => undefined);
          else node.pause();
        }}
        aria-label={playing ? "Pause" : "Play"}
        title={playing ? "Pause" : "Play"}
        className="flex size-10 shrink-0 items-center justify-center rounded-full bg-accent text-on-accent transition-transform duration-150 hover:scale-[1.04] active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
      >
        {playing ? (
          <Pause className="size-4 fill-current" />
        ) : (
          <Play className="ml-0.5 size-4 fill-current" />
        )}
      </button>
      <div className="min-w-0 flex-1">
        <input
          type="range"
          min={0}
          max={Math.max(total, 0.1)}
          step={0.1}
          value={Math.min(time, total)}
          onChange={(event) => {
            const node = ref.current;
            if (!node) return;
            node.currentTime = Number(event.target.value);
            setTime(node.currentTime);
          }}
          disabled={!total}
          aria-label={tr("Seek")}
          title={tr("Seek")}
          className="range-theme h-1 w-full rounded-full disabled:cursor-not-allowed"
          style={{
            background: `linear-gradient(to right, var(--accent) ${Math.round(ratio * 100)}%, color-mix(in srgb, var(--ink) 14%, transparent) ${Math.round(ratio * 100)}%)`,
          }}
        />
        <div className="mt-1.5 flex items-center justify-between text-[11px] tabular-nums text-dim">
          <span>{duration(time)}</span>
          <span>{duration(total)}</span>
        </div>
      </div>
    </div>
  );
}

type OptionDraft = { text: string; image: File | null };

function SoundPreview({
  title,
  kind,
  coverUrl,
  coverFile,
  src,
  time,
  total,
  playing,
  onCover,
  onRemoveCover,
  onDuration,
}: {
  title: string;
  kind: string;
  coverUrl: string | null;
  coverFile: File | null;
  src: string | null;
  time: number;
  total: number;
  playing: boolean;
  onCover: (file: File | null) => void;
  onRemoveCover: () => void;
  onDuration?: (seconds: number) => void;
}) {
  const [seconds, setSeconds] = useState(0);

  useEffect(() => {
    if (!src) {
      setSeconds(0);
      return;
    }
    const probe = new Audio(src);
    probe.preload = "metadata";
    const onMeta = () => {
      const value = Number.isFinite(probe.duration) ? probe.duration : 0;
      setSeconds(value);
      onDuration?.(value);
    };
    probe.addEventListener("loadedmetadata", onMeta);
    probe.addEventListener("durationchange", onMeta);
    return () => {
      probe.removeEventListener("loadedmetadata", onMeta);
      probe.removeEventListener("durationchange", onMeta);
      probe.removeAttribute("src");
    };
  }, [src, onDuration]);

  const length = total || seconds;
  const wave = waveShape(53, 44);
  const played =
    total > 0
      ? Math.min(wave.length, Math.round((time / total) * wave.length))
      : 0;

  return (
    <div>
      <div className="rounded-[12px] border border-line bg-card p-2">
        <div className="relative aspect-square overflow-hidden rounded-[10px] bg-[color-mix(in_srgb,var(--accent)_9%,var(--card))]">
          {coverUrl ? (
            <img src={coverUrl} alt="" className="size-full object-cover" />
          ) : (
            <div className="flex size-full flex-col items-center justify-center gap-4 px-6">
              <div
                className="flex h-14 w-full items-center justify-center gap-[3px]"
                aria-hidden
              >
                {waveShape(31, 30).map((height, index) => (
                  <span
                    key={index}
                    className="voice-wave-bar w-[3px] rounded-full bg-[color-mix(in_srgb,var(--accent)_24%,transparent)]"
                    style={{
                      height: `${Math.max(10, height)}%`,
                      transformOrigin: "center",
                      ...(playing
                        ? {
                            animation: `voice-dance ${760 + (index % 5) * 90}ms ease-in-out ${-((index % 10) * 70)}ms infinite`,
                          }
                        : null),
                    }}
                  />
                ))}
              </div>
              <span className="text-[11px] text-dim">
                {src ? "No cover yet" : "No sound yet"}
              </span>
            </div>
          )}
        </div>
        <div className="px-1 pb-0.5 pt-3">
          <p className="truncate text-[15px] font-semibold">
            {title.trim() || "Untitled sound"}
          </p>
          <p className="mt-0.5 truncate text-[11.5px] text-dim">
            {kind}
            {src ? ` · ${duration(length)}` : ""}
          </p>
          <div className="mt-3 flex h-8 items-end gap-[2px]" aria-hidden>
            {wave.map((height, index) => (
              <span
                key={index}
                className={cn(
                  "voice-wave-bar min-w-0 flex-1 rounded-full transition-colors duration-150",
                  index < played
                    ? "bg-accent"
                    : playing
                      ? "bg-[color-mix(in_srgb,var(--accent)_45%,transparent)]"
                      : "bg-[color-mix(in_srgb,var(--ink)_12%,transparent)]",
                )}
                style={{
                  height: `${18 + Math.round(height * 0.82)}%`,
                  transformOrigin: "center",
                  ...(playing
                    ? {
                        animation: `xelvic-wave-pulse ${900 + (index % 7) * 80}ms ease-in-out ${-(index % 9) * 60}ms infinite`,
                      }
                    : null),
                }}
              />
            ))}
          </div>
          <div className="mt-3 flex items-center gap-3 border-t border-line pt-3">
            <span className="flex size-9 shrink-0 items-center justify-center overflow-hidden rounded-[8px] border border-line bg-[color-mix(in_srgb,var(--ink)_4%,transparent)] text-dim">
              {coverUrl ? (
                <img src={coverUrl} alt="" className="size-full object-cover" />
              ) : (
                <ImagePlus className="size-3.5" aria-hidden />
              )}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[11.5px] font-medium">{tr("Cover")}</span>
              <span className="block truncate text-[10.5px] text-dim">
                {coverUrl ? "The picture it wears" : "Add a picture"}
              </span>
            </span>
            <label className="inline-flex h-8 shrink-0 cursor-pointer items-center rounded-full border border-line bg-card px-3 text-[11px] font-medium text-dim transition-colors duration-150 hover:text-ink focus-within:ring-2 focus-within:ring-accent/40">
              {coverFile ? "Replace" : "Add"}
              <input
                type="file"
                accept="image/*"
                className="sr-only"
                onChange={(event) => {
                  onCover(event.target.files?.[0] ?? null);
                  event.target.value = "";
                }}
              />
            </label>
            {coverFile ? (
              <button
                type="button"
                onClick={onRemoveCover}
                aria-label={tr("Remove cover")}
                title={tr("Remove cover")}
                className="inline-flex size-8 shrink-0 items-center justify-center rounded-full text-dim transition-colors duration-150 hover:bg-ink-6 hover:text-ink"
              >
                <X className="size-3.5" />
              </button>
            ) : null}
          </div>
        </div>
      </div>
      <p className="mt-2 px-1 text-center text-[11px] leading-[1.4] text-dim">
        {tr("How it will read on your shelf")}
      </p>
    </div>
  );
}

export function DropComposer({
  open,
  mode = "drop",
  onClose,
  onCreated,
  circle,
  answer,
}: {
  open: boolean;
  mode?: ComposerMode;
  onClose: () => void;
  onCreated?: (drop: Drop) => void;
  circle?: ID;
  answer?: string;
}) {
  const { toast } = useToast();
  const { user } = useAuth();
  const queue = useUploads();
  const navigate = useNavigate();
  const answering = Boolean(circle);
  const vibe = mode === "vibe";
  const poll = mode === "poll";
  const sound = mode === "sound" || (answering && answer === "sound");
  const note = mode === "note" || (answering && answer === "text");
  const wantsClip = answering && answer === "clip";
  const video = mode === "video";
  const plainDrop =
    !vibe && !video && !sound && !poll && !note && !wantsClip && !answering;
  const [body, setBody] = useState("");
  const [clipSpan, setClipSpan] = useState(0);
  const [forKids, setForKids] = useState(false);
  const [showcase, setShowcase] = useState<{ id: string; name: string } | null>(
    null,
  );
  const [showcaseOpen, setShowcaseOpen] = useState(false);
  // A drop's pictures, in the order they were chosen — the first is the card's
  // own face and the rest page behind it. A sound's cover and a picture's
  // soundtrack are separate files and separate questions.
  const [pictures, setPictures] = useState<File[]>([]);
  const [clip, setClip] = useState<File | null>(null);
  const [audio, setAudio] = useState<File | null>(null);
  const [cover, setCover] = useState<File | null>(null);
  const [track, setTrack] = useState<File | null>(null);
  const [trackTitle, setTrackTitle] = useState("");
  const [shape, setShape] = useState("");
  const [place, setPlace] = useState("");
  const [tag, setTag] = useState("");
  const [music, setMusic] = useState("");
  const [title, setTitle] = useState("");
  const [soundKind, setSoundKind] = useState("general");
  const [pollOn, setPollOn] = useState(poll);
  const [options, setOptions] = useState<OptionDraft[]>([
    { text: "", image: null },
    { text: "", image: null },
  ]);
  const [multiple, setMultiple] = useState(false);
  const [format, setFormat] = useState<"choice" | "arrange">("choice");
  const [hours, setHours] = useState<number | null>(24);
  const [tagged, setTagged] = useState<UserCard[]>([]);
  const [crew, setCrew] = useState<UserCard[]>([]);
  const [sensitive, setSensitive] = useState(false);
  const [busy, setBusy] = useState(false);
  const [stage, setStage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [recording, setRecording] = useState(false);
  const [audioPlaying, setAudioPlaying] = useState(false);
  const [previewTime, setPreviewTime] = useState(0);
  const [previewTotal, setPreviewTotal] = useState(0);
  const [progress, setProgress] = useState<number | null>(null);
  const [probedDuration, setProbedDuration] = useState(0);
  const [playlistsOpen, setPlaylistsOpen] = useState(false);
  const [pickedPlaylists, setPickedPlaylists] = useState<Playlist[]>([]);
  const [playlistName, setPlaylistName] = useState("");
  const [makingPlaylist, setMakingPlaylist] = useState(false);
  const [coverFrame, setCoverFrame] = useState<"video" | "full">("video");
  const [clipRatio, setClipRatio] = useState(16 / 9);
  const [placeOpen, setPlaceOpen] = useState(false);
  const [emojiOpen, setEmojiOpen] = useState(false);
  const studio = useStudio();
  const [previewClip, setPreviewClip] = useState<File | null>(null);
  const [editedAt, setEditedAt] = useState(0);
  const [summary, setSummary] = useState<string[]>([]);
  const [clipPlaying, setClipPlaying] = useState(false);
  const [clipTime, setClipTime] = useState(0);
  const [clipMuted, setClipMuted] = useState(true);
  const [reading, setReading] = useState(false);
  const [clipOver, setClipOver] = useState(false);
  const [coverOver, setCoverOver] = useState(false);
  const [, setClipFrame] = useState<{
    width: number;
    height: number;
  } | null>(null);
  const autoTitle = useRef("");
  const autoWords = useRef("");
  const autoCover = useRef<File | null>(null);
  const coverRef = useRef<File | null>(null);
  const coverSource = useRef<File | null>(null);
  const coverGeneration = useRef(0);
  const clipGeneration = useRef(0);
  const bodyField = useRef<HTMLTextAreaElement | null>(null);
  const clipStage = useRef<HTMLVideoElement | null>(null);
  const tagRead = useRef(0);

  useEffect(() => {
    coverRef.current = cover;
  }, [cover]);

  const shelves = useQuery({
    queryKey: ["audio-playlists"],
    queryFn: () => audioService.playlists(),
    enabled: open && sound,
    staleTime: 60_000,
  });
  const myPlaylists = useMemo(
    () => (shelves.data?.playlists ?? []).filter((one) => one.mine),
    [shelves.data],
  );

  const pictureUrls = useObjectUrls(pictures);
  const clipUrl = useObjectUrl(clip);
  const previewClipUrl = useObjectUrl(previewClip);
  const coverUrl = useObjectUrl(cover);
  const trackUrl = useObjectUrl(track);
  const audioUrl = useObjectUrl(audio);

  useEffect(() => {
    if (!open) {
      setBusy(false);
      setStage(null);
      setError(null);
      return;
    }
    setPollOn(poll);
  }, [open, poll]);

  function reset() {
    setBody("");
    setPictures([]);
    setClip(null);
    setAudio(null);
    setCover(null);
    setTrack(null);
    setTrackTitle("");
    setShape("");
    setPlace("");
    setTag("");
    setMusic("");
    setTitle("");
    setSoundKind("general");
    setPollOn(poll);
    setOptions([
      { text: "", image: null },
      { text: "", image: null },
    ]);
    setMultiple(false);
    setFormat("choice");
    setHours(24);
    setTagged([]);
    setCrew([]);
    setSensitive(false);
    setForKids(false);
    setShowcase(null);
    setShowcaseOpen(false);
    setPlaylistsOpen(false);
    setPickedPlaylists([]);
    setPlaylistName("");
    setProgress(null);
    setCoverFrame("video");
    setClipRatio(16 / 9);
    setPlaceOpen(false);
    setEmojiOpen(false);
    setPreviewClip(null);
    setClipPlaying(false);
    setReading(false);
    setClipFrame(null);
    setClipOver(false);
    setCoverOver(false);
    setEditedAt(0);
    setSummary([]);
    autoTitle.current = "";
    autoWords.current = "";
    autoCover.current = null;
    coverRef.current = null;
    coverSource.current = null;
    coverGeneration.current += 1;
    clipGeneration.current += 1;
    tagRead.current += 1;
    setStage(null);
    setError(null);
  }

  function addPictures(picked: FileList | null) {
    if (!picked?.length) return;
    const next: File[] = [];
    for (const file of Array.from(picked)) {
      if (!file.type.startsWith("image/")) {
        setError("A picture drop carries pictures. Choose image files.");
        continue;
      }
      if (file.size > 16 * 1024 * 1024) {
        setError("One of those pictures is larger than 16 MB.");
        continue;
      }
      next.push(file);
    }
    if (!next.length) return;
    setError(null);
    setPictures((current) => [...current, ...next].slice(0, GALLERY));
  }

  async function pickClip(file: File | null) {
    if (busy) return;
    const generation = ++clipGeneration.current;
    if (!file) {
      if (clip) await releaseExportFile(clip).catch(() => undefined);
      setClip(null);
      setPreviewClip(null);
      return;
    }
    if (!file.type.startsWith("video/")) {
      setError(
        vibe
          ? "A Vibe is a short video. Choose a video file."
          : "A video is a clip. Choose a video file.",
      );
      return;
    }
    if (file.size > 600 * 1024 * 1024) {
      setError("That clip is larger than 600 MB.");
      return;
    }
    const seconds = await clipSeconds(file).catch(() => 0);
    if (generation !== clipGeneration.current) return;
    if (Number.isFinite(seconds) && seconds > CLIP_HOURS * 60 * 60) {
      setError(`That clip is over ${CLIP_HOURS} hours. Pick a shorter one.`);
      return;
    }
    setError(null);
    if (clip && clip !== file) await releaseExportFile(clip).catch(() => undefined);
    setClip(file);
    setPreviewClip(null);
    if (video) void readFromClip(file, generation);
  }

  function landFiles(files: File[]) {
    if (busy || reading) return;
    const clipFile = files.find((file) => file.type.startsWith("video/"));
    const coverFile = files.find((file) => file.type.startsWith("image/"));
    if (clipFile) void pickClip(clipFile);
    if (coverFile) void pickCover(coverFile);
    if (!clipFile && !coverFile) {
      setError("Drop a video for the clip or a picture for the cover.");
    }
  }

  usePasteFiles({ enabled: open && (video || vibe), onFiles: landFiles });

  async function readFromClip(file: File, generation: number) {
    setReading(true);
    try {
      const facts = await readClipFacts(file);
      if (generation !== clipGeneration.current) return;
      const ratio =
        facts.width && facts.height ? facts.width / facts.height : clipRatio;
      if (facts.seconds) setClipSpan(facts.seconds);
      if (facts.width && facts.height) {
        setClipFrame({ width: facts.width, height: facts.height });
        setClipRatio(ratio);
      }
      if (facts.title) {
        setTitle((current) => (current.trim() ? current : facts.title));
      }
      if (facts.description) {
        setBody((current) => (current.trim() ? current : facts.description));
      }
      if (coverRef.current) return;
      // A cover picker/editor operation may have started while the clip was
      // being probed. Keep the token so a slower automatic thumbnail cannot
      // overwrite the newer cover handoff below.
      const coverToken = coverGeneration.current;
      const still = await stillFromClip(
        file,
        Math.min(1.5, Math.max(0.2, facts.seconds * 0.1)),
        ratio,
      );
      if (generation !== clipGeneration.current) return;
      if (coverToken !== coverGeneration.current) return;
      if (!still) return;
      coverSource.current = still;
      setCover((current) => current ?? still);
    } catch (error) {
      // Metadata/thumbnail probing runs in the background after a clip is
      // selected. Surface failures in the composer instead of leaving an
      // unhandled rejection and a permanently stale cover/metadata state.
      if (generation === clipGeneration.current) setError(error instanceof Error ? error.message : "Could not read this clip metadata.");
    } finally {
      if (generation === clipGeneration.current) setReading(false);
    }
  }

  async function pickCover(file: File | null) {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setError("A cover is a picture. Choose an image file.");
      return;
    }
    if (file.size > 16 * 1024 * 1024) {
      setError("That picture is larger than 16 MB.");
      return;
    }
    setError(null);
    const generation = ++coverGeneration.current;
    try {
      const nextCover = coverFrame === "full"
        ? await shrinkPicture(file)
        : await framePicture(file, clipRatio);
      // A later picker selection wins; do not let a slower decode overwrite
      // the most recently chosen cover.
      if (generation !== coverGeneration.current) return;
      // Commit the source only after decoding/cropping succeeds. A corrupt
      // image must not replace a working cover or poison future recropping.
      coverSource.current = file;
      setCover(nextCover);
    } catch (error) {
      setError(error instanceof Error ? error.message : "Could not prepare this cover image.");
    }
  }

  async function shapeCover(frame: "video" | "full") {
    setCoverFrame(frame);
    const source = coverSource.current;
    if (!source) return;
    const generation = ++coverGeneration.current;
    try {
      const nextCover = frame === "full"
        ? await shrinkPicture(source)
        : await framePicture(source, clipRatio);
      if (generation === coverGeneration.current) setCover(nextCover);
    } catch (error) {
      if (generation === coverGeneration.current) setError(error instanceof Error ? error.message : "Could not reshape this cover image.");
    }
  }

  function pickAudio(file: File | null, adoptTitle = true) {
    if (!file) {
      setAudio(null);
      return;
    }
    if (!file.type.startsWith("audio/")) {
      setError("A sound is an audio file. Choose a recording.");
      return;
    }
    if (file.size > 200 * 1024 * 1024) {
      setError("That recording is larger than 200 MB.");
      return;
    }
    setError(null);
    setAudio(file);
    const named = file.name
      .replace(/\.[^.]+$/, "")
      .replaceAll("_", " ")
      .trim()
      .slice(0, 140);
    if (adoptTitle) {
      setTitle((current) => {
        if (current.trim()) return current;
        autoTitle.current = named;
        return named;
      });
    }
    const token = tagRead.current + 1;
    tagRead.current = token;
    void readAudioTags(file).then((tags) => {
      if (token !== tagRead.current) return;
      const found = tags.title;
      if (found) {
        setTitle((current) => {
          const said = current.trim();
          if (said && said !== autoTitle.current) return current;
          autoTitle.current = found;
          return found;
        });
      }
      const lines = [
        tags.artist ? `Singer: ${tags.artist}` : "",
        tags.album ? `Album: ${tags.album}` : "",
      ].filter(Boolean);
      if (lines.length) {
        setBody((current) => {
          const said = current.trim();
          if (said && said !== autoWords.current) return current;
          autoWords.current = lines.join("\n");
          return autoWords.current;
        });
      }
      const art = tags.artwork;
      if (
        art &&
        (!coverRef.current || coverRef.current === autoCover.current)
      ) {
        autoCover.current = art;
        coverRef.current = art;
        coverSource.current = art;
        setCover(art);
      }
    });
  }

  async function makePlaylist() {
    const name = playlistName.trim();
    if (!name || makingPlaylist) return;
    setMakingPlaylist(true);
    try {
      const made = await audioService.createPlaylist({ name });
      setPickedPlaylists((current) => [...current, made.playlist]);
      setPlaylistName("");
      void shelves.refetch();
    } catch (cause) {
      toast({ title: errorMessage(cause), tone: "error" });
    } finally {
      setMakingPlaylist(false);
    }
  }

  /** Ask the chosen people onto the post that just went up. */
  async function invite(made: Drop) {
    if (!crew.length) return;
    try {
      await collabsService.create({
        // The route takes the post's kind as the key and its id as the value:
        // one post is named once, and a body naming both would be a body that
        // does not know what it is about.
        [dropIsVibe(made) ? "vibe" : "drop"]: made.id,
        users: crew.map((person) => person.id),
      });
    } catch (cause) {
      // The post is up and that half cannot be undone by this failing, so the
      // refusal is said out loud rather than thrown and the post is left as it
      // is. The app's own split, in `drop_post.dart`.
      toast({
        title: tr("The post is up, but the invitations did not go through"),
        description: errorMessage(cause),
        tone: "error",
      });
    }
  }

  /**
   * Put the post up — through the circle when this is an answer to one.
   *
   * The road is the only difference. `POST /circles/{id}/` runs the same
   * `write_fields` the feed's own POST does, so the body is this composer's own
   * either way and nothing here is a circles-only shape.
   */
  async function put(payload: Record<string, unknown>): Promise<Drop> {
    if (circle) {
      const posted = await circlesService.post(circle, payload);
      return posted.drop;
    }
    const response = await dropsService.create("drops", payload);
    return response.drop!;
  }

  function postShape(words: string): PostShape {
    return {
      words,
      mentions: tagged,
      sensitive,
      forKids: forKids && !user?.is_private,
      showcase: showcase?.id ?? null,
      crew,
    };
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    const text = body.trim();
    const lines = options
      .map((option) => ({ text: option.text.trim(), image: option.image }))
      .filter((option) => option.text);

    if (vibe && !clip) {
      setError("Choose a clip for your Vibe first.");
      return;
    }
    if (wantsClip && !clip) {
      setError("Today's task asks for a clip. Choose one first.");
      return;
    }
    if (sound && !audio) {
      setError("Choose an audio file first.");
      return;
    }
    if (sound && !title.trim()) {
      setError("A sound needs a name.");
      return;
    }
    if (poll) {
      if (!text) {
        setError("Write the question first.");
        return;
      }
      if (lines.length < 2) {
        setError("A poll needs at least two answers.");
        return;
      }
      if (format === "arrange" && lines.length < 2) {
        setError("An order needs at least two lines to put in order.");
        return;
      }
    } else if (note) {
      if (!text) {
        setError("Write something first.");
        return;
      }
    } else if (wantsClip) {
      // The clip is the answer. Whatever is in the box is a caption on it, so
      // the drop's own rule — words or a picture — is already satisfied.
    } else if (video) {
      if (!clip) {
        setError("A video needs a clip.");
        return;
      }
      if (!title.trim()) {
        setError("Give the video a title.");
        return;
      }
    } else if (!vibe && !sound && !text && !pictures.length) {
      setError("Write something or add a picture first.");
      return;
    }
    if (!vibe && !sound && !poll && !answering && pollOn && lines.length < 2) {
      setError("A poll needs at least two answers.");
      return;
    }

    setBusy(true);
    setError(null);
    setStage("Getting ready…");
    try {
      if (vibe && clip) {
        const idFor = stableIds();
        queue.start({
          kind: "vibe",
          title: "",
          words: text,
          thumb: null,
          dispose: () => releaseExportFile(clip).catch(() => undefined),
          run: (report, signal) =>
            runVibePost(
              { clip, music, shape: postShape(text), idFor },
              report,
              signal,
            ),
        });
        reset();
        onClose();
        return;
      }

      if (video && clip) {
        const idFor = stableIds();
        queue.start({
          kind: "video",
          title: title.trim(),
          words: text,
          note: clipNote(clip),
          thumb: cover,
          dispose: () => releaseExportFile(clip).catch(() => undefined),
          run: (report, signal) =>
            runVideoPost(
              { clip, title, cover, place, shape: postShape(text), idFor },
              report,
              signal,
            ),
        });
        reset();
        onClose();
        navigate("/app/videos");
        return;
      }

      // A clip answer is the one shape that is neither a plain drop nor a Vibe
      // on the wire: one video upload, the words as its caption, and no
      // gallery — the task asked for a clip, not for a clip and some pictures.
      if (wantsClip) {
        if (!clip) return;
        const asset = await uploadAsset(clip, {
          kind: "video",
          onProgress: setProgress,
          onShrink: (percent) => {
            setStage(
              percent === null
                ? "Uploading the clip..."
                : `Making the clip smaller... ${percent}% — keep this tab open`,
            );
            setProgress(percent);
          },
          onChecking: () => {
            setStage("The server is checking the clip...");
            setProgress(99);
          },
          onRewrite: (percent) => {
            setStage(
              percent === null
                ? "Posting it again..."
                : `The server refused that file — writing the clip again... ${percent}% — keep this tab open`,
            );
            setProgress(percent);
          },
        });
        const payload: Record<string, unknown> = {
          body: text,
          asset: asset.id,
        };
        if (tagged.length) payload.mentions = tagged.map((person) => person.id);
        if (sensitive) payload.sensitive = true;
        setStage("Posting...");
        const made = await put(payload);
        await invite(made);
        // Deterministic editor exports may retain an OPFS lease through the
        // publishing handoff so retries can reuse the file. Once this direct
        // clip answer has been posted successfully, no retry path needs that
        // temporary file anymore.
        await releaseExportFile(clip).catch(() => undefined);
        toast({ title: tr("Your take is up."), tone: "success" });
        reset();
        onCreated?.(made);
        onClose();
        return;
      }

      if (sound) {
        if (!audio) return;
        setStage("Uploading the sound...");
        setProgress(0);
        const length =
          Math.round((previewTotal || probedDuration) * 1000) || undefined;
        const [asset, coverAsset] = await Promise.all([
          uploadAsset(audio, {
            kind: "audio",
            durationMs: length,
            onProgress: setProgress,
          }),
          cover ? uploadAsset(cover, { kind: "image" }) : Promise.resolve(null),
        ]);
        const coverId = coverAsset?.id;
        const payload: Record<string, unknown> = {
          body: text,
          title: title.trim(),
          asset: asset.id,
          sound_kind: soundKind,
        };
        if (coverId) payload.cover = coverId;
        if (tagged.length) payload.mentions = tagged.map((person) => person.id);
        if (sensitive) payload.sensitive = true;
        if (forKids && !user?.is_private) payload.for_kids = true;
        const made = await put(payload);
        await invite(made);
        if (pickedPlaylists.length) {
          let missed = 0;
          for (const shelf of pickedPlaylists) {
            try {
              await audioService.addTrack(
                String(shelf.id),
                String(made.id),
                true,
              );
            } catch {
              missed += 1;
            }
          }
          if (missed) {
            toast({
              title: `${missed} of ${pickedPlaylists.length} playlists could not take it.`,
              tone: "error",
            });
          }
        }
        toast({
          title: answering ? "Your take is up." : "Sound posted",
          tone: "success",
        });
        reset();
        onCreated?.(made);
        onClose();
        return;
      }

      if (plainDrop && !poll && !pollOn) {
        const idFor = stableIds();
        queue.start({
          kind: "drop",
          title: "",
          words: text,
          thumb: pictures[0] ?? null,
          run: (report, signal) =>
            runDropPost(
              {
                pictures,
                track,
                trackTitle,
                aspect: shape,
                place,
                tag,
                shape: postShape(text),
                idFor,
              },
              report,
              signal,
            ),
        });
        reset();
        onClose();
        return;
      }

      // A plain drop's pictures go up one at a time, in the order they were
      // chosen: the run's order is the card's order, so it is the poster's and
      // not the network's.
      const uploads: Asset[] = [];
      for (const [index, picture] of pictures.entries()) {
        setStage(
          pictures.length > 1
            ? `Uploading picture ${index + 1} of ${pictures.length}…`
            : "Uploading the picture…",
        );
        uploads.push(
          await uploadAsset(picture, {
            kind: "image",
            onProgress: setProgress,
          }),
        );
      }

      let soundtrackId: string | undefined;
      if (!poll && track) {
        setStage("Uploading the sound…");
        soundtrackId = (
          await uploadAsset(track, { kind: "audio", onProgress: setProgress })
        ).id;
      }

      let pollBody: Record<string, unknown> | undefined;
      if (!vibe && !sound && (poll || pollOn)) {
        const answers: unknown[] = [];
        for (const [index, line] of lines.entries()) {
          if (!line.image) {
            answers.push(line.text);
            continue;
          }
          setStage(`Uploading answer ${index + 1}…`);
          const image = await uploadAsset(line.image, {
            kind: "image",
            onProgress: setProgress,
          });
          answers.push({ text: line.text, image: image.id });
        }
        pollBody = {
          options: answers,
          // Arrange has one right order, so it is single-answer by nature and
          // the any-number choice is not offered for it.
          multiple: format === "arrange" ? false : multiple,
          format,
          hours,
        };
      }

      const payload: Record<string, unknown> = { body: text };
      if (uploads.length === 1) {
        payload.asset = uploads[0].id;
        payload.aspect = shape;
      } else if (uploads.length > 1) {
        payload.assets = uploads.map((asset) => asset.id);
        payload.aspect = shape;
      }
      if (place.trim()) payload.place = place.trim();
      if (tag.trim()) payload.tag = tag.trim().toUpperCase();
      if (tagged.length) payload.mentions = tagged.map((person) => person.id);
      if (sensitive) payload.sensitive = true;
      if (forKids && !user?.is_private) payload.for_kids = true;
      if (showcase) payload.showcase = showcase.id;
      if (soundtrackId) {
        payload.soundtrack = soundtrackId;
        if (trackTitle.trim()) payload.soundtrack_title = trackTitle.trim();
        payload.soundtrack_start_ms = 0;
        payload.soundtrack_end_ms = null;
      }
      if (pollBody) payload.poll = pollBody;

      setStage("Posting…");
      const made = await put(payload);
      await invite(made);
      toast({
        title: answering
          ? "Your take is up."
          : poll
            ? "Poll posted"
            : "Drop posted",
        tone: "success",
      });
      reset();
      onCreated?.(made);
      onClose();
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setBusy(false);
      setStage(null);
      setProgress(null);
    }
  }
  // "Your take" is the app's own name for this screen — `Str.dropsYourTake`.
  // The task's sentence is already on the circle it was opened from, so a
  // heading repeating it would be the same words twice.
  const heading = answering
    ? "Your take"
    : vibe
      ? "New Vibe"
      : video
        ? "New video"
        : poll
          ? "New poll"
          : sound
            ? "New sound"
            : note
              ? "New note"
              : "New drop";
  const blurb = answering
    ? "An answer to today's task."
    : vibe
      ? "A short clip for the shelf."
      : video
        ? "A clip, named and framed, for the Flicks tab."
        : poll
          ? "Ask the room."
          : sound
            ? "A recording, on its own shelf."
            : note
              ? "Words and nothing else."
              : "Say it, show it, or ask the room.";
  const ready = video
    ? Boolean(clip && title.trim())
    : vibe || wantsClip
      ? Boolean(clip)
      : sound
        ? Boolean(audio && title.trim())
        : poll || note
          ? body.trim().length > 0
          : Boolean(body.trim() || pictures.length);

  function insertAtCaret(char: string) {
    const field = bodyField.current;
    const at = field?.selectionStart ?? body.length;
    const to = field?.selectionEnd ?? at;
    const next = `${body.slice(0, at)}${char}${body.slice(to)}`;
    setBody(next);
    window.requestAnimationFrame(() => {
      const live = bodyField.current;
      if (!live) return;
      live.focus();
      const landing = at + char.length;
      live.setSelectionRange(landing, landing);
    });
  }

  const captionField = (
    <label className="block">
      <span
        className={cn(
          "mb-0.5 block",
          sound ? "text-[12px] font-medium" : "sr-only",
        )}
      >
        {sound ? "About this sound" : poll ? "The question" : "Drop text"}
      </span>
      <textarea
        value={body}
        onChange={(event) => setBody(event.target.value)}
        placeholder={
          vibe
            ? "Say something about it"
            : sound
              ? "Say something about it"
              : poll || pollOn
                ? "Ask the question"
                : "What is on your mind?"
        }
        rows={poll || pollOn ? 2 : sound ? 3 : 4}
        maxLength={4000}
        className="w-full rounded-control border border-line bg-card px-4 py-3 text-ink transition-[border-color,box-shadow] duration-[160ms] placeholder:text-dim-80 focus:border-accent focus:shadow-field-focus focus:outline-none min-h-[104px] resize-y text-[14px] leading-6"
      />
    </label>
  );

  const videoTitle = (
    <label className="block">
      <span className="flex items-baseline justify-between gap-2">
        <span className="text-[12px] font-semibold text-dim">{tr("Title")}</span>
        <span className="text-[11px] tabular-nums text-dim">
          {title.length}/140
        </span>
      </span>
      <input
        value={title}
        onChange={(event) => setTitle(event.target.value)}
        maxLength={140}
        placeholder={tr("Name this video")}
        className="w-full rounded-lg border border-line bg-card px-4 text-ink transition-[border-color,box-shadow] duration-[160ms] placeholder:text-dim-80 focus:border-accent focus:shadow-field-focus focus:outline-none min-h-10 py-1 text-[13px]"
      />
    </label>
  );

  const videoCover = (
    <div>
      <span className="mb-0.5 flex items-baseline justify-between gap-2">
        <span className="text-[12px] font-semibold text-dim">{tr("Cover")}</span>
        {cover ? (
          <button
            type="button"
            onClick={() => {
              coverSource.current = null;
              coverGeneration.current += 1;
              setCover(null);
            }}
            className="relative -top-[1px] text-[11.5px] font-semibold text-[var(--bad)]"
          >
            {tr("Remove")}
          </button>
        ) : null}
      </span>
      <div className="flex items-center gap-3 rounded-lg border border-line bg-card p-2">
        <label
          onDragOver={(event) => {
            event.preventDefault();
            event.dataTransfer.dropEffect = "copy";
            setCoverOver(true);
          }}
          onDragLeave={() => setCoverOver(false)}
          onDrop={(event) => {
            event.preventDefault();
            setCoverOver(false);
            const picture = Array.from(event.dataTransfer.files).find((file) =>
              file.type.startsWith("image/"),
            );
            if (picture) void pickCover(picture);
            else setError("A cover is a picture. Drop an image file.");
          }}
          className={cn(
            "relative flex size-[56px] flex-none cursor-pointer items-center justify-center overflow-hidden rounded-[8px] bg-[color-mix(in_srgb,var(--ink)_6%,transparent)] text-dim transition-[color,box-shadow] duration-150 hover:text-ink",
            coverOver && "ring-2 ring-accent ring-offset-2 ring-offset-card",
          )}
        >
          {coverUrl ? (
            <img src={coverUrl} alt="" className="size-full object-cover" />
          ) : (
            <ImagePlus className="size-5" aria-hidden />
          )}
          <input
            type="file"
            accept="image/*"
            className="sr-only"
            onChange={(event) => {
              void pickCover(event.target.files?.[0] ?? null);
              event.target.value = "";
            }}
          />
        </label>
        <div className="min-w-0 flex-1">
          <p className="text-[11.5px] leading-[1.4] text-dim">
            {cover
              ? "The still the list draws for this clip."
              : "The still the list and the player draw for it."}
          </p>
          {cover ? (
            <div className="mt-1.5 flex gap-1.5">
              {[
                { key: "video" as const, label: "Video frame" },
                { key: "full" as const, label: "Full picture" },
              ].map((choice) => (
                <button
                  key={choice.key}
                  type="button"
                  onClick={() => void shapeCover(choice.key)}
                  aria-pressed={coverFrame === choice.key}
                  className={cn(
                    "rounded-full border px-2 py-1 text-[11px] font-semibold transition-colors duration-150",
                    coverFrame === choice.key
                      ? "border-accent bg-accent text-on-accent"
                      : "border-line bg-card text-dim hover:text-ink",
                  )}
                >
                  {choice.label}
                </button>
              ))}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );

  const videoCaption = (
    <div className="relative rounded-[10px] border border-line bg-card px-2.5">
      <label className="sr-only" htmlFor="drop-caption">
        {tr("Caption")}
      </label>
      <textarea
        id="drop-caption"
        ref={bodyField}
        value={body}
        onChange={(event) => setBody(event.target.value)}
        rows={3}
        maxLength={4000}
        placeholder={tr("Add a caption...")}
        className="block w-full resize-y border-0 bg-transparent px-0 py-1.5 text-[14px] leading-6 text-ink placeholder:text-dim-80 focus:outline-none"
      />
      <div className="flex items-center gap-0.5 border-t border-line">
        <button
          type="button"
          onClick={() => setEmojiOpen((value) => !value)}
          aria-label={tr("Emoji")}
          title={tr("Emoji")}
          aria-expanded={emojiOpen}
          className="inline-flex size-8 items-center justify-center rounded-full text-dim transition-colors duration-150 hover:bg-ink-6 hover:text-ink"
        >
          <Smile className="size-[17px]" aria-hidden />
        </button>
        <button
          type="button"
          onClick={() => insertAtCaret("#")}
          aria-label={tr("Hashtag")}
          title={tr("Hashtag")}
          className="inline-flex size-8 items-center justify-center rounded-full text-dim transition-colors duration-150 hover:bg-ink-6 hover:text-ink"
        >
          <Hash className="size-[17px]" aria-hidden />
        </button>
        <span className="ms-auto text-[11px] tabular-nums text-dim">
          {body.length}/4000
        </span>
      </div>
      {emojiOpen ? (
        <Suspense fallback={null}>
          <EmojiPicker
            className="absolute bottom-[46px] start-2 z-30"
            onPick={(char) => insertAtCaret(char)}
            onClose={() => setEmojiOpen(false)}
          />
        </Suspense>
      ) : null}
    </div>
  );

  const videoPlace = (
    <div>
      <button
        type="button"
        onClick={() => setPlaceOpen(true)}
        className="flex w-full items-center gap-3 rounded-lg border border-line bg-card px-1.5 py-1 text-left transition-colors duration-150 hover:bg-ink-5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
      >
        <span className="flex size-9 flex-none items-center justify-center rounded-lg bg-[color-mix(in_srgb,var(--accent)_12%,transparent)] text-accent">
          <MapPin className="size-[18px]" aria-hidden />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-[13.5px] font-semibold text-ink">
            {tr("Place")}
          </span>
          <span className="mt-px block truncate text-[11.5px] text-dim">
            {place.trim() || "Add a location to your video"}
          </span>
        </span>
        <span className="flex-none text-[12px] font-semibold text-dim">
          {place.trim() ? "Change" : "Add place"}
        </span>
      </button>
      {place.trim() ? (
        <div className="mt-1 flex flex-wrap gap-1.5">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-line bg-card py-1 pe-1.5 ps-2.5">
            <MapPin className="size-3.5 text-accent" aria-hidden />
            <span className="max-w-[220px] truncate text-[12px] text-ink">
              {place.trim()}
            </span>
            <button
              type="button"
              onClick={() => setPlace("")}
              aria-label={tr("Take the place off")}
              title={tr("Take the place off")}
              className="inline-flex size-5 items-center justify-center rounded-full text-dim transition-colors duration-150 hover:bg-ink-6 hover:text-ink"
            >
              <X className="size-3.5" aria-hidden />
            </button>
          </span>
        </div>
      ) : null}
    </div>
  );

  const vibeSound = (
    <label className="block">
      <span className="mb-2 block text-[12px] font-semibold text-dim">
        {tr("Sound")} <span className="font-normal">{tr("optional")}</span>
      </span>
      <input
        value={music}
        onChange={(event) => setMusic(event.target.value)}
        maxLength={80}
        placeholder={tr("Track — artist")}
        className="w-full rounded-control border border-line bg-card px-4 text-ink transition-[border-color,box-shadow] duration-[160ms] placeholder:text-dim-80 focus:border-accent focus:shadow-field-focus focus:outline-none min-h-10 py-2 text-[13px]"
      />
    </label>
  );

  const stageBlock = (
    <>
      <div
        onDragOver={(event) => {
          if (busy) return;
          event.preventDefault();
          event.dataTransfer.dropEffect = "copy";
          setClipOver(true);
        }}
        onDragLeave={() => setClipOver(false)}
        onDrop={(event) => {
          event.preventDefault();
          setClipOver(false);
          landFiles(Array.from(event.dataTransfer.files));
        }}
        className={cn(
          "group relative mx-auto w-fit max-w-full overflow-hidden rounded-[14px] bg-black transition-shadow duration-150",
          clipOver && "ring-2 ring-accent ring-offset-2 ring-offset-card",
        )}
      >
        <video
          ref={clipStage}
          src={clipUrl ?? undefined}
          playsInline
          muted={clipMuted}
          onClick={() => {
            const stage = clipStage.current;
            if (!stage) return;
            if (stage.paused) void stage.play();
            else stage.pause();
          }}
          onPlay={() => setClipPlaying(true)}
          onPause={() => setClipPlaying(false)}
          onEnded={() => setClipPlaying(false)}
          onTimeUpdate={(event) =>
            setClipTime(event.currentTarget.currentTime)
          }
          onLoadedMetadata={(event) => {
            setClipSpan(
              Number.isFinite(event.currentTarget.duration)
                ? event.currentTarget.duration
                : 0,
            );
            setClipTime(event.currentTarget.currentTime);
            const { videoWidth, videoHeight } = event.currentTarget;
            if (videoWidth && videoHeight) {
              setClipFrame({ width: videoWidth, height: videoHeight });
              setClipRatio(videoWidth / videoHeight);
            }
          }}
          className="block max-h-[40vh] w-auto max-w-full cursor-pointer object-contain"
        />
        {clipPlaying ? null : (
          <button
            type="button"
            onClick={() => void clipStage.current?.play()}
            aria-label={tr("Play the clip")}
            title={tr("Play the clip")}
            className="absolute left-1/2 top-1/2 flex size-14 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-[rgb(8_8_12_/_0.55)] text-white backdrop-blur-sm transition-transform duration-150 hover:scale-[1.04]"
          >
            <Play className="size-6 ps-0.5" aria-hidden />
          </button>
        )}
        <div
          className={cn(
            "absolute inset-x-0 bottom-0 z-10 bg-gradient-to-t from-[rgb(8_8_12_/_0.82)] via-[rgb(8_8_12_/_0.4)] to-transparent px-3 pb-2.5 pt-10 transition-[opacity,transform] duration-200",
            clipPlaying
              ? "pointer-events-none translate-y-1 opacity-0 group-hover:pointer-events-auto group-hover:translate-y-0 group-hover:opacity-100 group-focus-within:pointer-events-auto group-focus-within:translate-y-0 group-focus-within:opacity-100"
              : "translate-y-0 opacity-100",
          )}
        >
          <input
            type="range"
            min={0}
            max={Math.max(clipSpan, 0.1)}
            step={0.05}
            value={Math.min(clipTime, clipSpan)}
            onChange={(event) => {
              const stage = clipStage.current;
              if (!stage) return;
              stage.currentTime = Number(event.target.value);
              setClipTime(stage.currentTime);
            }}
            disabled={!clipSpan}
            aria-label={tr("Seek")}
            title={tr("Seek")}
            className="range-theme h-1 w-full rounded-full disabled:cursor-not-allowed"
            style={{
              background: `linear-gradient(to right, var(--accent) ${
                clipSpan ? Math.round((clipTime / clipSpan) * 100) : 0
              }%, rgb(255 255 255 / 0.28) ${
                clipSpan ? Math.round((clipTime / clipSpan) * 100) : 0
              }%)`,
            }}
          />
          <div className="mt-2 flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                const stage = clipStage.current;
                if (!stage) return;
                if (stage.paused) void stage.play();
                else stage.pause();
              }}
              aria-label={clipPlaying ? "Pause" : "Play"}
              title={clipPlaying ? "Pause" : "Play"}
              className="flex size-8 items-center justify-center rounded-full bg-[rgb(255_255_255_/_0.16)] text-white backdrop-blur-sm transition-transform duration-150 hover:scale-[1.06] active:scale-95"
            >
              {clipPlaying ? (
                <Pause className="size-4 fill-current" aria-hidden />
              ) : (
                <Play className="size-4 fill-current ps-0.5" aria-hidden />
              )}
            </button>
            <span className="text-[11.5px] font-semibold tabular-nums text-white">
              {duration(clipTime)}
              <span className="text-white/55"> / {duration(clipSpan)}</span>
            </span>
            <button
              type="button"
              onClick={() => {
                const next = !clipMuted;
                setClipMuted(next);
                if (clipStage.current) clipStage.current.muted = next;
              }}
              aria-label={clipMuted ? "Unmute" : "Mute"}
              title={clipMuted ? "Unmute" : "Mute"}
              className="ms-auto flex size-8 items-center justify-center rounded-full bg-[rgb(255_255_255_/_0.16)] text-white backdrop-blur-sm transition-transform duration-150 hover:scale-[1.06] active:scale-95"
            >
              {clipMuted ? (
                <VolumeX className="size-4" aria-hidden />
              ) : (
                <Volume2 className="size-4" aria-hidden />
              )}
            </button>
            <button
              type="button"
              onClick={openStudio}
              className="inline-flex items-center gap-1.5 rounded-full bg-[rgb(255_255_255_/_0.92)] px-3 py-1.5 text-[12.5px] font-semibold text-[var(--solid)] transition-transform duration-150 hover:scale-[1.02] active:scale-[0.98]"
            >
              <SlidersHorizontal className="size-[15px]" aria-hidden />
              <span className="relative -top-[1px]">{tr("Edit")}</span>
            </button>
          </div>
        </div>
        <button
          type="button"
          onClick={() => {
            setClipSpan(0);
            setClipTime(0);
            setClipFrame(null);
            autoCover.current = null;
            void pickClip(null);
          }}
          className="absolute end-3 top-3 flex size-8 items-center justify-center rounded-full bg-[rgb(8_8_12_/_0.55)] text-white backdrop-blur-sm transition-transform duration-150 hover:scale-[1.06]"
          aria-label={tr("Remove clip")}
          title={tr("Remove clip")}
        >
          <X className="size-4" aria-hidden />
        </button>
        {reading ? (
          <span className="absolute inset-x-0 top-0 flex items-center justify-center gap-2 bg-[rgb(8_8_12_/_0.6)] py-1.5 text-[11.5px] font-semibold text-white">
            <Loader2 className="size-3.5 animate-spin" aria-hidden />
            {tr("Reading the clip...")}
          </span>
        ) : null}
        {clipOver ? (
          <span className="pointer-events-none absolute inset-0 flex items-center justify-center bg-[rgb(8_8_12_/_0.45)] text-[12.5px] font-semibold text-white">
            {tr("Drop the clip or its cover")}
          </span>
        ) : null}
      </div>
    </>
  );

  const tailRows = (
    <>
      <div className="space-y-2 border-t border-line pt-3">
        {!answering && user?.is_company ? (
          <div
            className={cn(
              "flex items-center gap-3 rounded-lg border p-2 transition-[border-color,background-color] duration-200",
              showcase
                ? "border-accent-30 bg-[color-mix(in_srgb,var(--accent)_5%,transparent)]"
                : "border-line bg-card hover:border-[color-mix(in_srgb,var(--ink)_16%,transparent)]",
            )}
          >
            <span className="flex size-9 flex-none items-center justify-center rounded-[10px] bg-[color-mix(in_srgb,var(--accent)_12%,transparent)] text-accent">
              <Store className="size-4" aria-hidden />
            </span>
            <button
              type="button"
              onClick={() => setShowcaseOpen(true)}
              className="min-w-0 flex-1 text-left"
            >
              <span className="block text-[12px] font-bold text-ink">
                {tr("Showcase")}
              </span>
              <span className="mt-0.5 block truncate text-[10.5px] text-dim">
                {showcase
                  ? `${showcase.name} is on this post`
                  : "Put one of your products on this post"}
              </span>
            </button>
            {showcase ? (
              <button
                type="button"
                onClick={() => setShowcase(null)}
                aria-label={tr("Take the product off")}
                title={tr("Take the product off")}
                className="inline-flex size-8 flex-none items-center justify-center rounded-full text-dim transition-[background-color,color,transform] duration-[160ms] hover:bg-ink-6 hover:text-ink active:scale-[0.94]"
              >
                <X className="size-4" aria-hidden />
              </button>
            ) : (
              <ChevronDown
                className="size-4 flex-none -rotate-90 text-dim"
                aria-hidden
              />
            )}
          </div>
        ) : null}

        <PeoplePicker
          label="Tag people"
          line="on the post"
          hint="Search a name or @handle"
          chosen={tagged}
          onAdd={(person) => setTagged((current) => [...current, person])}
          onRemove={(person) =>
            setTagged((current) =>
              current.filter((row) => String(row.id) !== String(person.id)),
            )
          }
          fetcher={(query) => socialService.mentionable(query)}
        />

        {!poll && !video ? (
          <PeoplePicker
            label="Collaborate"
            line="asked onto it"
            hint="Search who to ask"
            chosen={crew}
            onAdd={(person) => setCrew((current) => [...current, person])}
            onRemove={(person) =>
              setCrew((current) =>
                current.filter((row) => String(row.id) !== String(person.id)),
              )
            }
            fetcher={(query) =>
              collabsService.people(query).then((answer) => answer.people ?? [])
            }
          />
        ) : null}
      </div>

      <div className="space-y-2 border-t border-line pt-3">
        <button
          type="button"
          onClick={() =>
            setSensitive((value) => {
              if (!value) setForKids(false);
              return !value;
            })
          }
          aria-pressed={sensitive}
          className={cn(
            "flex w-full items-center gap-3 rounded-lg border p-2 text-left transition-[border-color,background-color] duration-200",
            sensitive
              ? "border-[var(--bad)] bg-[color-mix(in_srgb,var(--bad)_7%,transparent)]"
              : "border-line bg-card hover:border-[color-mix(in_srgb,var(--ink)_16%,transparent)]",
          )}
        >
          <span
            className={cn(
              "flex size-9 flex-none items-center justify-center rounded-lg border transition-colors duration-200",
              sensitive
                ? "border-transparent bg-[var(--bad)] text-white"
                : "border-line bg-[color-mix(in_srgb,var(--ink)_4%,transparent)] text-dim",
            )}
          >
            <ShieldAlert className="size-4" aria-hidden />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-[12px] font-bold text-ink">
              {tr("Mark as sensitive")}
            </span>
            <span className="mt-0.5 block text-[10.5px] leading-[1.45] text-dim">
              {tr("Adult, violent or graphic. Readers are asked before it is drawn.")}
            </span>
          </span>
          <span
            aria-hidden
            className={cn(
              "relative h-5 w-9 flex-none rounded-full transition-colors duration-200",
              sensitive
                ? "bg-[var(--bad)]"
                : "bg-[color-mix(in_srgb,var(--ink)_16%,transparent)]",
            )}
          >
            <span
              className={cn(
                "absolute top-0.5 size-4 rounded-full bg-white shadow-sm transition-[left] duration-200",
                sensitive ? "left-[18px]" : "left-0.5",
              )}
            />
          </span>
        </button>

        {!answering ? (
          user?.is_private ? (
            <p className="rounded-[14px] border border-line bg-card px-3.5 py-3 text-[11.5px] leading-[1.5] text-dim">
              Kids is public, so a private account&apos;s posts are not shown
              there. Go public again to put this in Kids.
            </p>
          ) : (
            <button
              type="button"
              onClick={() => {
                if (!sensitive) setForKids((value) => !value);
              }}
              aria-pressed={forKids}
              disabled={sensitive}
              className={cn(
                "flex w-full items-center gap-3 rounded-lg border p-2 text-left transition-[border-color,background-color,opacity] duration-200",
                forKids
                  ? "border-accent bg-[color-mix(in_srgb,var(--accent)_7%,transparent)]"
                  : "border-line bg-card hover:border-[color-mix(in_srgb,var(--ink)_16%,transparent)]",
                sensitive && "cursor-not-allowed opacity-55",
              )}
            >
              <span
                className={cn(
                  "flex size-9 flex-none items-center justify-center rounded-lg border transition-colors duration-200",
                  forKids
                    ? "border-transparent bg-accent text-on-accent"
                    : "border-line bg-[color-mix(in_srgb,var(--ink)_4%,transparent)] text-dim",
                )}
              >
                <Baby className="size-4" aria-hidden />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[12px] font-bold text-ink">
                  {tr("For kids")}
                </span>
                <span className="mt-0.5 block text-[10.5px] leading-[1.45] text-dim">
                  {sensitive
                    ? "Sensitive content cannot go in Kids"
                    : forKids
                      ? "In Kids: it appears there if it is rated all-ages"
                      : "Shows in Kids, where only all-ages posts appear"}
                </span>
              </span>
              <span
                aria-hidden
                className={cn(
                  "relative h-5 w-9 flex-none rounded-full transition-colors duration-200",
                  forKids
                    ? "bg-accent"
                    : "bg-[color-mix(in_srgb,var(--ink)_16%,transparent)]",
                )}
              >
                <span
                  className={cn(
                    "absolute top-0.5 size-4 rounded-full bg-white shadow-sm transition-[left] duration-200",
                    forKids ? "left-[18px]" : "left-0.5",
                  )}
                />
              </span>
            </button>
          )
        ) : null}

        <div className="flex items-start gap-3 rounded-lg border border-transparent bg-[color-mix(in_srgb,var(--accent)_6%,transparent)] p-2">
          <span className="flex size-8 flex-none items-center justify-center rounded-lg bg-[color-mix(in_srgb,var(--accent)_14%,transparent)] text-accent">
            <Globe className="size-4" aria-hidden />
          </span>
          <p className="text-[11.5px] leading-[1.5] text-dim">
            {poll
              ? "A poll is public: anybody can read it and answer it, and it stays up until you take it down."
              : vibe
                ? "A Vibe is public, and it stays up until you take it down."
                : "A drop is public: anybody can read it, and it stays up until you take it down."}
          </p>
        </div>
      </div>
    </>
  );

  const footer = (
    <div className="flex items-end justify-between gap-4 py-0.5">
      <div className="min-w-0 flex-1">
        <p className="flex items-baseline gap-2 text-[11px] text-dim">
          <span className="min-w-0 truncate">
            {busy
              ? (stage ?? "Uploading...")
              : video || vibe
                ? ""
                : `${body.length}/4000`}
          </span>
          {busy && progress != null ? (
            <span className="shrink-0 font-medium tabular-nums text-ink">
              {Math.round(progress)}%
            </span>
          ) : null}
        </p>
        {busy && progress != null ? (
          <div
            className="mt-1.5 h-1 overflow-hidden rounded-full bg-[color-mix(in_srgb,var(--ink)_8%,transparent)]"
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(progress)}
          >
            <span
              className="block h-full rounded-full bg-accent"
              style={{
                width: `${Math.min(100, Math.max(0, progress))}%`,
              }}
            />
          </div>
        ) : null}
      </div>
      <div className="flex shrink-0 gap-2">
        {!sound && !video && !vibe ? (
          <Button variant="ghost" size="sm" type="button" onClick={openStudio}>
            {tr("Open editor")}
          </Button>
        ) : null}
        <Button variant="ghost" size="sm" onClick={onClose}>
          {tr("Cancel")}
        </Button>
        <Button
          type="submit"
          form="drop-composer"
          size="sm"
          loading={busy}
          disabled={!ready || busy}
        >
          {answering
            ? "Drop it"
            : video
              ? "Post it"
              : vibe || sound
                ? "Put it up"
                : poll
                  ? "Post poll"
                  : note
                    ? "Post note"
                    : "Post drop"}
        </Button>
      </div>
    </div>
  );

  function openStudio() {
    clipStage.current?.pause();
    setClipPlaying(false);
    if (!studio) {
      navigate("/app/studio");
      return;
    }
    studio.launch(clip ? [clip] : [], ({ file, cover: still, seconds, pieces, words, voice, look }) => {
      clipGeneration.current += 1;
      setReading(false);
      if (clip && clip !== file) void releaseExportFile(clip).catch(() => undefined);
      // Invalidate any cover decode/recrop that was still running in
      // the composer while the editor was open. The editor result is
      // now the only authoritative cover for this clip.
      coverGeneration.current += 1;
      setClip(file);
      setPreviewClip(file);
      setClipSpan(seconds);
      setEditedAt(Date.now());
      setSummary(
        [
          `${pieces} ${pieces === 1 ? "clip" : "clips"}`,
          words ? `${words} over it` : "",
          voice ? "voiceover" : "",
          look !== "original" ? "a look" : "",
          duration(seconds),
        ].filter(Boolean),
      );
      if (still) {
        // Keep the imperative ref in sync immediately; the state
        // effect runs after this callback and a queued cover probe
        // must not observe the previous publishing asset in between.
        coverRef.current = still;
        coverSource.current = still;
        setCoverFrame("video");
        setCover(still);
      } else {
        // ClipEditor deliberately returns null when an existing cover
        // became stale after timeline/canvas edits. Do not retain the
        // old cover in the publishing composer, otherwise the publish
        // step can silently upload a frame that no longer matches the
        // exported video.
        coverRef.current = null;
        coverSource.current = null;
        coverGeneration.current += 1;
        setCover(null);
      }
    });
  }

  if (studio?.editing) return null;
  if (sound) {
    return (
      <>
        <Modal
          open={open}
          onClose={() => {
            if (recording) {
              setRecording(false);
              return;
            }
            onClose();
          }}
          title={heading}
          description={blurb}
          size="xl"
          footer={footer}
        >
          <form
            id="drop-composer"
            onSubmit={submit}
            className="px-2 py-3 sm:px-4"
          >
            <div className="grid gap-3 lg:grid-cols-[minmax(0,300px)_minmax(0,1fr)] lg:items-start">
              <aside className="mx-auto w-full max-w-[280px] lg:mx-0 lg:max-w-none lg:self-stretch lg:rounded-[10px] lg:bg-[color-mix(in_srgb,var(--ink)_3%,transparent)] lg:p-1.5">
                <div className="lg:sticky lg:top-3">
                  <SoundPreview
                    title={title}
                    kind={
                      soundKinds.find((one) => one.key === soundKind)?.label ??
                      "Sound"
                    }
                    coverUrl={coverUrl}
                    coverFile={cover}
                    src={audioUrl}
                    time={previewTime}
                    total={previewTotal}
                    playing={audioPlaying}
                    // Keep the compact preview picker on the same validated
                    // cover path as the main composer picker. Directly
                    // assigning the file skipped size/type checks and left
                    // coverSource unset, so later aspect/filter recropping
                    // could operate on stale or missing source data.
                    onCover={(file) => void pickCover(file)}
                    onRemoveCover={() => {
                      autoCover.current = null;
                      coverRef.current = null;
                      coverSource.current = null;
                      coverGeneration.current += 1;
                      setCover(null);
                    }}
                    onDuration={setProbedDuration}
                  />
                </div>
              </aside>

              <div className="space-y-2.5">
                <div className="rounded-[10px] border border-line bg-card">
                  {audioUrl ? (
                    <div className="p-3">
                      <SoundPlayer
                        src={audioUrl}
                        onPlayingChange={setAudioPlaying}
                        onProgress={(time, total) => {
                          setPreviewTime(time);
                          setPreviewTotal(total);
                        }}
                      />
                      <div className="mt-2 flex items-center gap-3">
                        <span className="min-w-0 flex-1 truncate text-[11px] text-dim">
                          {audio?.name}
                        </span>
                        <button
                          type="button"
                          onClick={() => pickAudio(null)}
                          className="shrink-0 text-[11.5px] font-medium text-accent transition-colors duration-150 hover:underline"
                        >
                          {tr("Change")}
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="p-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <label className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full bg-accent px-4 text-[12px] font-semibold text-on-accent transition-transform duration-150 hover:scale-[1.02] active:scale-[0.98] focus-within:ring-2 focus-within:ring-accent/40 focus-within:ring-offset-2 focus-within:ring-offset-card">
                          <Upload className="size-[15px]" aria-hidden />
                          {tr("Upload")}
                          <input
                            type="file"
                            accept="audio/*"
                            className="sr-only"
                            onChange={(event) => {
                              pickAudio(event.target.files?.[0] ?? null);
                              event.target.value = "";
                            }}
                          />
                        </label>
                        <button
                          type="button"
                          onClick={() => setRecording(true)}
                          className="inline-flex h-9 items-center gap-1.5 rounded-full border border-line bg-card px-4 text-[12px] font-medium text-ink transition-colors duration-150 hover:bg-[color-mix(in_srgb,var(--ink)_4%,transparent)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
                        >
                          <Mic className="size-[15px]" aria-hidden />
                          {tr("Record")}
                        </button>
                      </div>
                      <p className="mt-2 text-[11px] text-dim">
                        {tr("Any audio file · up to 200 MB")}
                      </p>
                    </div>
                  )}
                </div>

                <label className="block">
                  <span className="flex items-baseline justify-between gap-2">
                    <span className="text-[12px] font-medium">{tr("Title")}</span>
                    <span className="text-[11px] tabular-nums text-dim">
                      {title.length}/140
                    </span>
                  </span>
                  <input
                    value={title}
                    onChange={(event) => setTitle(event.target.value)}
                    maxLength={140}
                    placeholder={tr("Give this audio a title")}
                    className="mt-0.5 w-full rounded-lg border border-line bg-card px-4 py-2 text-[14px] text-ink transition-[border-color,box-shadow] duration-[160ms] placeholder:text-dim-80 focus:border-accent focus:shadow-field-focus focus:outline-none"
                  />
                </label>

                <div>
                  <p className="mb-1.5 text-[12px] font-medium">{tr("Category")}</p>
                  <div className="flex flex-wrap gap-1.5">
                    {soundKinds.map((kind) => (
                      <button
                        key={kind.key}
                        type="button"
                        onClick={() => setSoundKind(kind.key)}
                        aria-pressed={soundKind === kind.key}
                        className={cn(
                          "rounded-full px-3 py-1.5 text-[11.5px] font-medium transition-colors duration-150",
                          soundKind === kind.key
                            ? "bg-[var(--accent-soft)] text-accent"
                            : "bg-[color-mix(in_srgb,var(--ink)_5%,transparent)] text-dim hover:text-ink",
                        )}
                      >
                        {kind.label}
                      </button>
                    ))}
                  </div>
                </div>

                {captionField}

                <div className="overflow-hidden rounded-[9px] border border-line bg-card">
                  <button
                    type="button"
                    onClick={() => setPlaylistsOpen((value) => !value)}
                    aria-expanded={playlistsOpen}
                    className="flex w-full items-center gap-3 px-3.5 py-2 text-left"
                  >
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-1.5 text-[12.5px] font-medium">
                        <ListMusic
                          className="size-4 shrink-0 text-accent"
                          aria-hidden
                        />
                        {tr("Playlists")}
                      </span>

                      <span className="block truncate text-[11px] text-dim">
                        {pickedPlaylists.length
                          ? `${pickedPlaylists.length} chosen`
                          : "Save this audio onto your own playlists"}
                      </span>
                    </span>
                    <ChevronDown
                      className={cn(
                        "size-4 shrink-0 text-dim transition-transform duration-150",
                        playlistsOpen && "rotate-180",
                      )}
                      aria-hidden
                    />
                  </button>

                  {playlistsOpen ? (
                    <div className="border-t border-line p-2">
                      {shelves.isLoading ? (
                        <p className="px-2 py-1.5 text-[11.5px] text-dim">
                          {tr("Loading your playlists...")}
                        </p>
                      ) : myPlaylists.length ? (
                        <div className="max-h-[220px] overflow-y-auto">
                          {myPlaylists.map((shelf) => {
                            const chosen = pickedPlaylists.some(
                              (one) => String(one.id) === String(shelf.id),
                            );
                            return (
                              <button
                                key={String(shelf.id)}
                                type="button"
                                onClick={() =>
                                  setPickedPlaylists((current) =>
                                    current.some(
                                      (one) =>
                                        String(one.id) === String(shelf.id),
                                    )
                                      ? current.filter(
                                          (one) =>
                                            String(one.id) !== String(shelf.id),
                                        )
                                      : [...current, shelf],
                                  )
                                }
                                aria-pressed={chosen}
                                className="flex w-full items-center gap-2.5 rounded-[10px] px-2 py-1.5 text-left transition-colors duration-150 hover:bg-[color-mix(in_srgb,var(--ink)_4%,transparent)]"
                              >
                                <CoverArt
                                  seed={seedOf(shelf.seed)}
                                  size={30}
                                  radius={8}
                                />
                                <span className="min-w-0 flex-1 truncate text-[12px] font-medium">
                                  {shelf.name}
                                </span>
                                <span className="shrink-0 text-[11px] tabular-nums text-dim">
                                  {shelf.count ?? 0}
                                </span>
                                <span
                                  className={cn(
                                    "flex size-4 shrink-0 items-center justify-center rounded-full border",
                                    chosen
                                      ? "border-accent bg-accent text-on-accent"
                                      : "border-line",
                                  )}
                                  aria-hidden
                                >
                                  {chosen ? <Check className="size-3" /> : null}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      ) : (
                        <p className="px-2 py-1.5 text-[11.5px] text-dim">
                          {tr("You have no playlists yet.")}
                        </p>
                      )}

                      <div className="mt-1 flex items-center gap-2 border-t border-line px-1 pt-2">
                        <input
                          value={playlistName}
                          onChange={(event) =>
                            setPlaylistName(event.target.value)
                          }
                          maxLength={80}
                          placeholder={tr("New playlist")}
                          onKeyDown={(event) => {
                            if (event.key === "Enter") {
                              event.preventDefault();
                              void makePlaylist();
                            }
                          }}
                          className="min-w-0 flex-1 rounded-lg border border-line bg-card px-3 text-ink transition-[border-color,box-shadow] duration-[160ms] placeholder:text-dim-80 focus:border-accent focus:shadow-field-focus focus:outline-none min-h-9 py-1.5 text-[12px]"
                        />
                        <button
                          type="button"
                          onClick={() => void makePlaylist()}
                          disabled={!playlistName.trim() || makingPlaylist}
                          className="inline-flex h-9 shrink-0 items-center justify-center rounded-lg border border-line bg-card px-3 text-[11.5px] font-medium text-ink transition-colors duration-150 hover:bg-[color-mix(in_srgb,var(--ink)_4%,transparent)] disabled:opacity-50"
                        >
                          {tr("Create")}
                        </button>
                      </div>
                    </div>
                  ) : null}
                </div>

                <PeoplePicker
                  label="Tag people"
                  line="on the post"
                  hint="Search a name or @handle"
                  chosen={tagged}
                  onAdd={(person) =>
                    setTagged((current) => [...current, person])
                  }
                  onRemove={(person) =>
                    setTagged((current) =>
                      current.filter(
                        (row) => String(row.id) !== String(person.id),
                      ),
                    )
                  }
                  fetcher={(query) => socialService.mentionable(query)}
                />

                <PeoplePicker
                  label="Collaborate"
                  line="asked onto it"
                  hint="Search who to ask"
                  chosen={crew}
                  onAdd={(person) => setCrew((current) => [...current, person])}
                  onRemove={(person) =>
                    setCrew((current) =>
                      current.filter(
                        (row) => String(row.id) !== String(person.id),
                      ),
                    )
                  }
                  fetcher={(query) =>
                    collabsService
                      .people(query)
                      .then((answer) => answer.people ?? [])
                  }
                />

                <button
                  type="button"
                  onClick={() => setSensitive((value) => !value)}
                  aria-pressed={sensitive}
                  className={cn(
                    "flex w-full items-start gap-2.5 rounded-lg border p-2 text-left transition",
                    sensitive
                      ? "border-[var(--bad)] bg-[color-mix(in_srgb,var(--bad)_7%,transparent)]"
                      : "border-line bg-card",
                  )}
                >
                  <span
                    className={cn(
                      "mt-0.5 flex size-5 items-center justify-center rounded-[6px] border",
                      sensitive
                        ? "border-[var(--bad)] bg-[var(--bad)] text-white"
                        : "border-line",
                    )}
                  >
                    {sensitive ? <Check className="size-3.5" /> : null}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-1.5 text-[11.5px] font-extrabold">
                      <ShieldAlert className="size-3.5" /> {tr("Mark as sensitive")}
                    </span>
                    <span className="mt-0.5 block text-[10px] text-dim">
                      {tr("Adult, violent or graphic. Readers are asked before it is drawn.")}
                    </span>
                  </span>
                </button>

                {user?.is_private ? (
                  <p className="px-1 text-[11.5px] leading-[1.45] text-dim">
                    Kids is public, so a private account&apos;s posts are not
                    shown there. Go public again to put this in Kids.
                  </p>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      if (!sensitive) setForKids((value) => !value);
                    }}
                    aria-pressed={forKids}
                    disabled={sensitive}
                    className={cn(
                      "flex w-full items-start gap-2.5 rounded-lg border p-2 text-left transition",
                      forKids
                        ? "border-accent bg-[color-mix(in_srgb,var(--accent)_7%,transparent)]"
                        : "border-line bg-card",
                      sensitive && "opacity-55",
                    )}
                  >
                    <span
                      className={cn(
                        "mt-0.5 flex size-5 items-center justify-center rounded-[6px] border",
                        forKids
                          ? "border-accent bg-accent text-on-accent"
                          : "border-line",
                      )}
                    >
                      {forKids ? <Check className="size-3.5" /> : null}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-1.5 text-[11.5px] font-extrabold">
                        <Baby className="size-3.5" /> {tr("For kids")}
                      </span>
                      <span className="mt-0.5 block text-[10px] text-dim">
                        {sensitive
                          ? "Sensitive content cannot go in Kids"
                          : forKids
                            ? "In Kids: it appears there if it is rated all-ages"
                            : "Shows in Kids, where only all-ages posts appear"}
                      </span>
                    </span>
                  </button>
                )}

                <div className="flex items-start gap-2.5 rounded-lg bg-[color-mix(in_srgb,var(--accent)_7%,transparent)] px-3 py-2.5">
                  <Globe
                    className="mt-0.5 size-4 shrink-0 text-accent"
                    aria-hidden
                  />
                  <p className="text-[11.5px] leading-[1.45] text-dim">
                    {tr("A drop is public: anybody can read it, and it stays up until you take it down.")}
                  </p>
                </div>

                {error ? (
                  <p className="rounded-[10px] bg-[color-mix(in_srgb,var(--bad)_8%,transparent)] px-3 py-2 text-[11px] text-[var(--bad)]">
                    <span>{error}</span>
                    {!busy ? <button type="submit" className="ml-2 font-semibold underline" aria-label={tr("Retry publishing")}>{tr("Retry")}</button> : null}
                  </p>
                ) : null}
              </div>
            </div>
          </form>
        </Modal>
        <SoundRecorder
          open={recording}
          onClose={() => setRecording(false)}
          onReady={(file) => pickAudio(file, false)}
        />
      </>
    );
  }

  return (
    <>
      <Modal
        open={open}
        onClose={() => {
          if (recording) {
            setRecording(false);
            return;
          }
          onClose();
        }}
        title={heading}
        description={blurb}
        size="lg"
        footer={footer}
      >
        <form
          id="drop-composer"
          onSubmit={submit}
          className={cn("px-4 py-5 sm:px-6", video ? "space-y-5" : "space-y-6")}
        >
          {sound || video || vibe ? null : captionField}

          {!video && !vibe && wantsClip ? (
            clipUrl ? (
              <div className="relative overflow-hidden rounded-[14px] border border-line bg-black">
                <video
                  ref={clipStage}
                  src={clipUrl}
                  controls
                  playsInline
                  muted
                  className="mx-auto max-h-[380px] w-full object-contain"
                />
                <button
                  type="button"
                  onClick={() => {
                    setClipSpan(0);
                    void pickClip(null);
                  }}
                  className="absolute end-2 top-2 flex size-8 items-center justify-center rounded-full bg-[#13131A]/75 text-white backdrop-blur"
                  aria-label={tr("Remove clip")}
                  title={tr("Remove clip")}
                >
                  <X className="size-4" aria-hidden />
                </button>
              </div>
            ) : null
          ) : null}

          {video || vibe ? (
            clipUrl ? (
              <>
                {stageBlock}
                {vibe ? (
                  <p className="text-[12px] text-dim">
                    {editedAt
                      ? summary.join(" · ")
                      : `${duration(clipSpan)} · not edited · tap Edit to trim, cut or add words`}
                  </p>
                ) : null}
                {video ? videoTitle : null}
                {video ? videoCover : null}
                {videoCaption}
                {vibe ? vibeSound : null}
                {video ? videoPlace : null}
                {tailRows}
              </>
            ) : (
              <ClipDropZone
                onPick={(file) => void pickClip(file)}
                busy={reading}
                refusal={error}
              />
            )
          ) : null}

          {sound ? (
            <>
              <div className="overflow-hidden rounded-[16px] border border-line bg-card">
                <div className="p-3 sm:p-4">
                  {audioUrl ? (
                    <>
                      <SoundPlayer src={audioUrl} />
                      <div className="mt-2 flex items-center gap-3">
                        <span className="min-w-0 flex-1 truncate text-[11px] text-dim">
                          {audio?.name}
                        </span>
                        <button
                          type="button"
                          onClick={() => pickAudio(null)}
                          className="shrink-0 text-[11.5px] font-medium text-accent transition-colors duration-150 hover:underline"
                        >
                          {tr("Change")}
                        </button>
                      </div>
                    </>
                  ) : (
                    <div className="px-2 pb-1 pt-2">
                      <div
                        className="flex h-10 items-end justify-center gap-[3px]"
                        aria-hidden
                      >
                        {waveShape(29, 44).map((height, index) => (
                          <span
                            key={index}
                            className="w-[3px] rounded-full bg-[color-mix(in_srgb,var(--ink)_14%,transparent)]"
                            style={{ height: `${Math.max(14, height)}%` }}
                          />
                        ))}
                      </div>
                      <p className="mt-3 text-center text-[14px] font-semibold">
                        {tr("Put up a sound")}
                      </p>
                      <p className="mt-0.5 text-center text-[11.5px] leading-[1.4] text-dim">
                        {tr("Record one here, or choose a file from this device.")}
                      </p>
                      <div className="mt-3.5 flex flex-wrap items-center justify-center gap-2">
                        <label className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-full bg-accent px-4 text-[12px] font-semibold text-on-accent transition-transform duration-150 hover:scale-[1.02] active:scale-[0.98] focus-within:ring-2 focus-within:ring-accent/40 focus-within:ring-offset-2 focus-within:ring-offset-card">
                          <Upload className="size-[15px]" aria-hidden />
                          {tr("Upload")}
                          <input
                            type="file"
                            accept="audio/*"
                            className="sr-only"
                            onChange={(event) => {
                              pickAudio(event.target.files?.[0] ?? null);
                              event.target.value = "";
                            }}
                          />
                        </label>
                        <button
                          type="button"
                          onClick={() => setRecording(true)}
                          className="inline-flex h-9 items-center gap-1.5 rounded-full border border-line bg-card px-4 text-[12px] font-medium text-ink transition-colors duration-150 hover:bg-[color-mix(in_srgb,var(--ink)_4%,transparent)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
                        >
                          <Mic className="size-[15px]" aria-hidden />
                          {tr("Record")}
                        </button>
                      </div>
                      <p className="mt-2.5 text-center text-[10.5px] text-dim">
                        {tr("Any audio file · up to 200 MB")}
                      </p>
                    </div>
                  )}
                </div>

                <div className="space-y-3 border-t border-line px-3 py-3 sm:px-4">
                  <label className="block">
                    <span className="mb-1.5 flex items-baseline justify-between gap-2">
                      <span className="text-[12px] font-medium">{tr("Title")}</span>
                      <span className="text-[11px] tabular-nums text-dim">
                        {title.length}/140
                      </span>
                    </span>
                    <input
                      value={title}
                      onChange={(event) => setTitle(event.target.value)}
                      maxLength={140}
                      placeholder={tr("Give this audio a title")}
                      className="w-full rounded-control border border-line bg-card px-4 text-ink transition-[border-color,box-shadow] duration-[160ms] placeholder:text-dim-80 focus:border-accent focus:shadow-field-focus focus:outline-none min-h-10 py-2 text-[13px]"
                    />
                  </label>

                  <div>
                    <p className="mb-1.5 text-[12px] font-medium">{tr("Category")}</p>
                    <div className="flex flex-wrap gap-1.5">
                      {soundKinds.map((kind) => (
                        <button
                          key={kind.key}
                          type="button"
                          onClick={() => setSoundKind(kind.key)}
                          aria-pressed={soundKind === kind.key}
                          className={cn(
                            "rounded-full px-3 py-1.5 text-[11.5px] font-medium transition-colors duration-150",
                            soundKind === kind.key
                              ? "bg-[var(--accent-soft)] text-accent"
                              : "bg-[color-mix(in_srgb,var(--ink)_5%,transparent)] text-dim hover:text-ink",
                          )}
                        >
                          {kind.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="flex items-center gap-3">
                    <span className="flex size-11 shrink-0 items-center justify-center overflow-hidden rounded-[10px] border border-line bg-[color-mix(in_srgb,var(--ink)_4%,transparent)] text-dim">
                      {coverUrl ? (
                        <img
                          src={coverUrl}
                          alt=""
                          className="size-full object-cover"
                        />
                      ) : (
                        <ImagePlus className="size-4" aria-hidden />
                      )}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-[12px] font-medium">
                        {tr("Cover")}{" "}
                        <span className="font-normal text-dim">{tr("optional")}</span>
                      </p>
                      <p className="text-[11px] text-dim">
                        {tr("The picture the sound wears")}
                      </p>
                    </div>
                    <label className="inline-flex h-8 shrink-0 cursor-pointer items-center rounded-full border border-line bg-card px-3 text-[11.5px] font-medium text-dim transition-colors duration-150 hover:text-ink focus-within:ring-2 focus-within:ring-accent/40">
                      {cover ? "Replace" : "Choose"}
                      <input
                        type="file"
                        accept="image/*"
                        className="sr-only"
                        onChange={(event) => {
                          void pickCover(event.target.files?.[0] ?? null);
                          event.target.value = "";
                        }}
                      />
                    </label>
                    {cover ? (
                      <button
                        type="button"
                        onClick={() => {
                          autoCover.current = null;
                          coverRef.current = null;
                          coverSource.current = null;
                          coverGeneration.current += 1;
                          setCover(null);
                        }}
                        aria-label={tr("Remove cover")}
                        title={tr("Remove cover")}
                        className="inline-flex size-8 shrink-0 items-center justify-center rounded-full text-dim transition-colors duration-150 hover:bg-ink-6 hover:text-ink"
                      >
                        <X className="size-4" />
                      </button>
                    ) : null}
                  </div>
                </div>
              </div>
              {captionField}

              <div className="overflow-hidden rounded-[14px] border border-line bg-card">
                <button
                  type="button"
                  onClick={() => setPlaylistsOpen((value) => !value)}
                  aria-expanded={playlistsOpen}
                  className="flex w-full items-center gap-3 px-3.5 py-3 text-left"
                >
                  <ListMusic
                    className="size-4 shrink-0 text-accent"
                    aria-hidden
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block text-[12.5px] font-medium">
                      {tr("Playlists")}
                    </span>
                    <span className="block truncate text-[11px] text-dim">
                      {pickedPlaylists.length
                        ? `${pickedPlaylists.length} chosen`
                        : "Save this audio onto your own playlists"}
                    </span>
                  </span>
                  <ChevronDown
                    className={cn(
                      "size-4 shrink-0 text-dim transition-transform duration-150",
                      playlistsOpen && "rotate-180",
                    )}
                    aria-hidden
                  />
                </button>

                {playlistsOpen ? (
                  <div className="border-t border-line p-2">
                    {shelves.isLoading ? (
                      <p className="px-2 py-1.5 text-[11.5px] text-dim">
                        {tr("Loading your playlists...")}
                      </p>
                    ) : myPlaylists.length ? (
                      <div className="max-h-[220px] overflow-y-auto">
                        {myPlaylists.map((shelf) => {
                          const chosen = pickedPlaylists.some(
                            (one) => String(one.id) === String(shelf.id),
                          );
                          return (
                            <button
                              key={String(shelf.id)}
                              type="button"
                              onClick={() =>
                                setPickedPlaylists((current) =>
                                  current.some(
                                    (one) =>
                                      String(one.id) === String(shelf.id),
                                  )
                                    ? current.filter(
                                        (one) =>
                                          String(one.id) !== String(shelf.id),
                                      )
                                    : [...current, shelf],
                                )
                              }
                              aria-pressed={chosen}
                              className="flex w-full items-center gap-2.5 rounded-[10px] px-2 py-1.5 text-left transition-colors duration-150 hover:bg-[color-mix(in_srgb,var(--ink)_4%,transparent)]"
                            >
                              <CoverArt
                                seed={seedOf(shelf.seed)}
                                size={30}
                                radius={8}
                              />
                              <span className="min-w-0 flex-1 truncate text-[12px] font-medium">
                                {shelf.name}
                              </span>
                              <span className="shrink-0 text-[11px] tabular-nums text-dim">
                                {shelf.count ?? 0}
                              </span>
                              <span
                                className={cn(
                                  "flex size-4 shrink-0 items-center justify-center rounded-full border",
                                  chosen
                                    ? "border-accent bg-accent text-on-accent"
                                    : "border-line",
                                )}
                                aria-hidden
                              >
                                {chosen ? <Check className="size-3" /> : null}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    ) : (
                      <p className="px-2 py-1.5 text-[11.5px] text-dim">
                        {tr("You have no playlists yet.")}
                      </p>
                    )}

                    <div className="mt-1 flex items-center gap-2 border-t border-line px-1 pt-2">
                      <input
                        value={playlistName}
                        onChange={(event) =>
                          setPlaylistName(event.target.value)
                        }
                        maxLength={80}
                        placeholder={tr("New playlist")}
                        onKeyDown={(event) => {
                          if (event.key === "Enter") {
                            event.preventDefault();
                            void makePlaylist();
                          }
                        }}
                        className="min-w-0 flex-1 rounded-control border border-line bg-card px-3 text-ink transition-[border-color,box-shadow] duration-[160ms] placeholder:text-dim-80 focus:border-accent focus:shadow-field-focus focus:outline-none min-h-9 py-1.5 text-[12px]"
                      />
                      <button
                        type="button"
                        onClick={() => void makePlaylist()}
                        disabled={!playlistName.trim() || makingPlaylist}
                        className="inline-flex h-9 shrink-0 items-center justify-center rounded-full border border-line bg-card px-3 text-[11.5px] font-medium text-ink transition-colors duration-150 hover:bg-[color-mix(in_srgb,var(--ink)_4%,transparent)] disabled:opacity-50"
                      >
                        {tr("Create")}
                      </button>
                    </div>
                  </div>
                ) : null}
              </div>
            </>
          ) : null}

          {!vibe && !sound && pictures.length ? (
            <div>
              <div className="grid grid-cols-3 gap-1.5">
                {pictures.map((picture, index) => (
                  <div
                    key={`${picture.name}-${index}`}
                    className="relative overflow-hidden rounded-[10px] border border-line bg-black"
                  >
                    <img
                      src={pictureUrls[index]}
                      alt={`Picture ${index + 1}`}
                      className="h-[104px] w-full object-cover"
                    />
                    {index === 0 && pictures.length > 1 ? (
                      <span className="absolute start-1 top-1 rounded-full bg-black/70 px-1.5 py-0.5 text-[8.5px] font-bold text-white">
                        {tr("First")}
                      </span>
                    ) : null}
                    <button
                      type="button"
                      onClick={() =>
                        setPictures((current) =>
                          current.filter((_, position) => position !== index),
                        )
                      }
                      className="absolute end-1 top-1 flex size-6 items-center justify-center rounded-full bg-black/70 text-white"
                      aria-label={`Remove picture ${index + 1}`}
                      title={`Remove picture ${index + 1}`}
                    >
                      <X className="size-3.5" />
                    </button>
                  </div>
                ))}
                {pictures.length < GALLERY ? (
                  <label className="flex h-[104px] cursor-pointer flex-col items-center justify-center gap-1 rounded-[10px] border border-dashed border-line text-dim transition hover:text-ink">
                    <Plus className="size-4" />
                    <span className="text-[9px] font-bold">{tr("Add")}</span>
                    <input
                      type="file"
                      accept="image/*"
                      multiple
                      className="hidden"
                      onChange={(event) => {
                        addPictures(event.target.files);
                        event.target.value = "";
                      }}
                    />
                  </label>
                ) : null}
              </div>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {shapes.map((item) => (
                  <button
                    key={item.key || "original"}
                    type="button"
                    onClick={() => setShape(item.key)}
                    className={cn(
                      "rounded-full border px-2.5 py-1 text-[10px] font-bold transition",
                      shape === item.key
                        ? "border-accent bg-accent text-on-accent"
                        : "border-line bg-card text-dim hover:text-ink",
                    )}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
              {pictures.length > 1 ? (
                <p className="mt-1.5 text-[9.5px] text-dim">
                  {pictures.length} {tr("pictures page behind the first.")}{" "}
                  {pictures.length === GALLERY
                    ? "That is as many as one drop carries."
                    : `${GALLERY - pictures.length} more would fit.`}
                </p>
              ) : null}
            </div>
          ) : null}

          {!video && (poll || pollOn) ? (
            <div className="rounded-[14px] border border-line bg-[color-mix(in_srgb,var(--accent)_5%,var(--card))] p-3">
              <div className="flex items-center justify-between">
                <p className="flex items-center gap-1.5 text-[11px] font-extrabold">
                  <BarChart3 className="size-3.5 text-accent" /> {tr("Poll answers")}
                </p>
                <span className="text-[9px] text-dim">
                  {hours === null
                    ? "Stays open"
                    : (windows.find((window) => window.hours === hours)
                        ?.label ?? "24 hours")}
                </span>
              </div>
              <div className="mt-2 space-y-2">
                {options.map((option, index) => (
                  <div key={index} className="flex items-center gap-2">
                    <label className="flex size-9 shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-[8px] border border-line bg-card text-dim">
                      {option.image ? (
                        <AnswerPicture file={option.image} />
                      ) : (
                        <ImagePlus className="size-3.5" />
                      )}
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(event) => {
                          const image = event.target.files?.[0] ?? null;
                          setOptions((current) =>
                            current.map((row, position) =>
                              position === index ? { ...row, image } : row,
                            ),
                          );
                          event.target.value = "";
                        }}
                      />
                    </label>
                    <input
                      value={option.text}
                      onChange={(event) => {
                        const text = event.target.value;
                        setOptions((current) =>
                          current.map((row, position) =>
                            position === index ? { ...row, text } : row,
                          ),
                        );
                      }}
                      placeholder={`Answer ${index + 1}`}
                      maxLength={80}
                      className="w-full rounded-control border border-line bg-card px-4 text-ink transition-[border-color,box-shadow] duration-[160ms] placeholder:text-dim-80 focus:border-accent focus:shadow-field-focus focus:outline-none min-h-9 flex-1 py-1.5 text-[12px]"
                    />
                    {options.length > 2 ? (
                      <button
                        type="button"
                        className="inline-flex flex-none items-center justify-center rounded-full border border-transparent text-dim transition-[background-color,color,transform] duration-[160ms] hover:bg-ink-6 hover:text-ink active:scale-[0.94] size-9"
                        onClick={() =>
                          setOptions(
                            options.filter((_, position) => position !== index),
                          )
                        }
                        aria-label={`Remove answer ${index + 1}`}
                        title={`Remove answer ${index + 1}`}
                      >
                        <Trash2 className="size-3.5" />
                      </button>
                    ) : null}
                  </div>
                ))}
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                {options.length < 4 ? (
                  <button
                    type="button"
                    className="inline-flex items-center gap-1 text-[10.5px] font-bold text-accent"
                    onClick={() =>
                      setOptions([...options, { text: "", image: null }])
                    }
                  >
                    <Plus className="size-3" /> {tr("Add answer")}
                  </button>
                ) : null}
                <div className="ml-auto flex items-center gap-1.5">
                  {[
                    { key: "choice" as const, label: "Pick one" },
                    { key: "arrange" as const, label: "Put in order" },
                  ].map((kind) => (
                    <button
                      key={kind.key}
                      type="button"
                      onClick={() => setFormat(kind.key)}
                      className={cn(
                        "rounded-full border px-2.5 py-1 text-[10px] font-bold transition",
                        format === kind.key
                          ? "border-accent bg-accent text-on-accent"
                          : "border-line bg-card text-dim hover:text-ink",
                      )}
                    >
                      {kind.label}
                    </button>
                  ))}
                </div>
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-2">
                {format === "choice" ? (
                  <label className="flex items-center gap-1.5 text-[10.5px] font-semibold text-dim">
                    <input
                      type="checkbox"
                      checked={multiple}
                      onChange={(event) => setMultiple(event.target.checked)}
                      className="accent-[var(--accent)]"
                    />
                    {tr("Allow more than one")}
                  </label>
                ) : (
                  <span className="text-[10px] text-dim">
                    {tr("Answers are put in order, so one answer is the rule.")}
                  </span>
                )}
                <div className="ml-auto flex flex-wrap gap-1.5">
                  {windows.map((window) => (
                    <button
                      key={String(window.hours)}
                      type="button"
                      onClick={() => setHours(window.hours)}
                      className={cn(
                        "rounded-full border px-2.5 py-1 text-[10px] font-bold transition",
                        hours === window.hours
                          ? "border-accent bg-accent text-on-accent"
                          : "border-line bg-card text-dim hover:text-ink",
                      )}
                    >
                      {window.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ) : null}

          {video || vibe ? null : (
            <div className="flex flex-wrap items-center gap-1.5">
              {wantsClip ? (
                <label className="inline-flex min-h-[34px] items-center gap-[0.4rem] whitespace-nowrap rounded-full border border-line bg-card px-[0.8rem] text-[0.78rem] font-bold text-dim data-[active=true]:border-accent data-[active=true]:bg-accent data-[active=true]:text-on-accent cursor-pointer">
                  <Clapperboard className="size-3.5" />
                  {clip ? "Replace clip" : "Clip"}
                  <input
                    type="file"
                    accept="video/*"
                    className="hidden"
                    onChange={(event) => {
                      pickClip(event.target.files?.[0] ?? null);
                      event.target.value = "";
                    }}
                  />
                </label>
              ) : null}
              {!vibe && !sound && !note && !wantsClip && !video ? (
                <label className="inline-flex min-h-[34px] items-center gap-[0.4rem] whitespace-nowrap rounded-full border border-line bg-card px-[0.8rem] text-[0.78rem] font-bold text-dim data-[active=true]:border-accent data-[active=true]:bg-accent data-[active=true]:text-on-accent cursor-pointer">
                  <ImagePlus className="size-3.5" />
                  {tr("Photo")}
                  <input
                    type="file"
                    accept="image/*"
                    multiple
                    className="hidden"
                    onChange={(event) => {
                      addPictures(event.target.files);
                      event.target.value = "";
                    }}
                  />
                </label>
              ) : null}
            </div>
          )}

          {plainDrop || wantsClip ? (
            <label className="block">
              <span className="mb-2 block text-[12px] font-semibold text-dim">
                {tr("Place")} <span className="font-normal">{tr("optional")}</span>
              </span>
              <input
                value={place}
                onChange={(event) => setPlace(event.target.value)}
                maxLength={60}
                placeholder={tr("Where was this?")}
                className="w-full rounded-control border border-line bg-card px-4 text-ink transition-[border-color,box-shadow] duration-[160ms] placeholder:text-dim-80 focus:border-accent focus:shadow-field-focus focus:outline-none min-h-10 py-2 text-[12px]"
              />
            </label>
          ) : null}

          {!vibe && !sound && !poll && trackUrl ? (
            <div className="rounded-[12px] border border-line bg-card p-3">
              <div className="flex items-center gap-2">
                <Music2 className="size-4 text-accent" />
                <audio src={trackUrl} controls className="min-w-0 flex-1" />
                <button
                  type="button"
                  className="inline-flex flex-none items-center justify-center rounded-full border border-transparent text-dim transition-[background-color,color,transform] duration-[160ms] hover:bg-ink-6 hover:text-ink active:scale-[0.94] size-8"
                  onClick={() => setTrack(null)}
                  aria-label={tr("Remove the sound")}
                  title={tr("Remove the sound")}
                >
                  <X className="size-4" />
                </button>
              </div>
              <input
                value={trackTitle}
                onChange={(event) => setTrackTitle(event.target.value)}
                maxLength={120}
                placeholder={tr("What is it called?")}
                className="w-full rounded-control border border-line bg-card px-4 text-ink transition-[border-color,box-shadow] duration-[160ms] placeholder:text-dim-80 focus:border-accent focus:shadow-field-focus focus:outline-none mt-2 min-h-9 py-1.5 text-[12px]"
              />
            </div>
          ) : null}

          {!vibe && !sound && !poll && pictures.length ? (
            <label className="inline-flex min-h-[34px] items-center gap-[0.4rem] whitespace-nowrap rounded-full border border-line bg-card px-[0.8rem] text-[0.78rem] font-bold text-dim data-[active=true]:border-accent data-[active=true]:bg-accent data-[active=true]:text-on-accent cursor-pointer">
              <Music2 className="size-3.5" />
              {track ? "Replace the sound" : "Sound behind it"}
              <input
                type="file"
                accept="audio/*"
                className="hidden"
                onChange={(event) => {
                  setTrack(event.target.files?.[0] ?? null);
                  event.target.value = "";
                }}
              />
            </label>
          ) : null}

          {video || vibe ? null : tailRows}

          {error && !(video && !clipUrl) ? (
            <p className="rounded-[10px] bg-[color-mix(in_srgb,var(--bad)_8%,transparent)] px-3 py-2 text-[11px] text-[var(--bad)]">
              <span>{error}</span>
              {!busy ? <button type="submit" className="ml-2 font-semibold underline" aria-label={tr("Retry publishing")}>{tr("Retry")}</button> : null}
            </p>
          ) : null}
        </form>
      </Modal>
      <ShowcasePicker
        open={showcaseOpen}
        chosen={showcase?.id ?? null}
        onClose={() => setShowcaseOpen(false)}
        onPick={(product) => {
          setShowcase(product);
          setShowcaseOpen(false);
        }}
      />
      <SoundRecorder
        open={recording}
        onClose={() => setRecording(false)}
        onReady={(file) => pickAudio(file, false)}
      />
      <PlaceSheet
        open={placeOpen}
        current={place.trim()}
        onClose={() => setPlaceOpen(false)}
        onPick={(name) => {
          setPlace(name ?? "");
          setPlaceOpen(false);
        }}
      />
      <Modal
        open={Boolean(previewClip)}
        onClose={() => setPreviewClip(null)}
        title={tr("Preview edited clip")}
        description="Review the exported result before publishing."
        size="md"
        footer={
          <div className="flex items-center justify-end gap-2">
            <Button variant="ghost" size="sm" onClick={() => setPreviewClip(null)}>
              {tr("Close preview")}
            </Button>
            <Button size="sm" onClick={() => setPreviewClip(null)}>
              {tr("Use this clip")}
            </Button>
          </div>
        }
      >
        {previewClipUrl ? (
          <video
            src={previewClipUrl}
            controls
            playsInline
            className="max-h-[62vh] w-full rounded-lg bg-black"
            aria-label={tr("Edited clip preview")}
          />
        ) : null}
        {previewClip ? <p className="mt-2 text-[11px] text-dim">{previewClip.name}</p> : null}
      </Modal>
    </>
  );
}

function ShowcasePicker({
  open,
  chosen,
  onClose,
  onPick,
}: {
  open: boolean;
  chosen: string | null;
  onClose: () => void;
  onPick: (product: { id: string; name: string } | null) => void;
}) {
  const mine = useQuery({
    queryKey: ["products", "mine"],
    queryFn: () => productsService.mine(),
    enabled: open,
    staleTime: 60_000,
  });
  const rows = (mine.data?.products ?? []).filter(
    (product) => product.is_active,
  );

  return (
    <Modal open={open} onClose={onClose} title={tr("Showcase")} size="sm">
      <div className="pb-2">
        {mine.isLoading ? (
          <p className="px-3 py-4 text-[13px] text-dim">
            {tr("Reading your shelf...")}
          </p>
        ) : rows.length ? (
          <>
            {rows.map((product) => (
              <button
                key={product.id}
                type="button"
                onClick={() => onPick({ id: product.id, name: product.name })}
                aria-pressed={chosen === product.id}
                className={cn(
                  "flex w-full items-center gap-3 rounded-[12px] px-3 py-2.5 text-left transition-colors",
                  chosen === product.id
                    ? "bg-[color-mix(in_srgb,var(--accent)_10%,transparent)]"
                    : "hover:bg-ink-5",
                )}
              >
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[13.5px] font-semibold text-ink">
                    {product.name}
                  </span>
                  {product.description ? (
                    <span className="mt-0.5 block truncate text-[11.5px] text-dim">
                      {product.description}
                    </span>
                  ) : null}
                </span>
                {chosen === product.id ? (
                  <Check className="size-4 flex-none text-accent" aria-hidden />
                ) : null}
              </button>
            ))}
            {chosen ? (
              <button
                type="button"
                onClick={() => onPick(null)}
                className="mt-1 flex w-full items-center gap-2.5 rounded-[12px] px-3 py-2.5 text-left text-[13px] font-medium text-dim transition-colors hover:bg-ink-5"
              >
                <X className="size-4" aria-hidden />
                {tr("Take it off this post")}
              </button>
            ) : null}
          </>
        ) : (
          <>
            <p className="px-3 pt-3 text-[13.5px] font-semibold text-ink">
              {tr("No showcases yet")}
            </p>
            <p className="px-3 pb-3 pt-1 text-[12px] text-dim">
              {tr("Make one on your profile, then come back here.")}
            </p>
          </>
        )}
      </div>
    </Modal>
  );
}
