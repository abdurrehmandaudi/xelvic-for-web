import { useRef, useState, type CSSProperties } from "react";
import { useNavigate } from "react-router-dom";
import {
  ListMusic,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  Repeat,
  Shuffle,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { AuthedImage } from "@/components/media/Media";
import { LikeButton } from "@/features/audio/rows";
import { seedOf, waveShape } from "@/features/audio/parts";
import { cn } from "@/utils/cn";
import { duration } from "@/utils/format";
import { usePlayer } from "@/hooks/usePlayer";
import { tr } from "@/i18n/live";

const QUIET =
  "inline-flex shrink-0 cursor-pointer items-center justify-center rounded-full text-dim transition-colors duration-150 hover:bg-[color-mix(in_srgb,var(--ink)_5%,transparent)] hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40";

const CARD =
  "border border-line bg-card shadow-[0_18px_44px_-26px_color-mix(in_srgb,var(--ink)_50%,transparent)]";

export function PlayerBar({
  offset,
  rail = false,
}: {
  offset: "desktop" | "mobile";
  rail?: boolean;
}) {
  const player = usePlayer();
  const navigate = useNavigate();
  const [mode, setMode] = useState<"bar" | "card">("bar");
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null);
  const grab = useRef<{ dx: number; dy: number } | null>(null);
  const frame = useRef<HTMLDivElement>(null);
  const lastVolume = useRef(0.9);

  if (!player.current || player.barHidden) return null;

  const track = player.current;
  const total = player.duration || track.seconds || 0;
  const ratio = total ? Math.min(1, Math.max(0, player.time / total)) : 0;
  const seekStyle = {
    "--seek": `${Math.round(ratio * 100)}%`,
  } as CSSProperties;
  const volumeStyle = {
    background: `linear-gradient(to right, var(--accent) ${Math.round(player.volume * 100)}%, color-mix(in srgb, var(--ink) 14%, transparent) ${Math.round(player.volume * 100)}%)`,
  };
  const src =
    track.cover_url || track.cover?.thumbnail_url || track.cover?.content_url;
  const artist = player.failed
    ? "Could not play this track"
    : track.artist;

  const cover = (size: string, radius: string) =>
    src ? (
      <AuthedImage src={src} alt="" className={cn("shrink-0", size, radius)} />
    ) : (
      <span
        className={cn(
          "flex shrink-0 items-center justify-center bg-[color-mix(in_srgb,var(--accent)_10%,transparent)]",
          size,
          radius,
        )}
      >
        <ListMusic className="size-[18px] text-accent" aria-hidden />
      </span>
    );

  const playButton = (size: string, glyph: string) => (
    <button
      type="button"
      className={cn(
        "flex shrink-0 cursor-pointer items-center justify-center rounded-full bg-accent text-on-accent transition-transform duration-150 hover:scale-[1.05] active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40",
        size,
      )}
      onClick={player.toggle}
      aria-label={player.playing ? "Pause" : "Play"} title={player.playing ? "Pause" : "Play"}
    >
      {player.loading ? (
        <span
          className={cn(
            "animate-spin rounded-full border-2 border-[color-mix(in_srgb,var(--on-accent)_30%,transparent)] border-t-[var(--on-accent)]",
            glyph,
          )}
        />
      ) : player.playing ? (
        <Pause className={cn("fill-current", glyph)} />
      ) : (
        <Play className={cn("ml-0.5 fill-current", glyph)} />
      )}
    </button>
  );

  const seekLine = (
    <input
      type="range"
      min={0}
      max={Math.max(total, 0.1)}
      step={0.1}
      value={Math.min(player.time, total)}
      onChange={(event) => player.seek(Number(event.target.value))}
      disabled={!total}
      aria-label={tr("Seek")} title={tr("Seek")}
      aria-valuetext={`${duration(player.time)} of ${duration(total)}`}
      className="range-line h-4 min-w-0 flex-1 disabled:cursor-not-allowed"
      style={seekStyle}
    />
  );

  const seekBar = (
    <input
      type="range"
      min={0}
      max={Math.max(total, 0.1)}
      step={0.1}
      value={Math.min(player.time, total)}
      onChange={(event) => player.seek(Number(event.target.value))}
      disabled={!total}
      aria-label={tr("Seek")} title={tr("Seek")}
      aria-valuetext={`${duration(player.time)} of ${duration(total)}`}
      className="range-theme h-1 min-w-0 flex-1 rounded-full disabled:cursor-not-allowed"
      style={{
        background: `linear-gradient(to right, var(--accent) ${Math.round(ratio * 100)}%, color-mix(in srgb, var(--ink) 14%, transparent) ${Math.round(ratio * 100)}%)`,
      }}
    />
  );

  const floatButton = (
    <button
      type="button"
      className={cn(QUIET, "size-9")}
      onClick={() => {
        if (mode === "bar") {
          setPos({
            x: Math.max(12, window.innerWidth - 324),
            y: Math.max(12, window.innerHeight - 208),
          });
        }
        setMode((current) => (current === "bar" ? "card" : "bar"));
      }}
      aria-label={mode === "bar" ? "Float the player" : "Put the player back"} title={mode === "bar" ? "Float the player" : "Put the player back"}
    >
      {mode === "bar" ? (
        <Maximize2 className="size-4" />
      ) : (
        <Minimize2 className="size-4" />
      )}
    </button>
  );

  const muted = player.volume === 0;
  const toggleMute = () => {
    if (player.volume > 0) {
      lastVolume.current = player.volume;
      player.setVolume(0);
    } else {
      player.setVolume(lastVolume.current || 0.9);
    }
  };

  if (mode === "card") {
    const width = 300;
    const left = pos?.x ?? Math.max(12, window.innerWidth - width - 24);
    const top = pos?.y ?? Math.max(12, window.innerHeight - 208);
    return (
      <div
        ref={frame}
        className={cn(
          "fixed z-50 hidden w-[300px] max-w-[calc(100vw-24px)] cursor-grab touch-none select-none rounded-[10px] px-2 py-1.5 active:cursor-grabbing md:block",
          CARD,
        )}
        style={{ left, top }}
        onPointerDown={(event) => {
          if ((event.target as HTMLElement).closest("button, input")) return;
          const box = frame.current?.getBoundingClientRect();
          if (!box) return;
          grab.current = {
            dx: event.clientX - box.left,
            dy: event.clientY - box.top,
          };
          event.currentTarget.setPointerCapture(event.pointerId);
        }}
        onPointerMove={(event) => {
          if (!grab.current) return;
          const box = frame.current?.getBoundingClientRect();
          const w = box?.width ?? width;
          const h = box?.height ?? 168;
          setPos({
            x: Math.min(
              Math.max(8, event.clientX - grab.current.dx),
              window.innerWidth - w - 8,
            ),
            y: Math.min(
              Math.max(8, event.clientY - grab.current.dy),
              window.innerHeight - h - 8,
            ),
          });
        }}
        onPointerUp={() => {
          grab.current = null;
        }}
        onPointerCancel={() => {
          grab.current = null;
        }}
        aria-label={tr("Floating player")}
      >
        <div className="flex items-center gap-3">
          {cover("size-10", "rounded-[8px]")}
          <button
            type="button"
            onClick={() => navigate("/app/audio")}
            className="min-w-0 flex-1 cursor-pointer text-left"
          >
            <span className="block truncate text-[13px] font-semibold">
              {track.title}
            </span>
            <span className="block truncate text-[11px] text-dim">
              {artist}
            </span>
          </button>
          <div className="flex shrink-0 items-center gap-0.5 -mt-4">
            <button
              type="button"
              className={cn(QUIET, "size-7")}
              onClick={() => setMode("bar")}
              aria-label={tr("Put the player back")} title={tr("Put the player back")}
            >
              <Minimize2 className="size-3.5" />
            </button>
            <button
              type="button"
              className={cn(QUIET, "size-7")}
              onClick={player.close}
              aria-label={tr("Close player")} title={tr("Close player")}
            >
              <X className="size-4" />
            </button>
          </div>
        </div>

        <div className="mt-1.5 flex items-center gap-2">
          <span className="w-9 shrink-0 text-[10.5px] tabular-nums text-dim">
            {duration(player.time)}
          </span>
          {seekBar}
          <span className="w-9 shrink-0 text-right text-[10.5px] tabular-nums text-dim">
            {duration(total)}
          </span>
        </div>

        <div className="mt-0.5 flex items-center justify-between">
          <button
            type="button"
            onClick={player.toggleShuffle}
            aria-label={tr("Shuffle")} title={tr("Shuffle")}
            aria-pressed={player.shuffle}
            className={cn(
              QUIET,
              "size-8",
              player.shuffle &&
                "bg-[var(--accent-soft)] text-accent hover:text-accent",
            )}
          >
            <Shuffle className="size-[15px]" />
          </button>
          <div className="flex items-center gap-1">
            <button
              type="button"
              className={cn(QUIET, "size-8")}
              onClick={player.previous}
              aria-label={tr("Previous track")} title={tr("Previous track")}
            >
              <SkipBack className="size-[15px] fill-current" />
            </button>
            {playButton("size-10", "size-4")}
            <button
              type="button"
              className={cn(QUIET, "size-8")}
              onClick={player.next}
              aria-label={tr("Next track")} title={tr("Next track")}
            >
              <SkipForward className="size-[15px] fill-current" />
            </button>
          </div>
          <button
            type="button"
            onClick={player.toggleRepeat}
            aria-label={tr("Repeat")} title={tr("Repeat")}
            aria-pressed={player.repeat}
            className={cn(
              QUIET,
              "size-8",
              player.repeat &&
                "bg-[var(--accent-soft)] text-accent hover:text-accent",
            )}
          >
            <Repeat className="size-[15px]" />
          </button>
        </div>
      </div>
    );
  }

  if (offset === "mobile") {
    return (
      <div
        className={cn(
          "fixed inset-x-2 z-40 overflow-hidden rounded-[18px] p-2.5 md:hidden",
          CARD,
        )}
        style={{ bottom: "calc(78px + env(safe-area-inset-bottom, 0px))" }}
      >
        <div className="flex items-center gap-2.5">
          {cover("size-11", "rounded-[12px]")}
          <button
            type="button"
            onClick={() => navigate("/app/audio")}
            className="min-w-0 flex-1 cursor-pointer text-left"
          >
            <span className="block truncate text-[12.5px] font-semibold">
              {track.title}
            </span>
            <span className="block truncate text-[10.5px] text-dim">
              {artist}
            </span>
          </button>
          {playButton("size-9", "size-[15px]")}
          <button
            type="button"
            className={cn(QUIET, "size-8")}
            onClick={player.close}
            aria-label={tr("Close player")} title={tr("Close player")}
          >
            <X className="size-3.5" />
          </button>
        </div>

        <div className="mt-2.5 flex items-center gap-2">
          <span className="w-9 shrink-0 text-[10.5px] tabular-nums text-dim">
            {duration(player.time)}
          </span>
          {seekLine}
          <span className="w-9 shrink-0 text-right text-[10.5px] tabular-nums text-dim">
            {duration(total)}
          </span>
        </div>
      </div>
    );
  }

  const wave = waveShape(seedOf(track.id), 65);
  const playedBars = Math.round(ratio * wave.length);

  return (
    <div
      className={cn(
        "fixed bottom-0 right-0 z-50 hidden border-t border-line bg-[color-mix(in_srgb,var(--card)_94%,transparent)] backdrop-blur-xl md:block",
        rail ? "left-[76px]" : "left-[88px] lg:left-[240px]",
      )}
    >
      <div className="grid h-[70px] grid-cols-[minmax(0,280px)_minmax(0,1fr)_auto] items-center gap-5 px-5 lg:gap-8 lg:px-6">
        <div className="flex min-w-0 items-center gap-3">
          {cover("size-12", "rounded-[10px]")}
          <button
            type="button"
            onClick={() => navigate("/app/audio")}
            className="min-w-0 flex-1 cursor-pointer text-left"
          >
            <span className="block truncate text-[14.5px] font-semibold">
              {track.title}
            </span>
            <span className="mt-0.5 block truncate text-[11.5px] text-dim">
              {artist}
            </span>
          </button>
          <LikeButton
            id={String(track.id)}
            liked={track.liked}
            drop={track.source === "drop"}
            size="md"
          />
        </div>

        <div className="flex min-w-0 items-center gap-3">
          <span className="w-9 shrink-0 text-right text-[10.5px] tabular-nums text-dim">
            {duration(player.time)}
          </span>
          <div
            aria-hidden
            className="flex h-9 min-w-0 flex-1 items-center justify-between gap-[2px]"
          >
            {wave.map((height, index) => (
              <span
                key={index}
                className="voice-wave-bar w-full max-w-[4px] rounded-full"
                style={{
                  height: `${height}%`,
                  background:
                    index < playedBars
                      ? "var(--accent)"
                      : "color-mix(in srgb, var(--ink) 16%, transparent)",
                  transformOrigin: "center",
                  ...(player.playing
                    ? {
                        animation: `voice-dance ${760 + (index % 5) * 90}ms ease-in-out ${-((index % 10) * 70)}ms infinite`,
                      }
                    : null),
                }}
              />
            ))}
          </div>
          <span className="w-9 shrink-0 text-[10.5px] tabular-nums text-dim">
            {duration(total)}
          </span>
        </div>

        <div className="flex items-center gap-0.5 lg:gap-1">
          <button
            type="button"
            onClick={player.toggleShuffle}
            aria-label={tr("Shuffle")} title={tr("Shuffle")}
            aria-pressed={player.shuffle}
            className={cn(
              QUIET,
              "size-9",
              player.shuffle &&
                "bg-[var(--accent-soft)] text-accent hover:text-accent",
            )}
          >
            <Shuffle className="size-4" />
          </button>
          <button
            type="button"
            onClick={player.previous}
            aria-label={tr("Previous track")} title={tr("Previous track")}
            className={cn(QUIET, "size-9")}
          >
            <SkipBack className="size-4 fill-current" />
          </button>
          {playButton("size-11", "size-[17px]")}
          <button
            type="button"
            onClick={player.next}
            aria-label={tr("Next track")} title={tr("Next track")}
            className={cn(QUIET, "size-9")}
          >
            <SkipForward className="size-4 fill-current" />
          </button>
          <button
            type="button"
            onClick={player.toggleRepeat}
            aria-label={tr("Repeat")} title={tr("Repeat")}
            aria-pressed={player.repeat}
            className={cn(
              QUIET,
              "size-9",
              player.repeat &&
                "bg-[var(--accent-soft)] text-accent hover:text-accent",
            )}
          >
            <Repeat className="size-4" />
          </button>

          <span className="mx-1 hidden h-6 w-px bg-line lg:block" aria-hidden />

          <div className="group/volume hidden items-center lg:flex">
            <button
              type="button"
              onClick={toggleMute}
              aria-label={muted ? "Unmute" : "Mute"} title={muted ? "Unmute" : "Mute"}
              aria-pressed={muted}
              className={cn(QUIET, "size-9", muted && "text-ink hover:text-ink")}
            >
              {muted ? <VolumeX className="size-4" /> : <Volume2 className="size-4" />}
            </button>
            <input
              type="range"
              min={0}
              max={1}
              step={0.01}
              value={player.volume}
              onChange={(event) => {
                const next = Number(event.target.value);
                if (next > 0) lastVolume.current = next;
                player.setVolume(next);
              }}
              aria-label={tr("Volume")} title={tr("Volume")}
              className="range-theme ml-1.5 h-1 w-0 min-w-0 rounded-full opacity-0 transition-[width,opacity] duration-200 ease-out group-hover/volume:w-20 group-hover/volume:opacity-100 group-focus-within/volume:w-20 group-focus-within/volume:opacity-100"
              style={volumeStyle}
            />
          </div>

          {floatButton}
          <button
            type="button"
            className={cn(QUIET, "size-8")}
            onClick={player.close}
            aria-label={tr("Close player")} title={tr("Close player")}
          >
            <X className="size-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
