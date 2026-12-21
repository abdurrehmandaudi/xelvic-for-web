import { useEffect, useEffectEvent, useRef, useState, type CSSProperties } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  Bookmark,
  ChartColumn,
  ChevronUp,
  EllipsisVertical,
  Heart,
  Music2,
  Pause,
  Play,
  RotateCcw,
  SkipForward,
  Video,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { FaRegCommentDots } from "react-icons/fa6";
import { FiShare2 } from "react-icons/fi";
import { Avatar } from "@/components/ui/Avatar";
import { AuthedImage, AuthedVideo } from "@/components/media/Media";
import { VerifiedTick } from "@/components/icons/Tick";
import { dropsService } from "@/services/drops.service";
import { cn } from "@/utils/cn";
import { count } from "@/utils/format";
import { usePreferences } from "@/hooks/usePreferences";
import { useWideScreen } from "@/hooks/useWideScreen";
import { useSaved } from "@/hooks/useSaved";
import { useQueryClient } from "@tanstack/react-query";
import { patchCachedDrop, patchDropLikes } from "@/store/likes";
import { savedKindOf } from "@/store/saved";
import type { VibeEnd } from "@/hooks/useVibeEnd";

import type { Drop } from "@/types/api";
import { CommentsModal } from "./CommentsModal";
import { KeepButton } from "./KeepButton";
import { RepostControl } from "./RepostControl";
import { ShareSheet } from "./ShareSheet";
import { dropBase, reportDropLook } from "./model";
import { clipRatio } from "@/features/videos/model";
import { reportVibeLook } from "./reco";
import { tr } from "@/i18n/live";


export const FLOAT = "[text-shadow:0_0_6px_rgba(0,0,0,0.4)]";

/** The rates the panel offers, slowest first — `kRates`. */
const RATES = [0.5, 1, 1.5, 2];

/** What a finger held on the fast pad asks the clip for — `_fastRate`. */
const FAST = 2;

/** Everything a caller has to say about one clip for it to be drawn. */
export interface VibeSlideProps {
  vibe: Drop;
  active: boolean;
  /** Whether this slide is close enough to the thumb to hold a player. */
  near: boolean;
  muted: boolean;
  onToggleMute: () => void;
  playerOpen: boolean;
  onPlayer: (open: boolean) => void;
  ends: VibeEnd;
  onEnds: (end: VibeEnd) => void;
  /** Turn to the clip after this one, and answer whether there was one. */
  onNext: () => boolean;
  showHint: boolean;
  /** Draw the play-through line at the foot of the slide instead of its top. */
  progressBottom?: boolean;
  /**
   * The bar over the clip: what the walk does about the Vibe in front.
   *
   * A caller that can close the walk, open the clip's own menu, or open the
   * composer passes them, and the bar is drawn at the clip's own top corners —
   * the play and sound discs at its top-left, the ⋯ on its top-right. A caller
   * with none of them, the convo's Vibes panel, draws no bar at all.
   */
  onClose?: () => void;
  onMenu?: () => void;
  onRecord?: () => void;
  panel?: boolean;
}

export function VibeSlide({
  vibe: incoming,
  active,
  near,
  muted,
  onToggleMute,
  playerOpen,
  onPlayer,
  ends,
  onEnds,
  onNext,
  showHint,
  progressBottom = false,
  onClose,
  onMenu,
  onRecord,
  panel = false,
}: VibeSlideProps) {
  const { t } = usePreferences();
  const navigate = useNavigate();
  // A window with room beside the clip is a page and not a phone: the clip is
  // drawn as a card with its own corners and the words and the rail stand
  // outside it, on the room the card leaves. A phone has none of that room and
  // everything sits on the picture, which is the app's own layout.
  const wide = useWideScreen("(min-width: 1024px)") && !panel;
  const { has, toggle: toggleSaved } = useSaved();
  const queryClient = useQueryClient();
  const [vibe, setVibe] = useState(incoming);
  const [liked, setLiked] = useState(Boolean(incoming.liked));
  const [likes, setLikes] = useState(incoming.likes ?? 0);
  const [comments, setComments] = useState(incoming.comments ?? 0);
  const [shares, setShares] = useState(incoming.shares ?? 0);
  const [paused, setPaused] = useState(false);
  const [atMs, setAtMs] = useState(0);
  const [total, setTotal] = useState(0);
  const [boom, setBoom] = useState(false);
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [draft, setDraft] = useState<string | null>(null);
  const [shareOpen, setShareOpen] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [rate, setRate] = useState(1);
  const [fast, setFast] = useState(false);
  const [held, setHeld] = useState(false);
  const [scrub, setScrub] = useState<number | null>(null);
  const [footHeight, setFootHeight] = useState(0);
  // The clip's own shape, until the file itself says what it is.
  const [ratio, setRatio] = useState(() => clipRatio(vibe));

  /**
   * Where the picture is drawn: the largest box of the clip's own shape that
   * fits the slide, how far down the slide its top edge sits, and how much the
   * room around it is blurred.
   *
   * The screen is not the clip. A landscape clip on a portrait slide is a strip
   * with bands above and below it, and the phone meets it in one of two places
   * — see [meetsAtTop] — which is why this is measured rather than written in
   * CSS: an element with an aspect ratio and both a definite width and a
   * definite height keeps the ratio and throws one of the two away, so the fit
   * has to be worked out from the numbers the slide actually has. `room` is
   * whether the picture leaves any of the slide uncovered, which is the
   * question the blurred room behind it is drawn for.
   */
  const [frame, setFrame] = useState({
    width: 0,
    height: 0,
    top: 0,
    left: 0,
    foot: 0,
    stageWidth: 0,
    stageHeight: 0,
    blur: 20,
    room: false,
  });

  const video = useRef<HTMLVideoElement | null>(null);
  const stage = useRef<HTMLElement | null>(null);
  const foot = useRef<HTMLDivElement | null>(null);
  const tap = useRef<number | null>(null);
  const seen = useRef(false);

  const look = useRef({
    visible: 0,
    running: 0,
    pausedFor: 0,
    pausedRunning: 0,
    deepest: 0,
    rewinds: 0,
    ended: false,
    reported: true,
    autoplay: true,
  });
  const duration = useRef(0);
  const row = useRef(incoming);

  function startVisible() {
    if (document.hidden || look.current.running) return;
    look.current.running = performance.now();
  }

  function stopVisible() {
    const state = look.current;
    if (!state.running) return;
    state.visible += performance.now() - state.running;
    state.running = 0;
  }


  const reportLook = useEffectEvent((swiped: boolean) => {
    const state = look.current;
    if (state.reported) return;
    state.reported = true;
    stopVisible();
    if (state.pausedRunning) {
      state.pausedFor += performance.now() - state.pausedRunning;
      state.pausedRunning = 0;
    }
    const played = Math.round(state.deepest);
    const length = duration.current;
    reportVibeLook(row.current, {
      ms: played,
      pct: length > 0 ? played / length : 0,
      completed: state.ended,
      visibleMs: Math.round(state.visible),
      durationMs: length > 0 ? length : null,
      toSwipeMs: swiped && !state.ended ? Math.round(state.visible) : null,
      rewinds: state.rewinds,
      pausedMs: Math.round(state.pausedFor),
      autoplay: state.autoplay,
    });
  });

  // Keep the copy in step with what a sheet handed back.
  useEffect(() => {
    row.current = incoming;
    setVibe(incoming);
    setLiked(Boolean(incoming.liked));
    setLikes(incoming.likes ?? 0);
    setComments(incoming.comments ?? 0);
  }, [incoming]);


  useEffect(() => {
    const element = video.current;
    if (!active) {
      reportLook(true);
      if (element) {
        element.pause();
        element.currentTime = 0;
      }
      setPaused(false);
      setAtMs(0);
      setTotal(0);
      setFast(false);
      setHeld(false);
      setScrub(null);
      return;
    }
    look.current = {
      visible: 0,
      running: 0,
      pausedFor: 0,
      pausedRunning: 0,
      deepest: 0,
      rewinds: 0,
      ended: false,
      reported: false,
      autoplay: true,
    };
    startVisible();
    setPaused(false);
    if (element) void element.play().catch(() => setPaused(true));
    if (!seen.current && !vibe.mine) {
      seen.current = true;
      void reportDropLook(vibe);
    }
  }, [active, vibe]);

  useEffect(() => {
    const state = look.current;
    if (paused) {
      if (!state.pausedRunning) state.pausedRunning = performance.now();
      return;
    }
    if (state.pausedRunning) {
      state.pausedFor += performance.now() - state.pausedRunning;
      state.pausedRunning = 0;
    }
  }, [paused]);

  useEffect(() => {
    if (!active) return;
    const hidden = () => {
      stopVisible();
      video.current?.pause();
    };
    const shown = () => {
      startVisible();
      if (!video.current?.paused) return;
      if (paused) return;
      void video.current?.play().catch(() => setPaused(true));
    };
    const onVisibility = () => (document.hidden ? hidden() : shown());
    document.addEventListener("visibilitychange", onVisibility);
    if (document.hidden) hidden();
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, [active, paused]);

  useEffect(() => {
    return () => reportLook(false);
  }, []);

  useEffect(() => {
    const element = video.current;
    if (!element) return;
    if (held || paused) {
      element.pause();
      return;
    }
    if (active) void element.play().catch(() => setPaused(true));
  }, [held, active, paused, near]);

  useEffect(() => {
    const element = video.current;
    if (element) element.playbackRate = fast ? FAST : rate;
  }, [fast, rate, active, near]);

  useEffect(() => {
    const node = foot.current;
    if (!node) return;
    const read = () => setFootHeight(node.offsetHeight);
    read();
    if (typeof ResizeObserver === "undefined") return;
    const watcher = new ResizeObserver(read);
    watcher.observe(node);
    return () => watcher.disconnect();
  }, []);

  useEffect(() => {
    const node = stage.current;
    if (!node) return;
    const fit = () => {
      const width = node.clientWidth;
      const height = node.clientHeight;
      if (!width || !height) return;
      // A page keeps a margin around the clip; a phone does not, because on a
      // phone the clip is the screen.
      const pad = wide ? PAGE_PAD : 0;
      const space = { width: width - pad * 2, height: height - pad * 2 };
      const shape = Math.min(4, Math.max(0.25, ratio));
      const drawn = {
        width: Math.round(Math.min(space.width, space.height * shape)),
        height: Math.round(Math.min(space.height, space.width / shape)),
      };
      const top = meetsAtTop(drawn.height, space.height, footHeight)
        ? pad
        : pad + Math.round((space.height - drawn.height) / 2);
      const next = {
        ...drawn,
        top,
        left: pad + Math.round((space.width - drawn.width) / 2),
        stageWidth: width,
        stageHeight: height,
        // The room under the clip, which is where the words and the rail are
        // hung from when they stand outside it.
        foot: height - (top + drawn.height),
        // The same rule the editor's own blur uses: the short side of the slide
        // decides, so one clip is blurred as much on a wide window as on a
        // phone rather than being sharper on the larger screen.
        blur: Math.max(6, Math.round(Math.min(width, height) * 0.05)),
        room: !panel && (drawn.width < width - 0.5 || drawn.height < height - 0.5),
      };
      setFrame((was) =>
        was.width === next.width &&
        was.height === next.height &&
        was.top === next.top &&
        was.left === next.left &&
        was.foot === next.foot &&
        was.stageWidth === next.stageWidth &&
        was.stageHeight === next.stageHeight &&
        was.blur === next.blur &&
        was.room === next.room
          ? was
          : next,
      );
    };
    fit();
    if (typeof ResizeObserver === "undefined") return;
    const watcher = new ResizeObserver(fit);
    watcher.observe(node);
    return () => watcher.disconnect();
  }, [ratio, footHeight, wide, panel]);

  const saved = has(savedKindOf(vibe), vibe.id);

  async function feel(on: boolean) {
    setLiked(on);
    setLikes((value) => Math.max(0, value + (on ? 1 : -1)));
    try {
      const answer = await dropsService.like(dropBase(vibe), vibe.id, on);
      setLiked(answer.liked);
      setLikes(answer.likes);
      patchDropLikes(queryClient, vibe.id, answer.likes, answer.liked);
    } catch {
      setLiked(!on);
      setLikes((value) => Math.max(0, value + (on ? -1 : 1)));
    }
  }

  function onTap() {
    if (tap.current) window.clearTimeout(tap.current);
    tap.current = window.setTimeout(() => {
      tap.current = null;
      if (playerOpen) {
        onPlayer(false);
        return;
      }
      const element = video.current;
      if (!element) return;
      if (element.paused) {
        void element.play().catch(() => undefined);
        setPaused(false);
      } else {
        element.pause();
        setPaused(true);
      }
    }, 220);
  }

  function onDouble() {
    if (tap.current) {
      window.clearTimeout(tap.current);
      tap.current = null;
    }
    if (!liked) void feel(true);
    setBoom(true);
    window.setTimeout(() => setBoom(false), 620);
  }

  function say(line: string | null) {
    setDraft(line);
    setCommentsOpen(true);
  }

  function togglePlay() {
    const playing = !(paused || held);
    if (held) setHeld(false);
    setPaused(playing);
  }

  function letGo(at: number) {
    const element = video.current;
    setHeld(false);
    setScrub(null);
    if (!element) return;
    const to = Math.max(0, Math.min(total, at)) / 1000;
    if (to < element.currentTime - 0.25) look.current.rewinds += 1;
    try {
      element.currentTime = to;
    } catch {
      setScrub(null);
    }
    if (active && !paused) void element.play().catch(() => undefined);
  }

  const handle = vibe.author.username;
  const through = total > 0 ? Math.min(1, atMs / total) : 0;
  const shown = Math.min(total, scrub ?? atMs);

  // The room the clip leaves on either side, and whether each of the two
  // columns can stand in it. A page with room beside the clip puts the words
  // and the rail on that room rather than over somebody's picture; a page
  // without it, and every phone, puts them on the clip, which is where the app
  // draws them.
  const railOut =
    wide && frame.stageWidth - (frame.left + frame.width) >= RAIL_WIDE + 12;
  const wordsOut = wide && frame.left >= WORDS_WIDE + PAGE_PAD;
  // The panel stands at the foot of the clip, as wide as the clip and never
  // wider than its rows need, on the page's own margin. It carries the rail up
  // only when it would otherwise sit under it: a clip wide enough to hold the
  // panel leaves the rail its own column and the rail stays where it is.
  const panelWidth = Math.round(
    Math.max(PLAYER_MIN, Math.min(PLAYER_W, frame.width || PLAYER_MIN)),
  );
  const panelLeft = frame.left + Math.round((frame.width - panelWidth) / 2);
  const lift =
    playerOpen && (!wide || panelLeft + panelWidth > frame.left + frame.width)
      ? PLAYER_LIFT
      : 0;
  const responds = Math.max(
    240,
    Math.min(560, frame.stageHeight - frame.top - frame.foot - footHeight - 40),
  );
  const railFoot = panel ? 40 : 8;

  return (
    <section
      ref={stage}
      className="relative h-full w-full snap-start snap-always overflow-hidden bg-black"
      aria-label={`${vibe.author.name || handle}'s Vibe`}
    >
      <div className="absolute inset-0 overflow-hidden">
        {/* The room the picture leaves, filled with the picture itself: the clip
            enlarged to cover and blurred, with a light dark over it. A shape that
            is not the slide's was a black screen around the clip, and a black
            screen around a clip reads as the clip having stopped rather than as
            the frame it was shot in. Enlarged before it is blurred, so the blur
            samples inside the picture at the edges instead of running out of
            pixels and leaving a lighter seam at the edge of the slide. */}
        {frame.room ? (
          <div
            className="pointer-events-none absolute inset-0 overflow-hidden"
            aria-hidden
          >
            <div
              className="absolute inset-0"
              style={{ filter: `blur(${frame.blur}px)` }}
            >
              <AuthedImage
                src={vibe.asset?.thumbnail_url ?? null}
                alt=""
                className="h-full w-full scale-[1.12]"
                quiet
              />
            </div>
            <div className="absolute inset-0 bg-black/35" />
          </div>
        ) : null}

        {/* The clip, at its own shape and met where it is tall enough to be met:
            a card with its own corners and its own chrome on its corners, which
            is what a window wide enough to keep a margin around it sees, and the
            screen itself on a phone. */}
        <div
          className={cn(
            "absolute overflow-hidden",
            wide && frame.width > 0 && "rounded-2xl",
          )}
          style={{
            top: frame.top,
            left: frame.left,
            width: frame.width || undefined,
            height: frame.height || undefined,
          }}
        >
          {near ? (
            <AuthedVideo
              src={vibe.asset?.content_url}
              autoPlay={false}
              loop={ends === "replay"}
              muted={muted}
              playsInline
              videoRef={video}
              priority={active}
              onReady={() => {
                const element = video.current;
                if (!element || !active || paused || held) return;
                void element.play().catch(() => setPaused(true));
              }}
              onTimeUpdate={() => {
                const element = video.current;
                if (!element) return;
                // What the file itself is, over what the drop claimed: a poster
                // and an asset's own numbers are a guess at the shape and this
                // is the shape. Only a real difference is worth a render.
                if (element.videoWidth && element.videoHeight) {
                  const shape = element.videoWidth / element.videoHeight;
                  setRatio((was) =>
                    Math.abs(was - shape) / was > 0.005 ? shape : was,
                  );
                }
                const want = fast ? FAST : rate;
                if (element.playbackRate !== want) element.playbackRate = want;
                if (element.duration && Number.isFinite(element.duration)) {
                  const running = element.duration * 1000;
                  setTotal(running);
                  setAtMs(Math.min(running, element.currentTime * 1000));
                  duration.current = Math.round(running);
                  look.current.deepest = Math.max(
                    look.current.deepest,
                    element.currentTime * 1000,
                  );
                }
              }}
              onEnded={() => {
                look.current.ended = true;
                if (ends === "replay") return;
                if (onNext()) return;
                const element = video.current;
                if (!element) return;
                element.currentTime = 0;
                void element.play().catch(() => undefined);
              }}
              className="h-full w-full object-contain"
            />
          ) : (
            <AuthedImage
              src={vibe.asset?.thumbnail_url ?? null}
              alt=""
              className="h-full w-full object-contain"
              quiet
            />
          )}
          {!panel ? (
            <div
              className={cn(
                "pointer-events-none absolute inset-x-0 h-[3px] bg-white/20",
                progressBottom ? "bottom-0 z-20" : "top-0",
              )}
            >
              <div
                className="h-full bg-white transition-[width] duration-150 ease-linear"
                style={{ width: `${through * 100}%` }}
              />
            </div>
          ) : null}

          {panel ? (
            <button
              type="button"
              onClick={onToggleMute}
              aria-label={muted ? t("Unmute") : t("Mute")}
              title={muted ? t("Unmute") : t("Mute")}
              aria-pressed={!muted}
              className="absolute end-2.5 z-20 flex size-[38px] items-center justify-center rounded-full bg-black/35 text-white backdrop-blur-sm transition hover:bg-black/50 active:scale-95"
              style={{ top: Math.max(10, 58 - frame.top) }}
            >
              {muted ? (
                <VolumeX className="size-[19px]" strokeWidth={2} aria-hidden />
              ) : (
                <Volume2 className="size-[19px]" strokeWidth={2} aria-hidden />
              )}
            </button>
          ) : null}

          {/* What a hand reaches for without leaving the picture: the way back
              out of the walk and the clip's sound — the two that are about the
              clip being watched rather than about who made it. Drawn as one row
              of discs on the clip's own top-left corner, so they read as the
              clip's controls and not the page's. The clip is stopped and started
              from the panel behind the rail's ⋯ and by a tap on the picture. */}
          {!panel ? (
            <div className="absolute start-2.5 top-2.5 z-20 flex items-center gap-2">
              {onClose ? (
                <Disc label={t("Close")} onClick={onClose}>
                  <X className="size-[22px]" strokeWidth={2.2} aria-hidden />
                </Disc>
              ) : null}
              <Disc
                label={muted ? t("Unmute") : t("Mute")}
                onClick={onToggleMute}
                on={!muted}
              >
                {muted ? (
                  <VolumeX className="size-[22px]" strokeWidth={2} aria-hidden />
                ) : (
                  <Volume2 className="size-[22px]" strokeWidth={2} aria-hidden />
                )}
              </Disc>
            </div>
          ) : null}

          {/* The one menu that is about the clip in front rather than something
              done to it, together with the doors out of the walk — one plate on
              the clip's own top-right corner, so the two rows of icons never
              share a point. */}
          {/* Two discs, the same size and the same wash as the three on the
              clip's other corner, so the top of the picture is one row of one
              kind of control rather than a cluster of glyphs in a capsule. */}
          {onMenu || onRecord ? (
            <div className="absolute end-2.5 top-2.5 z-20 flex items-center gap-1.5">
              {onMenu ? (
                <Disc label={t("More")} onClick={onMenu}>
                  <EllipsisVertical className="size-[22px]" strokeWidth={2} aria-hidden />
                </Disc>
              ) : null}
              <Disc
                label={t("Your studio")}
                onClick={() => navigate("/drops/vibes/studio")}
              >
                <ChartColumn className="size-[21px]" strokeWidth={2} aria-hidden />
              </Disc>
              {onRecord ? (
                <Disc label={t("New Vibe")} onClick={onRecord}>
                  <Video className="size-[21px]" strokeWidth={2} aria-hidden />
                </Disc>
              ) : null}
            </div>
          ) : null}

          {paused && !playerOpen ? (
            <span className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <span className="flex size-[58px] items-center justify-center rounded-full bg-black/35 text-white backdrop-blur-sm">
                <Play className="size-7 fill-current" strokeWidth={0} aria-hidden />
              </span>
            </span>
          ) : null}

          {/* The heart a double tap leaves behind: one white glyph that grows past
              its size, settles and fades, and leaves nothing behind. */}
          {boom ? (
            <span className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <Heart
                className={cn(
                  "size-28 fill-white text-white opacity-0 motion-safe:animate-[vibeBoom_620ms_ease-out]",
                  FLOAT,
                )}
              />
            </span>
          ) : null}
        </div>

        {/* The whole slide answers a tap, the room around the clip as much as the
            clip: a tap is "a thumb rested here", and a thumb does not know where
            the clip's edge is. */}
        <div
          role="presentation"
          onClick={onTap}
          onDoubleClick={onDouble}
          className="absolute inset-0"
        />

        {/* The rail: the column of buttons pressed about a clip somebody likes.
            Beside the clip when the window has room there, and down the edge of
            the clip itself when it has not — where a thumb watching a reel
            already rests, and clear of the words. It lifts over the player panel
            while one is open, because the panel is a slab over the foot and the
            rail is not a thing it is covering. */}
        <div
          className={cn(
            "absolute z-20 flex flex-col items-center gap-3 transition-[bottom]",
            !railOut && (panel ? "end-1" : "end-2"),
          )}
          style={{
            left: railOut ? frame.left + frame.width + 12 : undefined,
            bottom: railOut
              ? frame.foot + lift
              : `calc(${railFoot + lift}px + env(safe-area-inset-bottom, 0px))`,
          }}
        >
          <div
            role="presentation"
            aria-label={tr("Hold to play at double speed")}
            onPointerDown={(event) => {
              event.currentTarget.setPointerCapture?.(event.pointerId);
              setFast(true);
            }}
            onPointerUp={() => setFast(false)}
            onPointerCancel={() => setFast(false)}
            onPointerLeave={() => setFast(false)}
            className={cn(
              "flex h-[96px] cursor-pointer touch-none select-none items-center justify-center",
              panel ? "w-[46px]" : "w-[76px]",
            )}
          >
            {fast ? (
              <span
                className={cn("text-[13px] font-extrabold text-white", FLOAT)}
              >
                {tr("2×")}
              </span>
            ) : null}
          </div>
          <Rail
            label={t("Felt")}
            count={vibe.likes_off ? null : count(likes)}
            on={liked}
            bare={panel}
            onClick={() => void feel(!liked)}
            glyph={
              <Heart
                className={cn(
                  "size-[28px]",
                  liked ? "fill-accent text-accent" : "text-white",
                )}
                strokeWidth={2}
                aria-hidden
              />
            }
          />
          <Rail
            label={t("Comments")}
            count={count(comments)}
            bare={panel}
            onClick={() => say(null)}
            glyph={
              <FaRegCommentDots
                className="size-[25px] text-white"
                strokeWidth={2}
                aria-hidden
              />
            }
          />
          <RepostControl drop={vibe} variant="rail" />
          {panel ? (
            <Rail
              label={t("Share")}
              count={count(shares)}
              bare
              onClick={() => setShareOpen(true)}
              glyph={
                <FiShare2
                  className="size-[25px] text-white"
                  strokeWidth={2}
                  aria-hidden
                />
              }
            />
          ) : null}
          <Rail
            label={saved ? t("Saved") : t("Save")}
            word={panel ? undefined : saved ? t("Saved") : t("Save")}
            on={saved}
            bare={panel}
            onClick={() => void toggleSaved(savedKindOf(vibe), vibe.id)}
            glyph={
              <Bookmark
                className={cn(
                  "size-[25px]",
                  saved ? "fill-white text-white" : "text-white",
                )}
                strokeWidth={2}
                aria-hidden
              />
            }
          />
          {!panel ? (
            <Rail
              label={t("Share")}
              word={t("Share")}
              onClick={() => setShareOpen(true)}
              glyph={
                <FiShare2
                  className="size-[25px] text-white"
                  strokeWidth={2}
                  aria-hidden
                />
              }
            />
          ) : null}
          <Rail
            label={t("Playback")}
            on={playerOpen}
            bare={panel}
            onClick={() => onPlayer(!playerOpen)}
            glyph={
              <EllipsisVertical
                className="size-[25px] text-white"
                strokeWidth={2.2}
                aria-hidden
              />
            }
          />
        </div>

        {/* Who made it, what it says, and what it was made to. Beside the clip
            when the window has room there — the reference layout, where the
            words sit at the foot of the page and the clip stands clear of them —
            and over the clip's own foot when it has not. */}
        <div
          className={cn(
            "absolute z-10 flex flex-col",
            !wordsOut &&
              "inset-x-0 bottom-0 pb-[calc(env(safe-area-inset-bottom,0px)_+_12px)]",
          )}
          style={
            wordsOut
              ? { left: PAGE_PAD, bottom: frame.foot, width: WORDS_WIDE }
              : undefined
          }
        >
          <div
            ref={foot}
            className={cn(
              wordsOut ? "pe-2" : panel ? "ps-2.5 pe-[68px]" : "ps-3.5 pe-[76px]",
              FLOAT,
            )}
          >
            <div className="flex items-center gap-2">
              <Link
                to={`/profile/${encodeURIComponent(vibe.author.username)}`}
                aria-label={`Open @${handle}'s profile`} title={`Open @${handle}'s profile`}
                className={cn("flex min-w-0 items-center gap-2", panel && "flex-1")}
              >
                <Avatar user={vibe.author} size={36} />
                <span className="truncate text-[14px] font-extrabold">
                  @{handle}
                </span>
                {vibe.author.verified ? <VerifiedTick size={14} /> : null}
              </Link>
              {!vibe.mine ? (
                vibe.author_kept != null ? (
                  <KeepButton
                    author={vibe.author}
                    known={vibe.author_kept === false}
                    kept={vibe.author_kept === true}
                  />
                ) : active ? (
                  <KeepButton author={vibe.author} />
                ) : null
              ) : null}
            </div>

            {vibe.collab?.people?.length ? (
              <p className="mt-1.5 truncate text-[12px] font-semibold text-white/90">
                {tr("with")}{" "}
                {vibe.collab.people
                  .map((person) => person.name || person.username)
                  .join(", ")}
              </p>
            ) : null}

            {vibe.body?.trim() ? (
              <div className="mt-2">
                <p
                  className={cn(
                    "whitespace-pre-wrap break-words text-[15px] font-semibold leading-[1.35] text-white",
                    !expanded && "line-clamp-2",
                  )}
                  onClick={() => setExpanded((value) => !value)}
                >
                  {vibe.body}
                </p>
                {vibe.body.length > 46 ? (
                  <button
                    type="button"
                    onClick={() => setExpanded((value) => !value)}
                    className="mt-1 text-[12.5px] font-bold text-white"
                  >
                    {expanded ? "Show less" : "Read more"}
                  </button>
                ) : null}
              </div>
            ) : null}

            {vibe.mentions?.length ? (
              <p className="mt-2 flex flex-wrap gap-x-2.5 text-[12.5px] font-bold text-white">
                {vibe.mentions.map((person) => (
                  <span key={person.id}>@{person.username}</span>
                ))}
              </p>
            ) : null}

            {/* What the clip was made to — the name a poster gave the sound, or
                "Original sound · @name" on one that named nothing, which is what
                the app's pill says. A clip with no name still has a track in it,
                and that track is the thing somebody else makes a video to. */}
            <p className="mt-2.5 flex items-center gap-1.5">
              <Music2 className="size-3.5 shrink-0 text-white" aria-hidden />
              <span className="min-w-0 truncate text-[12.5px] font-medium text-white/90">
                {vibe.music?.trim()
                  ? vibe.music
                  : `${t("Original sound")} · @${handle}`}
              </span>
            </p>
          </div>

          <CommentsModal
            drop={vibe}
            open={commentsOpen}
            draft={draft}
            inline={wordsOut ? { height: responds } : null}
            onClose={() => setCommentsOpen(false)}
            onCommented={() => {
              setComments((value) => {
                patchCachedDrop(queryClient, vibe.id, { comments: value + 1 });
                return value + 1;
              });
            }}
          />
        </div>

        {showHint ? (
          <div
            className="pointer-events-none absolute inset-x-0 z-20 flex flex-col items-center"
            // Under the clip, or over the words when the words are the last
            // thing at the foot — the invite is about the walk and belongs where
            // the thumb that answers it is.
            style={{ bottom: (wordsOut ? frame.foot : footHeight + 12) + 12 }}
          >
            <ChevronUp
              className="size-[22px] text-white"
              strokeWidth={2.2}
              aria-hidden
            />
            <span className="mt-0.5 text-[12px] font-semibold text-white/85">
              {t("Swipe for the next")}
            </span>
          </div>
        ) : null}

        {panel ? (
          <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 h-[3px] bg-white/20">
            <div
              className="h-full bg-white transition-[width] duration-150 ease-linear"
              style={{ width: `${through * 100}%` }}
            />
          </div>
        ) : null}

        {/* The player panel, at the foot of the clip: a page keeps it on the
            page's own margin, as wide as the clip and no wider than its rows
            need, so the clip's controls stand under the clip rather than beside
            it; a phone takes the whole foot as a slab, which is the sheet the
            rest of the app opens on a phone. Its rows are read as a settings
            sheet — a label, a length of empty, one control at the end — under
            the clip's own transport, which is the one row that is not a
            setting. */}
        {playerOpen ? (
          <div
            className={cn(
              "absolute z-30 text-white motion-safe:animate-fade-up",
              wide
                ? "rounded-[12px] border border-white/15 p-3 backdrop-blur-md"
                : "inset-x-0 bottom-0 rounded-t-sheet border-t border-white/15 bg-solid px-3 pb-[calc(env(safe-area-inset-bottom,0px)_+_12px)] pt-3",
            )}
            style={
              wide
                ? {
                    left: panelLeft,
                    bottom: PAGE_PAD,
                    width: panelWidth,
                    backgroundColor: "rgb(19 19 26 / 0.92)",
                  }
                : undefined
            }
          >
            <div className="-mx-3 -mt-3 mb-2.5 flex items-center gap-2 border-b border-white/15 px-3 py-2">
              <span className="text-[13px] font-semibold">{t("Playback")}</span>
              <button
                type="button"
                onClick={() => onPlayer(false)}
                aria-label={tr("Close")}
                title={tr("Close")}
                className="ms-auto flex size-8 shrink-0 items-center justify-center rounded-full text-white/60 transition hover:bg-white/10 hover:text-white"
              >
                <X className="size-[16px]" aria-hidden />
              </button>
            </div>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={togglePlay}
                aria-label={paused || held ? "Play" : "Pause"}
                title={paused || held ? "Play" : "Pause"}
                className="flex size-9 shrink-0 items-center justify-center rounded-full bg-white text-[var(--solid)] transition hover:bg-white/90 active:scale-95"
              >
                {paused || held ? (
                  <Play className="size-[17px]" fill="currentColor" aria-hidden />
                ) : (
                  <Pause className="size-[17px]" fill="currentColor" aria-hidden />
                )}
              </button>
              <div className="min-w-0 flex-1">
                <input
                  type="range"
                  min={0}
                  max={Math.max(1, total)}
                  step={1}
                  value={shown}
                  aria-label={tr("Seek")} title={tr("Seek")}
                  onPointerDown={() => {
                    setHeld(true);
                    setScrub(atMs);
                  }}
                  onChange={(event) => setScrub(Number(event.target.value))}
                  onPointerUp={(event) => letGo(Number(event.currentTarget.value))}
                  onPointerCancel={(event) =>
                    letGo(Number(event.currentTarget.value))
                  }
                  onKeyUp={(event) => letGo(Number(event.currentTarget.value))}
                  style={
                    {
                      "--seek": `${total ? Math.min(100, (shown / total) * 100) : 0}%`,
                    } as CSSProperties
                  }
                  className="range-line h-4 w-full cursor-pointer"
                />
                <div className="num mt-1 flex items-center justify-between text-[11.5px] font-medium tabular-nums">
                  <span className="text-white/75">{clock(shown)}</span>
                  <span className="text-white/45">{clock(total)}</span>
                </div>
              </div>
            </div>

            <div className="mt-3 flex items-center gap-3">
              <span className="shrink-0 text-[12.5px] font-medium text-white/55">
                {t("Speed")}
              </span>
              {/* Speed as four segments rather than a slider: there are four
                  rates anybody asks a clip for, and a continuous control
                  between them would be a dial for 0.97×. */}
              <div className="ms-auto flex overflow-hidden rounded-[10px] border border-white/15">
                {RATES.map((value) => {
                  const on = rate === value;
                  return (
                    <button
                      key={value}
                      type="button"
                      onClick={() => setRate(value)}
                      aria-pressed={on}
                      aria-label={`${rateLabel(value)} speed`}
                      title={`${rateLabel(value)} speed`}
                      className={cn(
                        "num h-8 min-w-[47px] px-1.5 text-[12.5px] tabular-nums transition",
                        on
                          ? "bg-white font-semibold text-[var(--solid)]"
                          : "text-white/70 hover:bg-white/10",
                      )}
                    >
                      {rateLabel(value)}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="mt-2 flex items-center gap-3">
              <span className="shrink-0 text-[12.5px] font-medium text-white/55">
                {t("When it ends")}
              </span>
              <div className="ms-auto flex overflow-hidden rounded-[10px] border border-white/15">
                <EndChoice
                  label={t("Next")}
                  icon={<SkipForward className="size-[15px]" aria-hidden />}
                  on={ends === "next"}
                  onChoose={() => onEnds("next")}
                />
                <EndChoice
                  label={t("Replay")}
                  icon={<RotateCcw className="size-[15px]" aria-hidden />}
                  on={ends === "replay"}
                  onChoose={() => onEnds("replay")}
                />
              </div>
            </div>
          </div>
        ) : null}

      </div>

      <ShareSheet
        drop={vibe}
        open={shareOpen}
        onClose={() => setShareOpen(false)}
        onShared={(sent) => {
          setShares((value) => {
            patchCachedDrop(queryClient, vibe.id, { shares: value + sent });
            return value + sent;
          });
        }}
      />
    </section>
  );
}

/** One half of "When it ends": a glyph, the word for it, and whether it is the answer. */
function EndChoice({
  label,
  icon,
  on,
  onChoose,
}: {
  label: string;
  icon: React.ReactNode;
  on: boolean;
  onChoose: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onChoose}
      aria-pressed={on}
      className={cn(
        "flex h-8 items-center justify-center gap-1.5 px-2.5 text-[12.5px] font-medium transition",
        on ? "bg-white text-[var(--solid)]" : "text-white/70 hover:bg-white/10",
      )}
    >
      {icon}
      <span>{label}</span>
    </button>
  );
}

/** The margin a page keeps around the clip; a phone keeps none. */
const PAGE_PAD = 24;

/** The room a rail column takes, so a clip knows whether it has it to spare. */
const RAIL_WIDE = 76;

/** How wide the words are when they stand beside the clip rather than on it. */
const WORDS_WIDE = 340;

/** How far the rail lifts to clear the player panel while one is open. */
const PLAYER_LIFT = 216;

/** The widest the player panel ever stands at the foot of the clip. */
const PLAYER_W = 560;

/** And the narrowest, however narrow the clip above it is. */
const PLAYER_MIN = 320;

/** Whether a picture is tall enough to be met at the edge of the slide.
 *
 * A clip is met in one of two places, and the question is whether it reaches
 * the words at the foot of the slide. Tall enough and it is drawn from the top
 * edge down, so the caption sits on the band it leaves rather than over the
 * picture; shorter than that and it is centred, because a short clip pinned to
 * the top is a clip hanging off the ceiling with a field of room under it.
 */
function meetsAtTop(drawn: number, height: number, foot: number): boolean {
  return drawn > height - foot;
}

/** A position, as a clock reads it. Minutes and seconds, and an hour is not a clip. */
function clock(ms: number): string {
  const seconds = Math.floor(Math.max(0, ms) / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

/** A rate as the chips write it: `0.5×`, `1×`, `1.5×`, `2×`. */
function rateLabel(rate: number): string {
  return `${rate}×`;
}

/**
 * One button on the rail: a glyph in a wash of its own, and what the clip has to
 * say about it underneath — a number where there is one to count, and the word
 * where there is nothing to count but the thing itself.
 *
 * What stands under the glyph is inside the button rather than beside it, so
 * pressing the count presses the thing the count is about. The glyph carries its
 * own shadow rather than the button carrying one, because a drop shadow on the
 * button draws a shadow under the wash a hover leaves behind.
 */
function Rail({
  label,
  count,
  word,
  glyph,
  on,
  bare,
  onClick,
}: {
  label: string;
  count?: string | null;
  word?: string;
  glyph: React.ReactNode;
  on?: boolean;
  bare?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      aria-pressed={on}
      className={cn(
        "group flex flex-col items-center gap-1 text-white",
        bare ? "w-[46px]" : "w-[62px]",
      )}
    >
      <span
        className={cn(
          "flex size-[46px] items-center justify-center rounded-full transition group-active:scale-95",
          bare
            ? "group-hover:bg-white/15"
            : cn("group-hover:bg-white/25", on ? "bg-white/20" : "bg-white/15"),
        )}
      >
        <span className="flex items-center justify-center drop-shadow-[0_0_6px_rgba(0,0,0,0.4)]">
          {glyph}
        </span>
      </span>
      {count || word ? (
        <span
          className={cn("num text-[13px] font-semibold leading-none text-white", FLOAT)}
        >
          {count || word}
        </span>
      ) : null}
    </button>
  );
}

/**
 * One disc of chrome on the clip's own corner: the way out of the walk, the clip
 * stopped and started, its sound, and the way into the account.
 *
 * A wash of white rather than a colour, over a blur of whatever the clip happens
 * to be showing there: the disc is over somebody's picture and has to read as
 * one on a bright frame and a dark one, and a wash is the only thing that does.
 */
function Disc({
  label,
  onClick,
  on,
  children,
}: {
  label: string;
  onClick: () => void;
  on?: boolean;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      aria-pressed={on}
      className={cn(
        "flex size-[46px] items-center justify-center rounded-full text-white backdrop-blur-md transition hover:bg-white/25 active:scale-95",
        on === false ? "bg-white/10" : "bg-white/15",
      )}
    >
      <span className="flex items-center justify-center drop-shadow-[0_0_6px_rgba(0,0,0,0.4)]">
        {children}
      </span>
    </button>
  );
}



