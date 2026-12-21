import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowUpRight,
  Bookmark,
  Camera,
  Check,
  Copy,
  Download,
  GripVertical,
  Link2,
  ListMusic,
  LoaderCircle,
  MoreVertical,
  Pencil,
  Pause,
  Play,
  Repeat1,
  Send,
  Share2,
  Shuffle,
  SkipBack,
  SkipForward,
  Trash2,
  Users,
  X,
} from "lucide-react";
import { AuthedImage } from "@/components/media/Media";
import { Avatar } from "@/components/ui/Avatar";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog, Modal } from "@/components/overlays/Modal";
import { cn } from "@/utils/cn";
import { duration } from "@/utils/format";
import { audioService } from "@/services/audio.service";
import { uploadAsset } from "@/utils/upload";
import { chatService } from "@/services/chat.service";
import { useSaved } from "@/hooks/useSaved";
import { savedKindOfSound } from "@/store/saved";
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
import { CoverArt, playCount, seedOf, trackLine, trackUnder, waveShape } from "./parts";
import {
  playlistLine,
  playlistWhose,
  RowLike,
  rowQueue,
  rowTrack,
} from "./rows";
import type { AudioRow, Playlist, Track } from "@/types/api";
import { tr } from "@/i18n/live";

export type AudioPanelChoice =
  | { kind: "player"; source?: string }
  | {
      kind: "drops";
      rows: AudioRow[];
      start: number;
      next?: string;
      hasMore?: boolean;
    }
  | { kind: "downloads" }
  | { kind: "playlist"; playlist: Playlist };

const MENU_ITEM =
  "flex w-full items-center gap-3 rounded-[10px] px-3 py-2 text-left text-[12.5px] font-medium transition-colors duration-150 hover:bg-[color-mix(in_srgb,var(--ink)_5%,transparent)] disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40";

const ICON_BUTTON =
  "flex size-[34px] shrink-0 items-center justify-center rounded-full transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40";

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

function PlaylistArt({ playlist }: { playlist: Playlist }) {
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
    <span className="absolute inset-0 flex items-center justify-center bg-[color-mix(in_srgb,var(--accent)_10%,var(--card))] text-accent">
      <ListMusic className="size-10" aria-hidden />
    </span>
  );
}

function Deck({ track }: { track: Track }) {
  const src =
    track.cover?.thumbnail_url || track.cover?.content_url || track.cover_url;
  return (
    <div className="relative mx-auto mt-1 h-[260px] w-full" aria-hidden>
      <span className="pointer-events-none absolute left-[-2%] top-[58%] size-[230px] -translate-y-[60%] rounded-full bg-[radial-gradient(circle,color-mix(in_srgb,var(--accent)_38%,transparent)_0%,color-mix(in_srgb,var(--accent)_21%,transparent)_65%,transparent_100%)] blur-2xl" />
      <span className="absolute left-1/2 top-1/2 block size-[177px] -translate-x-[calc(50%-70px)] -translate-y-1/2 rounded-full border border-[rgb(255_255_255_/_0.08)] bg-[var(--solid)]">
        <span className="absolute inset-[13px] rounded-full border border-[rgb(255_255_255_/_0.05)]" />
        <span className="absolute inset-[27px] rounded-full border border-[rgb(255_255_255_/_0.05)]" />
        <span className="absolute inset-[41px] rounded-full border border-[rgb(255_255_255_/_0.05)]" />
        <span className="absolute left-1/2 top-1/2 flex size-[58px] -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-accent">
          <span className="block size-[11px] rounded-full bg-[var(--solid)]" />
        </span>
      </span>
      <span className="absolute left-1/2 top-1/2 block h-[206px] w-[206px] -translate-x-[calc(50%+13px)] -translate-y-1/2 overflow-hidden rounded-[24px]">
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
  playing,
  onSeek,
}: {
  seed: number;
  progress: number;
  playing?: boolean;
  onSeek: (ratio: number) => void;
}) {
  const bars = useMemo(() => waveShape(seed, 50), [seed]);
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
      className="relative mt-1.5 flex h-16 w-full cursor-pointer touch-none items-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
    >
      {bars.map((height, index) => (
        <span key={index} className="flex min-w-0 flex-1 justify-center">
          <span
            className={cn(
              "block w-[3px] rounded-[2px]",
              index / bars.length < progress ? "bg-accent" : "bg-line",
            )}
            style={{
              height: `${Math.round(6 + (height / 100) * 46)}px`,
              transformOrigin: "bottom",
              animation: playing
                ? `xelvic-wave-pulse ${900 + (index % 4) * 90}ms ease-in-out ${index * 26}ms infinite`
                : undefined,
            }}
          />
        </span>
      ))}
    </div>
  );
}

function QueueRow({
  track,
  onAddToPlaylist,
}: {
  track: Track;
  onAddToPlaylist?: (track: Track) => void;
}) {
  const player = usePlayer();
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);
  const menu = useRef<HTMLDivElement>(null);
  const on = player.current?.id === track.id;
  const playing = on && player.playing;
  const drop = track.source === "drop" || track.kind === "sound";

  useEffect(() => {
    if (!menuOpen) return;
    const onDown = (event: PointerEvent) => {
      if (!menu.current?.contains(event.target as Node)) setMenuOpen(false);
    };
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, [menuOpen]);

  return (
    <div
      className={cn(
        "flex items-center gap-0.5 rounded-[10px] border bg-card transition-colors duration-150 pr-1",
        on ? "border-accent/45" : "border-line hover:border-accent/30",
      )}
    >
      <button
        type="button"
        onClick={() => player.play(track, player.queue)}
        className="flex min-w-0 flex-1 items-center gap-3 rounded-[10px] py-2 pl-2.5 pr-0 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
      >
        <TrackCover track={track} size={40} />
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
      <div ref={menu} className="relative shrink-0">
        <button
          type="button"
          onClick={() => setMenuOpen((open) => !open)}
          aria-label={`More about ${trackLine(track)}`} title={`More about ${trackLine(track)}`}
          aria-expanded={menuOpen}
          className="flex size-8 items-center justify-center rounded-full text-dim transition-colors duration-150 hover:bg-ink-6 hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
        >
          <MoreVertical className="size-[18px]" aria-hidden />
        </button>
        {menuOpen ? (
          <div className="absolute right-0 top-full z-20 mt-1 w-52 rounded-[14px] border border-line bg-card p-1 shadow-[0_18px_44px_-26px_color-mix(in_srgb,var(--ink)_50%,transparent)]">
            <button
              type="button"
              className={MENU_ITEM}
              onClick={() => {
                setMenuOpen(false);
                player.play(track, player.queue);
              }}
            >
              <Play className="size-4 text-dim" aria-hidden />
              {tr("Play now")}
            </button>
            <button
              type="button"
              className={MENU_ITEM}
              onClick={() => {
                setMenuOpen(false);
                onAddToPlaylist?.(track);
              }}
            >
              <ListMusic className="size-4 text-dim" aria-hidden />
              {tr("Add to a playlist")}
            </button>
            {drop ? (
              <button
                type="button"
                className={MENU_ITEM}
                onClick={() => {
                  setMenuOpen(false);
                  navigate(`/app/drops/${track.id}`);
                }}
              >
                <ArrowUpRight className="size-4 text-dim" aria-hidden />
                {tr("Open the post")}
              </button>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  );
}

function TrackAboutModal({
  track,
  open,
  onClose,
  onAddToPlaylist,
}: {
  track: Track | null;
  open: boolean;
  onClose: () => void;
  onAddToPlaylist?: (track: Track) => void;
}) {
  const downloads = useDownloads();
  const { toast } = useToast();
  const [busy, setBusy] = useState(false);

  if (!track) return null;

  const kept = downloads.some((row) => row.key === downloadKey(track));
  const facts: { label: string; value: string }[] = [
    { label: "By", value: track.artist || "Unknown" },
    ...(track.kind === "podcast"
      ? [{ label: "Episode", value: track.title }]
      : []),
    { label: "Length", value: duration(track.seconds ?? 0) },
    { label: "Played", value: playCount(track.plays) },
    {
      label: "On this browser",
      value: kept ? "Kept" : "Fetched when played",
    },
  ];

  async function toggleKeep() {
    if (!track || busy) return;
    setBusy(true);
    try {
      if (kept) {
        await removeDownload(downloadKey(track));
        toast({ title: tr("Removed from downloads"), tone: "success" });
      } else {
        await downloadTrack(track);
        toast({
          title: tr("Kept on this browser"),
          description: tr("It plays from here without the network."),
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
      setBusy(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={trackLine(track)}
      description={track.artist}
      size="lg"
    >
      <div className="px-5 py-4">
        <div className="space-y-1.5">
          {facts.map((fact) => (
            <div key={fact.label} className="flex items-center gap-3">
              <span className="w-[110px] shrink-0 text-[12px] text-dim">
                {fact.label}
              </span>
              <span className="min-w-0 flex-1 truncate text-[12px] font-semibold">
                {fact.value}
              </span>
            </div>
          ))}
        </div>

        <div className="mt-4 space-y-1 border-t border-line pt-3">
          <button
            type="button"
            onClick={() => {
              onClose();
              onAddToPlaylist?.(track);
            }}
            className="flex w-full items-center gap-3 rounded-[12px] px-2 py-2.5 text-left transition-colors duration-150 hover:bg-[color-mix(in_srgb,var(--ink)_5%,transparent)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
          >
            <ListMusic className="size-[18px] shrink-0 text-dim" aria-hidden />
            <span className="min-w-0 flex-1">
              <span className="block text-[12.5px] font-semibold">
                {tr("Add to a playlist")}
              </span>
              <span className="block text-[11px] text-dim">
                {tr("Yours, or a new one named here.")}
              </span>
            </span>
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => void toggleKeep()}
            className="flex w-full items-center gap-3 rounded-[12px] px-2 py-2.5 text-left transition-colors duration-150 hover:bg-[color-mix(in_srgb,var(--ink)_5%,transparent)] disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
          >
            {kept ? (
              <Trash2 className="size-[18px] shrink-0 text-dim" aria-hidden />
            ) : (
              <Download className="size-[18px] shrink-0 text-dim" aria-hidden />
            )}
            <span className="min-w-0 flex-1">
              <span className="block text-[12.5px] font-semibold">
                {kept ? "Remove from downloads" : "Download"}
              </span>
              <span className="block text-[11px] text-dim">
                {kept
                  ? downloads.length === 1
                    ? "1 track kept on this browser"
                    : `${downloads.length} tracks kept on this browser`
                  : "Keeps a copy on this browser."}
              </span>
            </span>
          </button>
        </div>
      </div>
    </Modal>
  );
}

function ShareTrackModal({
  track,
  open,
  onClose,
}: {
  track: Track | null;
  open: boolean;
  onClose: () => void;
}) {
  const { toast } = useToast();
  const [chosen, setChosen] = useState<Set<string>>(() => new Set());
  const [sending, setSending] = useState(false);
  const threads = useQuery({
    queryKey: ["threads-share"],
    queryFn: () => chatService.threads(),
    enabled: open,
    staleTime: 20_000,
  });

  useEffect(() => {
    if (!open) {
      setChosen(new Set());
      setSending(false);
    }
  }, [open]);

  if (!track) return null;

  const line = `${track.title} — ${track.artist}`;
  const payload = {
    track: {
      id: track.id,
      kind: track.kind,
      title: track.title,
      artist: track.artist,
      artist_slug: track.artist_slug,
      artist_id: track.artist_id,
      artist_avatar: track.artist_avatar,
      series: track.series ?? undefined,
      episode: track.episode ?? undefined,
      seconds: track.seconds,
      seed: track.seed,
      ...(track.source === "drop" || track.kind === "sound"
        ? { source: "drop" }
        : {}),
    },
  };

  async function send() {
    if (!chosen.size || sending) return;
    setSending(true);
    try {
      for (const threadId of chosen) {
        await chatService.send(threadId, {
          kind: "text",
          body: line,
          payload,
          client_id: crypto.randomUUID(),
        });
      }
      toast({
        title: chosen.size === 1 ? "Sent" : `Sent to ${chosen.size} convos`,
        tone: "success",
      });
      onClose();
    } catch (error) {
      toast({
        title: tr("Could not send it"),
        description: error instanceof Error ? error.message : "Try again.",
        tone: "error",
      });
    } finally {
      setSending(false);
    }
  }

  async function shareOutside() {
    if (!track) return;
    try {
      if (navigator.share) {
        await navigator.share({ title: track.title, text: line });
        onClose();
        return;
      }
      await navigator.clipboard.writeText(line);
      toast({ title: tr("Copied"), description: line, tone: "success" });
    } catch {
      // Dismissed or refused; nothing left to do.
    }
  }

  const people = threads.data?.threads ?? [];

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={tr("Share this song")}
      description={line}
      size="lg"
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            {tr("Cancel")}
          </Button>
          <Button
            onClick={() => void send()}
            loading={sending}
            disabled={!chosen.size}
          >
            {chosen.size ? `Send to ${chosen.size}` : "Send"}
          </Button>
        </div>
      }
    >
      <div className="px-5 py-4">
        <button
          type="button"
          onClick={() => void shareOutside()}
          className="flex w-full items-center gap-3 rounded-[14px] border border-line bg-[var(--accent-soft)] p-3 text-left transition-colors duration-150 hover:border-accent/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
        >
          <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-accent text-on-accent">
            <Share2 className="size-4" aria-hidden />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-[12px] font-semibold">
              {tr("Share outside")}
            </span>
            <span className="block text-[10.5px] text-dim">
              {tr("Uses the system share, or copies the song's line.")}
            </span>
          </span>
        </button>

        <p className="mb-2 mt-5 text-[11px] font-medium text-dim">
          {tr("Send to a convo")}
        </p>
        {threads.isLoading ? (
          <p className="py-3 text-xs text-dim">{tr("Loading convos...")}</p>
        ) : threads.isError ? (
          <div className="py-3">
            <p className="text-xs text-dim">{tr("The convos could not be loaded.")}</p>
            <button
              type="button"
              onClick={() => void threads.refetch()}
              className="mt-2 text-[12px] font-semibold text-accent"
            >
              {tr("Try again")}
            </button>
          </div>
        ) : !people.length ? (
          <p className="py-3 text-xs text-dim">{tr("No convos yet.")}</p>
        ) : (
          <div className="no-scrollbar max-h-[38dvh] space-y-1 overflow-y-auto">
            {people.slice(0, 20).map((thread) => {
              const person =
                thread.member ?? thread.members?.[0]?.user ?? thread.other;
              const name =
                thread.title || person?.name || person?.username || "Convo";
              const on = chosen.has(String(thread.id));
              return (
                <button
                  key={thread.id}
                  type="button"
                  disabled={sending}
                  onClick={() =>
                    setChosen((current) => {
                      const next = new Set(current);
                      if (next.has(String(thread.id))) next.delete(String(thread.id));
                      else next.add(String(thread.id));
                      return next;
                    })
                  }
                  className={cn(
                    "flex w-full items-center gap-3 rounded-[12px] px-2 py-2 text-left transition-colors duration-150 disabled:opacity-60",
                    on
                      ? "bg-[color-mix(in_srgb,var(--accent)_10%,transparent)]"
                      : "hover:bg-[color-mix(in_srgb,var(--ink)_5%,transparent)]",
                  )}
                >
                  <Avatar
                    user={person}
                    name={name}
                    src={thread.avatar}
                    size={34}
                  />
                  <span className="min-w-0 flex-1 truncate text-[12px] font-medium">
                    {name}
                  </span>
                  <span
                    className={cn(
                      "flex size-5 shrink-0 items-center justify-center rounded-full border",
                      on
                        ? "border-accent bg-accent text-on-accent"
                        : "border-line",
                    )}
                  >
                    {on ? <Check className="size-3" aria-hidden /> : null}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </Modal>
  );
}

function PlayerBody({
  source,
  onAddToPlaylist,
}: {
  source?: string;
  onAddToPlaylist?: (track: Track) => void;
}) {
  const player = usePlayer();
  const downloads = useDownloads();
  const { has: isSavedOn, toggle: toggleSaved } = useSaved();
  const { toast } = useToast();
  const [saving, setSaving] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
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
        <p className="text-[13px] font-medium">{tr("Nothing is playing")}</p>
        <p className="mt-1 text-[12px] leading-[1.4] text-dim">
          {tr("Pick something from the shelves and it opens here.")}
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
        toast({ title: tr("Removed from downloads"), tone: "success" });
      } else {
        await downloadTrack(track);
        toast({
          title: tr("Kept on this browser"),
          description: tr("It plays from here without the network."),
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
  const progress =
    total > 0 ? Math.min(1, Math.max(0, player.time / total)) : 0;
  const drop = track.source === "drop" || track.kind === "sound";
  const saveKind = savedKindOfSound(track);
  const saved = isSavedOn(saveKind, String(track.id));
  const ahead = player.index >= 0 ? player.queue.slice(player.index + 1) : [];

  return (
    <div className="pb-1">
      <div className="flex items-center justify-center gap-1.5 px-4 pt-2">
        <span className="text-[11.5px] text-dim">{tr("Playing from")}</span>
        <span className="truncate text-[11.5px] font-medium">
          {source || "Wave"}
        </span>
      </div>

      <Deck track={track} />

      <div className="mt-1 flex items-start gap-2 px-4">
        <div className="min-w-0 flex-1">
          <h2 className="line-clamp-2 text-[20px] font-semibold leading-[1.16] tracking-[-0.02em]">
            {trackLine(track)}
          </h2>
          <p className="mt-0.5 truncate text-[12.5px] text-dim">
            {trackUnder(track)}
          </p>
          {player.failed ? (
            <p className="mt-1.5 text-[11.5px] text-dim">
              {tr("Could not play this track")}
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
            onClick={() => void toggleSaved(saveKind, String(track.id))}
            aria-pressed={saved}
            aria-label={saved ? "Remove from saved" : "Save"}
            title={saved ? "Remove from saved" : "Save"}
            className={cn(
              ICON_BUTTON,
              saved ? "text-accent" : "text-dim hover:text-ink",
            )}
          >
            <Bookmark
              className={cn("size-[18px]", saved && "fill-current")}
              aria-hidden
            />
          </button>
          <button
            type="button"
            onClick={() => setShareOpen(true)}
            aria-label={tr("Share")}
            title={tr("Share")}
            className={cn(ICON_BUTTON, "text-dim hover:text-ink")}
          >
            <Share2 className="size-[18px]" aria-hidden />
          </button>
          <button
            type="button"
            onClick={() => void keep()}
            disabled={saving}
            aria-pressed={kept}
            aria-label={kept ? "Remove from downloads" : "Download"}
            title={kept ? "Remove from downloads" : "Download"}
            className={cn(
              ICON_BUTTON,
              "disabled:opacity-60",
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
          playing={player.playing}
          onSeek={(ratio) => player.seek(ratio * (total || 0))}
        />
        <div className="flex items-center justify-between text-[11px] tabular-nums text-dim">
          <span>{duration(player.time)}</span>
          <span>{duration(total)}</span>
        </div>
      </div>

      <div className="mt-1 flex items-center justify-between px-3">
        <button
          type="button"
          onClick={player.toggleShuffle}
          aria-pressed={player.shuffle}
          aria-label={tr("Shuffle")} title={tr("Shuffle")}
          className={cn(
            "flex size-[42px] items-center justify-center rounded-full transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40",
            player.shuffle
              ? "bg-[color-mix(in_srgb,var(--accent)_16%,transparent)] text-accent"
              : "bg-[color-mix(in_srgb,var(--ink)_5%,transparent)] text-dim hover:text-ink",
          )}
        >
          <Shuffle className="size-[18px]" aria-hidden />
        </button>

        <button
          type="button"
          onClick={player.previous}
          aria-label={tr("Previous")} title={tr("Previous")}
          className="flex size-10 items-center justify-center rounded-full text-ink transition-colors duration-150 hover:text-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
        >
          <SkipBack className="size-[25px] fill-current" aria-hidden />
        </button>

        <button
          type="button"
          onClick={player.toggle}
          aria-label={player.playing ? "Pause" : "Play"} title={player.playing ? "Pause" : "Play"}
        >
          <span className="flex size-[64px] items-center justify-center rounded-full bg-accent text-on-accent">
            {player.loading ? (
              <span className="size-6 animate-spin rounded-full border-2 border-[color-mix(in_srgb,var(--on-accent)_30%,transparent)] border-t-[var(--on-accent)]" />
            ) : player.playing ? (
              <Pause className="size-7 fill-current" aria-hidden />
            ) : (
              <Play className="ml-1 size-7 fill-current" aria-hidden />
            )}
          </span>
        </button>

        <button
          type="button"
          onClick={player.next}
          aria-label={tr("Next")} title={tr("Next")}
          className="flex size-10 items-center justify-center rounded-full text-ink transition-colors duration-150 hover:text-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
        >
          <SkipForward className="size-[25px] fill-current" aria-hidden />
        </button>

        <button
          type="button"
          onClick={player.toggleRepeat}
          aria-pressed={player.repeat}
          aria-label={tr("Repeat one")} title={tr("Repeat one")}
          className={cn(
            "flex size-[42px] items-center justify-center rounded-full transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40",
            player.repeat
              ? "bg-[color-mix(in_srgb,var(--accent)_16%,transparent)] text-accent"
              : "bg-[color-mix(in_srgb,var(--ink)_5%,transparent)] text-dim hover:text-ink",
          )}
        >
          <Repeat1 className="size-[18px]" aria-hidden />
        </button>
      </div>

      {ahead.length ? (
        <div className="mt-3 border-t border-line pb-1">
          <div className="flex items-baseline justify-between gap-3 px-2 pb-2 pt-2">
            <h3 className="text-[15px] font-semibold tracking-[-0.01em]">
              {tr("Up next")}
            </h3>
            <span className="text-[11px] text-dim">
              {ahead.length} {tr("in the queue")}
            </span>
          </div>
          <div className="space-y-0.5 px-2">
            {ahead.slice(0, 6).map((one) => (
              <QueueRow
                key={`${one.id}-${one.kind ?? ""}`}
                track={one}
                onAddToPlaylist={onAddToPlaylist}
              />
            ))}
          </div>
        </div>
      ) : null}

      <ShareTrackModal
        track={track}
        open={shareOpen}
        onClose={() => setShareOpen(false)}
      />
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
        title: tr("Could not take that off"),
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
        <p className="mt-3 text-[13px] font-medium">
          {tr("Nothing downloaded here yet")}
        </p>
        <p className="mt-1 text-[12px] leading-[1.4] text-dim">
          {tr("Downloads kept in the phone app live on that phone. Download a track from the player here and it appears in this list, on this browser.")}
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
                    <Pause
                      className="size-3.5 fill-current text-white"
                      aria-hidden
                    />
                  ) : (
                    <Play
                      className="ml-0.5 size-3.5 fill-current text-white"
                      aria-hidden
                    />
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
              aria-label={`Remove ${row.title} from downloads`} title={`Remove ${row.title} from downloads`}
            >
              <Trash2 className="size-4" aria-hidden />
            </button>
          </div>
        );
      })}
    </div>
  );
}

interface PlaylistShare {
  id: string;
  where: string;
  to?: string;
  to_username?: string;
  token?: string;
  link?: string;
  at?: string;
}

const SHEET_ROW =
  "flex w-full items-center gap-3 rounded-[12px] px-3 py-3 text-left text-[13px] font-semibold transition-colors duration-150 hover:bg-[color-mix(in_srgb,var(--ink)_5%,transparent)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40";

function PlaylistTrackRow({
  row,
  rows,
  index,
  mine,
  dragged,
  onDragStart,
  onDragEnd,
  onDrop,
  onTakeOff,
}: {
  row: AudioRow;
  rows: AudioRow[];
  index: number;
  mine: boolean;
  dragged: boolean;
  onDragStart: (index: number) => void;
  onDragEnd: () => void;
  onDrop: (index: number) => void;
  onTakeOff: (track: Track) => void;
}) {
  const player = usePlayer();
  const navigate = useNavigate();
  const { has, toggle } = useSaved();
  const track = rowTrack(row);
  const kind = savedKindOfSound(track);
  const saved = has(kind, String(track.id));
  const on =
    player.current?.id === track.id &&
    (player.current?.source ?? "track") === (track.source ?? "track");
  const playing = on && player.playing;
  const [menuOpen, setMenuOpen] = useState(false);
  const menu = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const onDown = (event: PointerEvent) => {
      if (!menu.current?.contains(event.target as Node)) setMenuOpen(false);
    };
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, [menuOpen]);

  return (
    <div
      onDragOver={(event) => {
        if (mine) event.preventDefault();
      }}
      onDrop={(event) => {
        if (!mine) return;
        event.preventDefault();
        onDrop(index);
      }}
      className={cn(
        "flex items-center gap-1 rounded-lg pr-1 transition-[background-color,opacity] duration-150 hover:bg-[color-mix(in_srgb,var(--ink)_4%,transparent)]",
        dragged && "opacity-40",
      )}
    >
      <button
        type="button"
        onClick={() => {
          if (on) player.toggle();
          else player.play(track, rowQueue(rows));
        }}
        className="group/row flex min-w-0 flex-1 items-center gap-3 rounded-[12px] px-1.5 py-1 text-left focus-visible:outline-none"
      >
        <span className="relative block shrink-0">
          <PanelCover row={row} size={40} />
          <span
            className={cn(
              "absolute inset-0 flex items-center justify-center rounded-[9px] bg-[rgb(10_10_16_/_0.45)] transition-opacity duration-150",
              on ? "opacity-100" : "opacity-0 group-hover/row:opacity-100",
            )}
          >
            {playing ? (
              <Pause className="size-3.5 fill-current text-white" aria-hidden />
            ) : (
              <Play
                className="ml-0.5 size-3.5 fill-current text-white"
                aria-hidden
              />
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
          <span className="block truncate text-[11px] text-dim">
            {row.artist}
          </span>
        </span>
        <span className="shrink-0 text-[10.5px] tabular-nums text-dim">
          {duration(row.seconds ?? row.duration ?? 0)}
        </span>
      </button>

      <div ref={menu} className="relative flex shrink-0 items-center">
        <button
          type="button"
          onClick={() => setMenuOpen((open) => !open)}
          aria-label={`Options for ${row.title ?? row.name}`} title={`Options for ${row.title ?? row.name}`}
          className="flex size-7 items-center justify-center rounded-full text-dim transition-colors duration-150 hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
        >
          <MoreVertical className="size-4" aria-hidden />
        </button>
        {mine ? (
          <span
            draggable
            title={tr("Drag to reorder")}
            onDragStart={(event) => {
              event.dataTransfer.effectAllowed = "move";
              onDragStart(index);
            }}
            onDragEnd={onDragEnd}
            className="flex size-7 cursor-grab items-center justify-center text-dim active:cursor-grabbing"
          >
            <GripVertical className="size-4" aria-hidden />
          </span>
        ) : null}
        {menuOpen ? (
          <div className="absolute right-0 top-full z-20 mt-1 w-52 rounded-[14px] border border-line bg-card p-1 shadow-[0_18px_44px_-26px_color-mix(in_srgb,var(--ink)_50%,transparent)]">
            <button
              type="button"
              onClick={() => void toggle(kind, String(track.id))}
              className={MENU_ITEM}
            >
              <Bookmark
                className={cn("size-4 text-dim", saved && "fill-current")}
                aria-hidden
              />
              {saved ? "Saved" : "Save"}
            </button>
            {mine ? (
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  onTakeOff(track);
                }}
                className={MENU_ITEM}
              >
                <Trash2 className="size-4 text-dim" aria-hidden />
                {tr("Take off the playlist")}
              </button>
            ) : null}
            {row.source === "drop" ? (
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  navigate(`/app/drops/${track.id}`);
                }}
                className={MENU_ITEM}
              >
                <ArrowUpRight className="size-4 text-dim" aria-hidden />
                {tr("Open the post")}
              </button>
            ) : null}
          </div>
        ) : null}
      </div>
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
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const detail = useQuery({
    queryKey: ["playlist", playlist.id],
    queryFn: () => audioService.playlist(playlist.id),
    staleTime: 30_000,
  });
  const card = detail.data?.playlist ?? playlist;
  const mine = Boolean(card.mine);
  const tracks = detail.data?.tracks ?? [];
  const [order, setOrder] = useState<Track[] | null>(null);
  const showing = order ?? tracks;
  const rows = showing.map(
    (one) => ({ ...one, source: one.source ?? "catalogue" }) as AudioRow,
  );
  const first = rows[0];
  const [shareOpen, setShareOpen] = useState(false);
  const [ownerOpen, setOwnerOpen] = useState(false);
  const [renameOpen, setRenameOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [name, setName] = useState(card.name);
  const [busy, setBusy] = useState(false);
  const [coverBusy, setCoverBusy] = useState(false);
  const [dragged, setDragged] = useState<number | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const seekRef = useRef<HTMLDivElement>(null);

  const shares = useQuery({
    queryKey: ["playlist-shares", playlist.id],
    queryFn: () => audioService.shares(playlist.id),
    enabled: shareOpen && mine,
  });
  const threads = useQuery({
    queryKey: ["threads-share"],
    queryFn: () => chatService.threads(),
    enabled: shareOpen,
    staleTime: 20_000,
  });

  useEffect(() => {
    setOrder(null);
  }, [detail.data]);

  const nowKey = player.current
    ? `${player.current.source === "drop" ? "drop" : "track"}:${player.current.id}`
    : "";
  const nowAt = showing.findIndex(
    (one) => `${one.source === "drop" ? "drop" : "track"}:${one.id}` === nowKey,
  );
  const now = nowAt >= 0 ? showing[nowAt] : null;
  const next = nowAt >= 0 ? (showing[nowAt + 1] ?? null) : null;
  const playingNow = Boolean(now) && player.playing;
  const nowTotal = player.duration || now?.seconds || 0;
  const nowProgress =
    now && nowTotal > 0 ? Math.min(1, Math.max(0, player.time / nowTotal)) : 0;

  function seekTo(clientX: number) {
    const rect = seekRef.current?.getBoundingClientRect();
    if (!rect || !rect.width || !nowTotal) return;
    const ratio = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
    player.seek(ratio * nowTotal);
  }

  async function refresh() {
    await queryClient.invalidateQueries({ queryKey: ["playlist", playlist.id] });
    await queryClient.invalidateQueries({ queryKey: ["audio-home"] });
    await queryClient.invalidateQueries({ queryKey: ["audio-playlist-keys"] });
  }

  async function rename() {
    if (!name.trim() || busy) return;
    setBusy(true);
    try {
      await audioService.updatePlaylist(playlist.id, { name: name.trim() });
      await refresh();
      setRenameOpen(false);
      toast({ title: tr("Renamed"), tone: "success" });
    } catch (error) {
      toast({
        title: tr("Could not rename it"),
        description: error instanceof Error ? error.message : "Try again.",
        tone: "error",
      });
    } finally {
      setBusy(false);
    }
  }

  async function paintCover(file: File) {
    if (coverBusy) return;
    setOwnerOpen(false);
    setCoverBusy(true);
    try {
      const asset = await uploadAsset(file, { kind: "image" });
      await audioService.updatePlaylist(playlist.id, {
        name: card.name,
        cover: asset.id,
      });
      await refresh();
      toast({ title: tr("Picture changed"), tone: "success" });
    } catch (error) {
      toast({
        title: tr("Could not change the picture"),
        description: error instanceof Error ? error.message : "Try again.",
        tone: "error",
      });
    } finally {
      setCoverBusy(false);
    }
  }

  async function dropCover() {
    if (coverBusy) return;
    setOwnerOpen(false);
    setCoverBusy(true);
    try {
      await audioService.updatePlaylist(playlist.id, {
        name: card.name,
        cover: null,
      });
      await refresh();
      toast({ title: tr("Picture taken away"), tone: "success" });
    } catch (error) {
      toast({
        title: tr("Could not change the picture"),
        description: error instanceof Error ? error.message : "Try again.",
        tone: "error",
      });
    } finally {
      setCoverBusy(false);
    }
  }

  async function takeDown() {
    if (busy) return;
    setBusy(true);
    try {
      await audioService.deletePlaylist(playlist.id);
      queryClient.removeQueries({ queryKey: ["playlist", playlist.id] });
      await queryClient.invalidateQueries({ queryKey: ["audio-home"] });
      await queryClient.invalidateQueries({ queryKey: ["audio-playlist-keys"] });
      setDeleteOpen(false);
      onClose();
    } catch (error) {
      toast({
        title: tr("Could not take it down"),
        description: error instanceof Error ? error.message : "Try again.",
        tone: "error",
      });
    } finally {
      setBusy(false);
    }
  }

  async function takeOff(track: Track) {
    if (!track.item || busy) return;
    setBusy(true);
    try {
      await audioService.removeTrack(playlist.id, String(track.item));
      setOrder(null);
      await refresh();
      toast({ title: tr("Taken off the playlist"), tone: "success" });
    } catch (error) {
      toast({
        title: tr("Could not take it off"),
        description: error instanceof Error ? error.message : "Try again.",
        tone: "error",
      });
    } finally {
      setBusy(false);
    }
  }

  function move(from: number, to: number) {
    if (from === to) return;
    const list = [...showing];
    const moved = list.splice(from, 1)[0];
    if (!moved) return;
    list.splice(to, 0, moved);
    setOrder(list);
    const places = list.map((one) => (one.item ? String(one.item) : ""));
    if (places.some((one) => !one)) return;
    void audioService
      .reorder(playlist.id, places)
      .then(() => refresh())
      .catch(() => {
        setOrder(null);
        toast({ title: tr("Could not reorder the playlist"), tone: "error" });
      });
  }

  async function makeLink() {
    if (busy) return;
    setBusy(true);
    try {
      const made = await audioService.share(playlist.id, { link: true });
      await queryClient.invalidateQueries({
        queryKey: ["playlist-shares", playlist.id],
      });
      if (made.token) {
        const url = `${window.location.origin}/s/${made.token}`;
        await navigator.clipboard.writeText(url);
        toast({
          title: tr("Link copied"),
          description: tr("Anyone holding it can listen."),
          tone: "success",
        });
      } else {
        toast({
          title: tr("Link ready"),
          description: made.link || "Open the share sheet to copy it.",
          tone: "info",
        });
      }
    } catch (error) {
      toast({
        title: tr("Could not make a link"),
        description: error instanceof Error ? error.message : "Try again.",
        tone: "error",
      });
    } finally {
      setBusy(false);
    }
  }

  async function shareTo(threadId: string) {
    if (busy) return;
    setBusy(true);
    try {
      await audioService.share(playlist.id, { thread: threadId });
      await queryClient.invalidateQueries({
        queryKey: ["playlist-shares", playlist.id],
      });
      setShareOpen(false);
      toast({
        title: tr("Sent"),
        description: tr("The playlist landed in that convo."),
        tone: "success",
      });
    } catch (error) {
      toast({
        title: tr("Could not send it"),
        description: error instanceof Error ? error.message : "Try again.",
        tone: "error",
      });
    } finally {
      setBusy(false);
    }
  }

  async function revoke(share: PlaylistShare) {
    try {
      await audioService.unshare(playlist.id, share.id);
      await queryClient.invalidateQueries({
        queryKey: ["playlist-shares", playlist.id],
      });
    } catch (error) {
      toast({
        title: tr("Could not take that back"),
        description: error instanceof Error ? error.message : "Try again.",
        tone: "error",
      });
    }
  }

  return (
    <div className="pb-3">
      <div className="px-3 pt-2">
        <div className="flex items-start gap-3">
          <div className="relative size-[120px] shrink-0 overflow-hidden rounded-[10px] bg-card ring-1 ring-line">
            <PlaylistArt playlist={card} />
            {mine ? (
              <button
                type="button"
                disabled={coverBusy}
                onClick={() => fileRef.current?.click()}
                title={tr("Change the picture")}
                aria-label={tr("Change the picture")}
                className="absolute bottom-1.5 right-1.5 flex size-6 items-center justify-center rounded-full border border-white/25 bg-black/40 text-white backdrop-blur-sm transition-colors duration-150 hover:bg-black/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/50 disabled:opacity-50"
              >
                <Camera className="size-3" aria-hidden />
              </button>
            ) : null}
            {coverBusy ? (
              <span className="absolute inset-0 flex flex-col items-center justify-center gap-1 bg-black/55 text-white backdrop-blur-[1px]">
                <LoaderCircle className="size-4 animate-spin" aria-hidden />
                <span className="text-[8.5px] font-medium">{tr("Uploading")}</span>
              </span>
            ) : null}
          </div>

          <div className="min-w-0 flex-1">
            <h2 className="line-clamp-2 text-3xl font-extrabold leading-[1.2] tracking-[-0.3px]">
              {card.name}
            </h2>
            <p className="mt-1 truncate text-sm text-dim">{playlistLine(card)}</p>
            <p className="mt-0.5 truncate text-[11px] text-dim">{playlistWhose(card)}</p>
            {!mine && card.shared ? (
              <span className="mt-1.5 inline-flex items-center rounded-full bg-[var(--accent-soft)] px-2 py-0.5 text-[10px] font-medium text-accent">
                {card.owner ? `Listen only — by ${card.owner}` : "Listen only"}
              </span>
            ) : null}
          </div>
        </div>

        <div className="mt-3 flex items-center gap-2">
          <button
            type="button"
            disabled={!rows.length}
            onClick={() => {
              if (now) {
                player.toggle();
                return;
              }
              if (first) player.play(rowTrack(first), rowQueue(rows));
            }}
            className="flex h-9 min-w-0 flex-1 items-center justify-center gap-2 rounded-full bg-accent px-4 text-[12.5px] font-bold text-on-accent transition-[transform,filter] duration-150 hover:brightness-105 active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 disabled:opacity-55"
          >
            {playingNow ? (
              <Pause className="size-[15px] fill-current" aria-hidden />
            ) : (
              <Play className="ml-0.5 size-[15px] fill-current" aria-hidden />
            )}
            {playingNow ? "Pause" : now ? "Resume" : "Play all"}
          </button>
          {mine ? (
            <>
              <button
                type="button"
                onClick={() => setOwnerOpen(true)}
                title={tr("Playlist settings")}
                aria-label={tr("Playlist settings")}
                className="flex size-9 shrink-0 items-center justify-center rounded-full border border-line bg-card text-dim transition-colors duration-150 hover:border-accent/40 hover:text-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
              >
                <MoreVertical className="size-[17px]" aria-hidden />
              </button>
              <button
                type="button"
                onClick={() => setShareOpen(true)}
                title={tr("Share playlist")}
                aria-label={tr("Share playlist")}
                className="flex size-9 shrink-0 items-center justify-center rounded-full border border-line bg-card text-dim transition-colors duration-150 hover:border-accent/40 hover:text-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
              >
                <Share2 className="size-[17px]" aria-hidden />
              </button>
            </>
          ) : null}
        </div>
      </div>

      {now ? (
        <div className="relative mx-3 mt-3 overflow-hidden rounded-[10px] border border-line bg-card">
          <div className="flex items-center gap-3 p-2.5 pb-3">
            <span className="relative block size-11 shrink-0 overflow-hidden rounded-[10px]">
              <TrackCover track={now} size={44} />
              {player.playing ? (
                <span className="absolute inset-0 flex items-end justify-center gap-[3px] bg-black/40 pb-2">
                  {[0, 1, 2].map((bar) => (
                    <span
                      key={bar}
                      className="w-[3px] origin-bottom rounded-full bg-white"
                      style={{
                        height: "14px",
                        animation: `voice-dance ${620 + bar * 110}ms ease-in-out ${bar * 90}ms infinite`,
                      }}
                    />
                  ))}
                </span>
              ) : (
                <span className="absolute inset-0 bg-black/20" />
              )}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[12.5px] font-semibold">
                {now.title}
              </span>
              <span className="block truncate text-[10.5px] text-dim">
                {now.artist}
              </span>
            </span>
            <div className="flex shrink-0 items-center gap-0.5">
              <button
                type="button"
                onClick={() => player.previous()}
                title={tr("Previous")}
                aria-label={tr("Previous")}
                className="flex size-8 items-center justify-center rounded-full text-dim transition-colors duration-150 hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
              >
                <SkipBack className="size-4 fill-current" aria-hidden />
              </button>
              <button
                type="button"
                onClick={() => player.toggle()}
                title={player.playing ? "Pause" : "Play"}
                aria-label={player.playing ? "Pause" : "Play"}
                className="flex size-8 items-center justify-center rounded-full bg-accent text-on-accent transition-transform duration-150 active:scale-[0.96] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
              >
                {player.playing ? (
                  <Pause className="size-3.5 fill-current" aria-hidden />
                ) : (
                  <Play className="ml-0.5 size-3.5 fill-current" aria-hidden />
                )}
              </button>
              <button
                type="button"
                onClick={() => player.next()}
                title={tr("Next")}
                aria-label={tr("Next")}
                className="flex size-8 items-center justify-center rounded-full text-dim transition-colors duration-150 hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
              >
                <SkipForward className="size-4 fill-current" aria-hidden />
              </button>
            </div>
          </div>
          <div className="flex items-center gap-2.5 px-3 pb-1.5">
            <span className="shrink-0 text-[10px] tabular-nums text-dim">
              {duration(player.time)}
            </span>
            <div
              ref={seekRef}
              role="slider"
              aria-label={tr("Seek")}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(nowProgress * 100)}
              tabIndex={0}
              onPointerDown={(event) => {
                event.currentTarget.setPointerCapture(event.pointerId);
                seekTo(event.clientX);
              }}
              onPointerMove={(event) => {
                if (event.buttons === 1) seekTo(event.clientX);
              }}
              onKeyDown={(event) => {
                if (event.key === "ArrowLeft") {
                  event.preventDefault();
                  player.seek(Math.max(0, player.time - 5));
                }
                if (event.key === "ArrowRight") {
                  event.preventDefault();
                  player.seek(Math.min(nowTotal, player.time + 5));
                }
              }}
              className="relative h-4 min-w-0 flex-1 cursor-pointer touch-none focus-visible:outline-none"
            >
              <span className="absolute inset-x-0 top-1/2 h-1 -translate-y-1/2 rounded-full bg-[color-mix(in_srgb,var(--ink)_14%,transparent)]" />
              <span
                className="absolute left-0 top-1/2 h-1 -translate-y-1/2 rounded-full bg-accent"
                style={{ width: `${nowProgress * 100}%` }}
              />
              <span
                className="absolute top-1/2 size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-accent ring-2 ring-[var(--card)]"
                style={{ left: `${nowProgress * 100}%` }}
              />
            </div>
            <span className="shrink-0 text-[10px] tabular-nums text-dim">
              {duration(nowTotal)}
            </span>
          </div>

          {next ? (
            <div className="flex items-center gap-2 border-t border-line px-3 py-1.5">
              <span className="text-[10px] font-medium text-dim">{tr("Next")}</span>
              <span className="min-w-0 flex-1 truncate text-[11px] text-ink">
                {next.title}
              </span>
            </div>
          ) : null}
        </div>
      ) : null}

      <div className="mt-3 px-2">
        {detail.isLoading ? (
          <div className="flex items-center gap-2 px-2 pb-3 pt-2 text-[12px] text-dim">
            <LoaderCircle className="size-3.5 animate-spin" aria-hidden />
            {tr("Loading...")}
          </div>
        ) : detail.isError ? (
          <div className="px-2 pb-3 pt-2">
            <p className="text-[12px] leading-[1.4] text-dim">
              {tr("The tracks could not be loaded.")}
            </p>
            <button
              type="button"
              onClick={() => void detail.refetch()}
              className="mt-2 text-[12px] font-semibold text-accent"
            >
              {tr("Try again")}
            </button>
          </div>
        ) : rows.length ? (
          rows.map((row, index) => (
            <PlaylistTrackRow
              key={`${row.source ?? ""}-${row.id}`}
              row={row}
              rows={rows}
              index={index}
              mine={mine}
              dragged={dragged === index}
              onDragStart={setDragged}
              onDragEnd={() => setDragged(null)}
              onDrop={(to) => {
                if (dragged !== null) move(dragged, to);
                setDragged(null);
              }}
              onTakeOff={(track) => void takeOff(track)}
            />
          ))
        ) : (
          <div className="px-2 py-10 text-center">
            <ListMusic className="mx-auto size-6 text-dim" aria-hidden />
            <p className="mt-2 text-[13px] font-semibold">
              {mine ? "Nothing on this playlist yet" : "Nothing to play here"}
            </p>
            <p className="mt-1 text-[11.5px] text-dim">
              {mine
                ? "Add a song from any track's menu."
                : "Held down for now."}
            </p>
          </div>
        )}
      </div>

      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) void paintCover(file);
          event.target.value = "";
        }}
      />

      <Modal
        open={shareOpen}
        onClose={() => setShareOpen(false)}
        title={tr("Share playlist")}
        description="Send it into a convo or copy a link."
        size="lg"
      >
        <div className="px-5 py-4">
          <button
            type="button"
            onClick={() => void makeLink()}
            disabled={busy}
            className="flex w-full items-center gap-3 rounded-[14px] border border-line bg-[var(--accent-soft)] p-3 text-left transition hover:border-accent/40 disabled:opacity-60"
          >
            <span className="flex size-10 items-center justify-center rounded-full bg-accent text-on-accent">
              <Link2 className="size-4" aria-hidden />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[12px] font-semibold">
                {tr("Copy a link")}
              </span>
              <span className="block text-[10px] text-dim">
                {tr("Anyone with the link can listen, even without an account.")}
              </span>
            </span>
            <Copy className="size-4 text-accent" aria-hidden />
          </button>

          {mine ? (
            <div className="mt-5">
              <p className="mb-2 text-[11px] font-semibold text-dim">
                {tr("Who has it")}
              </p>
              {shares.isLoading ? (
                <p className="py-3 text-[12px] text-dim">{tr("Loading...")}</p>
              ) : !shares.data?.shared_with.length ? (
                <p className="py-3 text-[12px] text-dim">{tr("Nobody yet.")}</p>
              ) : (
                <div className="space-y-1.5">
                  {shares.data.shared_with.map((share) => (
                    <div
                      key={share.id}
                      className="flex items-center gap-3 rounded-[12px] border border-line px-3 py-2"
                    >
                      <span className="flex size-8 items-center justify-center rounded-full bg-[var(--accent-soft)] text-accent">
                        {share.token ? (
                          <Link2 className="size-3.5" aria-hidden />
                        ) : (
                          <Users className="size-3.5" aria-hidden />
                        )}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[12px] font-semibold">
                          {share.token
                            ? "A link"
                            : share.to || share.to_username || "Someone"}
                        </span>
                        <span className="block text-[10px] text-dim">
                          {share.token ? "Anyone holding it" : "In a convo"}
                        </span>
                      </span>
                      <button
                        type="button"
                        onClick={() => void revoke(share)}
                        className="text-[10px] font-semibold text-dim hover:text-[var(--bad)]"
                      >
                        {tr("Revoke")}
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : null}

          <div className="mt-5">
            <p className="mb-2 text-[11px] font-semibold text-dim">
              {tr("Send to a convo")}
            </p>
            {threads.isLoading ? (
              <p className="py-3 text-[12px] text-dim">{tr("Loading convos...")}</p>
            ) : !threads.data?.threads.length ? (
              <p className="py-3 text-[12px] text-dim">{tr("No convos yet.")}</p>
            ) : (
              <div className="max-h-[38dvh] space-y-1 overflow-y-auto">
                {threads.data.threads.slice(0, 20).map((thread) => {
                  const person =
                    thread.member ?? thread.members?.[0]?.user ?? thread.other;
                  const title =
                    thread.title ||
                    person?.name ||
                    person?.username ||
                    "Convo";
                  return (
                    <button
                      key={thread.id}
                      type="button"
                      disabled={busy}
                      onClick={() => void shareTo(thread.id)}
                      className="flex w-full items-center gap-3 rounded-[12px] px-2 py-2 text-left transition hover:bg-[color-mix(in_srgb,var(--ink)_5%,transparent)] disabled:opacity-60"
                    >
                      <Avatar
                        user={person}
                        name={title}
                        src={thread.avatar}
                        size={34}
                      />
                      <span className="min-w-0 flex-1 truncate text-[12px] font-semibold">
                        {title}
                      </span>
                      <Send className="size-3.5 text-dim" aria-hidden />
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </Modal>

      <Modal
        open={ownerOpen}
        onClose={() => setOwnerOpen(false)}
        title={tr("Playlist settings")}
      >
        <div className="p-2 pb-3">
          <button
            type="button"
            onClick={() => {
              setOwnerOpen(false);
              setName(card.name);
              setRenameOpen(true);
            }}
            className={SHEET_ROW}
          >
            <Pencil className="size-[18px] text-dim" aria-hidden />
            {tr("Rename it")}
          </button>
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className={SHEET_ROW}
          >
            <Camera className="size-[18px] text-dim" aria-hidden />
            {card.cover ? "Change the picture" : "Give it a picture"}
          </button>
          {card.cover ? (
            <button
              type="button"
              onClick={() => void dropCover()}
              className={SHEET_ROW}
            >
              <X className="size-[18px] text-dim" aria-hidden />
              {tr("Take the picture away")}
            </button>
          ) : null}
          <button
            type="button"
            onClick={() => {
              setOwnerOpen(false);
              setShareOpen(true);
            }}
            className={SHEET_ROW}
          >
            <Users className="size-[18px] text-dim" aria-hidden />
            {tr("Who has it")}
          </button>
          <button
            type="button"
            onClick={() => {
              setOwnerOpen(false);
              setDeleteOpen(true);
            }}
            className={cn(SHEET_ROW, "text-[var(--bad)]")}
          >
            <Trash2 className="size-[18px]" aria-hidden />
            {tr("Take it down")}
          </button>
        </div>
      </Modal>

      <Modal
        open={renameOpen}
        onClose={() => setRenameOpen(false)}
        title={tr("Rename playlist")}
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setRenameOpen(false)}>
              {tr("Cancel")}
            </Button>
            <Button onClick={() => void rename()} loading={busy}>
              {tr("Save")}
            </Button>
          </div>
        }
      >
        <div className="px-5 py-4">
          <input
            value={name}
            onChange={(event) => setName(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") void rename();
            }}
            maxLength={400}
            autoFocus
            placeholder={tr("Playlist name")}
            className="min-h-10 w-full rounded-control border border-line bg-card px-4 py-3 text-ink transition-[border-color,box-shadow] duration-[160ms] placeholder:text-dim-80 focus:border-accent focus:shadow-field-focus focus:outline-none"
          />
        </div>
      </Modal>

      <ConfirmDialog
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        onConfirm={() => void takeDown()}
        title={tr("Take this playlist down?")}
        body="It leaves your shelf and every link and convo card stops working. This cannot be undone."
        confirmLabel="Take it down"
        destructive
        loading={busy}
      />
    </div>
  );
}

export function AudioPanel({
  choice,
  onClose,
  onAddToPlaylist,
  onShowPlayer,
}: {
  choice: AudioPanelChoice | null;
  onClose: () => void;
  onAddToPlaylist?: (track: Track) => void;
  onShowPlayer?: () => void;
}) {
  const player = usePlayer();
  const body = useRef<HTMLDivElement>(null);
  const [shown, setShown] = useState<AudioPanelChoice | null>(choice);
  const [aboutOpen, setAboutOpen] = useState(false);
  const [shareTrack, setShareTrack] = useState<Track | null>(null);

  useEffect(() => {
    if (choice) {
      setShown(choice);
      return;
    }
    const timer = window.setTimeout(() => setShown(null), 300);
    return () => window.clearTimeout(timer);
  }, [choice]);

  const open = choice !== null;
  const view = choice ?? shown;
  const key =
    view?.kind === "playlist" ? `playlist-${view.playlist.id}` : view?.kind;

  useEffect(() => {
    if (view?.kind !== "playlist") return;
    body.current?.scrollTo({ top: 0 });
  }, [key, view?.kind]);

  const current = player.current;

  useEffect(() => {
    setAboutOpen(false);
  }, [key, open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  return (
    <>
      <div
        className={cn(
          "fixed inset-0 z-40 bg-[rgb(10_10_16_/_0.34)] transition-opacity duration-300 motion-reduce:transition-none xl:hidden",
          open ? "opacity-100" : "pointer-events-none opacity-0",
        )}
        onClick={onClose}
        aria-hidden
      />
      <aside
        aria-hidden={!open}
        aria-label={
          !view
            ? "Wave"
            : view.kind === "playlist"
              ? "Playlist"
              : view.kind === "drops"
                ? "Wave drops"
                : view.kind === "downloads"
                  ? "Downloaded"
                  : "Player"
        }
        className={cn(
          "group fixed inset-y-0 right-0 z-50 flex w-full max-w-[410px] flex-col border-l border-line bg-page shadow-[-24px_0_60px_-40px_color-mix(in_srgb,var(--ink)_60%,transparent)] transition-[transform,width,opacity] duration-300 ease-out motion-reduce:transition-none xl:sticky xl:top-16 xl:z-auto xl:max-h-none xl:max-w-none xl:shrink-0 xl:self-start xl:overflow-hidden xl:rounded-[18px] xl:border xl:bg-card xl:shadow-none",
          view ? "xl:h-[calc(100dvh-4.5rem)]" : "xl:h-0",
          open
            ? "translate-x-0 opacity-100 xl:w-[380px] xl:translate-x-0 xl:opacity-100"
            : "pointer-events-none translate-x-full opacity-0 xl:w-0 xl:translate-x-0 xl:border-0 xl:opacity-100",
        )}
      >
        <div className="flex h-full w-full shrink-0 flex-col xl:w-[380px]">
          {view ? (
            <>
              <button
                type="button"
                onClick={onClose}
                className="absolute right-2 top-2 z-10 flex size-9 shrink-0 items-center justify-center rounded-full bg-black/10 text-dim opacity-0 transition-opacity duration-150 hover:text-ink focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 group-hover:opacity-100"
                aria-label={tr("Close")} title={tr("Close")}
              >
                <X className="size-[22px]" aria-hidden />
              </button>
              {view.kind === "player" && current ? (
                <button
                  type="button"
                  onClick={() => setAboutOpen(true)}
                  aria-label={tr("About this song")} title={tr("About this song")}
                  aria-haspopup="dialog"
                  className="absolute right-11 top-2 z-10 flex size-9 items-center justify-center rounded-full bg-black/10 text-dim opacity-100 transition-opacity duration-150 hover:text-ink focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 xl:opacity-0 xl:group-hover:opacity-100 mr-2"
                >
                  <MoreVertical className="size-[18px]" aria-hidden />
                </button>
              ) : null}

              <div
                ref={body}
                className={cn(
                  "min-h-0 flex-1",
                  view.kind === "drops"
                    ? "overflow-hidden"
                    : "no-scrollbar overflow-y-auto pb-[calc(20px+env(safe-area-inset-bottom,0px))] xl:pb-2",
                )}
              >
                {view.kind === "player" ? (
                  <PlayerBody
                    source={view.source}
                    onAddToPlaylist={onAddToPlaylist}
                  />
                ) : view.kind === "drops" ? (
                  <AudioFeedDeck
                    rows={view.rows}
                    start={view.start}
                    next={view.next}
                    hasMore={view.hasMore}
                    onShare={(track) => setShareTrack(track)}
                    onAddToPlaylist={onAddToPlaylist}
                    onShowPlayer={onShowPlayer}
                  />
                ) : view.kind === "downloads" ? (
                  <DownloadsBody />
                ) : (
                  <PlaylistBody playlist={view.playlist} onClose={onClose} />
                )}
              </div>
            </>
          ) : null}
        </div>
      </aside>

      <TrackAboutModal
        track={current}
        open={aboutOpen}
        onClose={() => setAboutOpen(false)}
        onAddToPlaylist={onAddToPlaylist}
      />

      <ShareTrackModal
        track={shareTrack}
        open={Boolean(shareTrack)}
        onClose={() => setShareTrack(null)}
      />
    </>
  );
}
