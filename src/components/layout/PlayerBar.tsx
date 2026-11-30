import { useRef, useState, type CSSProperties } from "react";
import { useNavigate } from "react-router-dom";
import {
  ListMusic,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  Volume2,
  X,
} from "lucide-react";
import { AuthedImage } from "@/components/media/Media";
import { cn } from "@/utils/cn";
import { duration } from "@/utils/format";
import { usePlayer } from "@/hooks/usePlayer";

const QUIET =
  "inline-flex shrink-0 items-center justify-center rounded-full text-dim transition-colors duration-150 hover:bg-[color-mix(in_srgb,var(--ink)_5%,transparent)] hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40";

const CARD =
  "border border-line bg-card shadow-[0_18px_44px_-26px_color-mix(in_srgb,var(--ink)_50%,transparent)]";

function NowBars({ playing }: { playing: boolean }) {
  return (
    <span className="flex h-3 items-end gap-[2px]" aria-hidden>
      {[55, 100, 70].map((height, index) => (
        <span
          key={index}
          className="w-[2px] rounded-full bg-accent"
          style={{
            height: `${height}%`,
            transformOrigin: "bottom",
            animation: playing ? `voice-dance 700ms ease-in-out ${index * 120}ms infinite` : undefined,
          }}
        />
      ))}
    </span>
  );
}

export function PlayerBar({ offset, compact = false }: { offset: "desktop" | "mobile"; compact?: boolean }) {
  const player = usePlayer();
  const navigate = useNavigate();
  const [mode, setMode] = useState<"bar" | "card">("bar");
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null);
  const grab = useRef<{ dx: number; dy: number } | null>(null);
  const frame = useRef<HTMLDivElement>(null);

  if (!player.current || player.barHidden) return null;

  const track = player.current;
  const total = player.duration || track.seconds || 0;
  const ratio = total ? Math.min(1, Math.max(0, player.time / total)) : 0;
  const seekStyle = { "--seek": `${Math.round(ratio * 100)}%` } as CSSProperties;
  const volumeStyle = {
    background: `linear-gradient(to right, var(--accent) ${Math.round(player.volume * 100)}%, color-mix(in srgb, var(--ink) 14%, transparent) ${Math.round(player.volume * 100)}%)`,
  };
  const src = track.cover_url || track.cover?.thumbnail_url || track.cover?.content_url;
  const under = player.failed
    ? "Could not play this track"
    : player.playing
      ? `${track.artist} · ${duration(player.time)}`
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
        "flex shrink-0 items-center justify-center rounded-full bg-accent text-on-accent transition-transform duration-150 hover:scale-[1.05] active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40",
        size,
      )}
      onClick={player.toggle}
      aria-label={player.playing ? "Pause" : "Play"}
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
      aria-label="Seek"
      aria-valuetext={`${duration(player.time)} of ${duration(total)}`}
      className="range-line h-3 w-full disabled:cursor-not-allowed"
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
      aria-label="Seek"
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
      aria-label={mode === "bar" ? "Float the player" : "Put the player back"}
    >
      {mode === "bar" ? <Maximize2 className="size-4" /> : <Minimize2 className="size-4" />}
    </button>
  );

  if (mode === "card") {
    const width = 300;
    const left = pos?.x ?? Math.max(12, window.innerWidth - width - 24);
    const top = pos?.y ?? Math.max(12, window.innerHeight - 208);
    return (
      <div
        ref={frame}
        className={cn("fixed z-50 hidden w-[300px] max-w-[calc(100vw-24px)] touch-none select-none rounded-[18px] p-3 md:block", CARD)}
        style={{ left, top }}
        onPointerDown={(event) => {
          if ((event.target as HTMLElement).closest("button, input")) return;
          const box = frame.current?.getBoundingClientRect();
          if (!box) return;
          grab.current = { dx: event.clientX - box.left, dy: event.clientY - box.top };
          event.currentTarget.setPointerCapture(event.pointerId);
        }}
        onPointerMove={(event) => {
          if (!grab.current) return;
          const box = frame.current?.getBoundingClientRect();
          const w = box?.width ?? width;
          const h = box?.height ?? 168;
          setPos({
            x: Math.min(Math.max(8, event.clientX - grab.current.dx), window.innerWidth - w - 8),
            y: Math.min(Math.max(8, event.clientY - grab.current.dy), window.innerHeight - h - 8),
          });
        }}
        onPointerUp={() => {
          grab.current = null;
        }}
        onPointerCancel={() => {
          grab.current = null;
        }}
        aria-label="Floating player"
      >
        <span className="mx-auto mb-2.5 block h-1 w-8 rounded-full bg-line" aria-hidden />

        <div className="flex items-start gap-3">
          {cover("size-12", "rounded-[14px]")}
          <button
            type="button"
            onClick={() => navigate("/app/audio")}
            className="min-w-0 flex-1 cursor-pointer text-left"
          >
            <span className="block truncate text-[13px] font-semibold">{track.title}</span>
            <span className="block truncate text-[11px] text-dim">{under}</span>
          </button>
          <button type="button" className={cn(QUIET, "size-7")} onClick={player.close} aria-label="Close player">
            <X className="size-4" />
          </button>
        </div>

        <div className="mt-3 flex items-center gap-2">
          <span className="w-8 shrink-0 text-[10.5px] tabular-nums text-dim">{duration(player.time)}</span>
          {seekBar}
          <span className="w-8 shrink-0 text-right text-[10.5px] tabular-nums text-dim">{duration(total)}</span>
        </div>

        <div className="mt-3 flex items-center justify-between">
          <NowBars playing={player.playing} />
          <div className="flex items-center gap-2">
            <button type="button" className={cn(QUIET, "size-8")} onClick={player.previous} aria-label="Previous track">
              <SkipBack className="size-[15px] fill-current" />
            </button>
            {playButton("size-10", "size-4")}
            <button type="button" className={cn(QUIET, "size-8")} onClick={player.next} aria-label="Next track">
              <SkipForward className="size-[15px] fill-current" />
            </button>
          </div>
          <button type="button" className={cn(QUIET, "size-8")} onClick={() => setMode("bar")} aria-label="Put the player back">
            <Minimize2 className="size-4" />
          </button>
        </div>
      </div>
    );
  }

  if (offset === "mobile") {
    return (
      <div
        className={cn("fixed inset-x-2 z-40 overflow-hidden rounded-[18px] md:hidden", CARD)}
        style={{ bottom: "calc(78px + env(safe-area-inset-bottom, 0px))" }}
      >
        <div className="px-3 pt-2.5">{seekLine}</div>
        <div className="flex items-center gap-2.5 px-2 pb-2 pr-1.5">
          {cover("size-10", "rounded-[11px]")}
          <button
            type="button"
            onClick={() => navigate("/app/audio")}
            className="min-w-0 flex-1 cursor-pointer text-left"
          >
            <span className="block truncate text-[12.5px] font-semibold">{track.title}</span>
            <span className="block truncate text-[10.5px] text-dim">{under}</span>
          </button>
          <NowBars playing={player.playing} />
          {playButton("size-9", "size-[15px]")}
          <button type="button" className={cn(QUIET, "size-8")} onClick={player.close} aria-label="Close player">
            <X className="size-4" />
          </button>
        </div>
      </div>
    );
  }

  return (
    <div
      className={cn(
        "fixed z-40 hidden overflow-hidden rounded-[18px] md:block",
        compact ? "bottom-4 left-[88px] right-4" : "bottom-4 left-[88px] right-4 lg:left-[240px]",
        CARD,
      )}
    >
      <div className="px-3 pt-3">{seekLine}</div>
      <div className="flex items-center gap-2.5 px-2 pb-2 pr-1.5">
        {cover("size-10", "rounded-[11px]")}
        <button
          type="button"
          onClick={() => navigate("/app/audio")}
          className="min-w-0 flex-1 cursor-pointer text-left"
        >
          <span className="block truncate text-[12.5px] font-semibold">{track.title}</span>
          <span className="block truncate text-[10.5px] text-dim">{under}</span>
        </button>

        <NowBars playing={player.playing} />

        <button type="button" className={cn(QUIET, "hidden size-9 sm:inline-flex")} onClick={player.previous} aria-label="Previous track">
          <SkipBack className="size-4 fill-current" />
        </button>
        {playButton("size-9", "size-[15px]")}
        <button type="button" className={cn(QUIET, "hidden size-9 sm:inline-flex")} onClick={player.next} aria-label="Next track">
          <SkipForward className="size-4 fill-current" />
        </button>

        <span className="mx-0.5 hidden h-5 w-px bg-line sm:block" aria-hidden />

        <div className="hidden items-center gap-1.5 xl:flex">
          <Volume2 className="size-3.5 text-dim" aria-hidden />
          <input
            type="range"
            min={0}
            max={1}
            step={0.01}
            value={player.volume}
            onChange={(event) => player.setVolume(Number(event.target.value))}
            aria-label="Volume"
            className="range-theme h-1 w-20 rounded-full"
            style={volumeStyle}
          />
        </div>

        {floatButton}
        <button type="button" className={cn(QUIET, "size-8")} onClick={player.close} aria-label="Close player">
          <X className="size-4" />
        </button>
      </div>
    </div>
  );
}