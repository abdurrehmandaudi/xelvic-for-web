import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Clock, Heart, MoreVertical } from "lucide-react";
import { FaRegCommentDots } from "react-icons/fa6";
import { FiShare2 } from "react-icons/fi";
import { Avatar } from "@/components/ui/Avatar";
import { Modal } from "@/components/overlays/Modal";
import { Spinner } from "@/components/ui/Button";
import { AuthedImage } from "@/components/media/Media";
import { VideoPlayer } from "@/features/videos/VideoPlayer";
import { VideosHeader, VIDEOS_SHELL } from "@/features/videos/VideosHeader";
import { WatchComments } from "@/features/videos/WatchComments";
import {
  AUTO_QUALITY,
  clipAuthor,
  clipLength,
  clipQualities,
  clipRatio,
  clipStill,
  clipTitle,
  clipViews,
  tokenExpiresAt,
} from "@/features/videos/model";
import type { QualityChoice } from "@/features/videos/model";
import { DropMenu } from "@/features/drops/DropMenu";
import { EditDrop } from "@/features/drops/EditDrop";
import { StatsSheet } from "@/features/drops/StatsSheet";
import { KeepButton } from "@/features/drops/KeepButton";
import { ShareSheet } from "@/features/drops/ShareSheet";
import { dropsService } from "@/services/drops.service";
import { profileService } from "@/services/profile.service";
import { useLater } from "@/hooks/useLater";
import { useMiniVideo } from "@/hooks/useMiniVideo";
import { useToast } from "@/hooks/useToast";
import { patchDropLikes } from "@/store/likes";
import { cn } from "@/utils/cn";
import { count } from "@/utils/format";
import type { Drop } from "@/types/api";
import { tr } from "@/i18n/live";

const PILL =
  "inline-flex h-9 flex-none items-center gap-2 rounded-full bg-[color-mix(in_srgb,var(--ink)_6%,transparent)] px-3.5 text-[14px] font-medium text-ink transition-colors hover:bg-[color-mix(in_srgb,var(--ink)_10%,transparent)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40";

interface WatchState {
  drop?: Drop;
  more?: Drop[];
  at?: number;
  speed?: number;
  quality?: QualityChoice;
  fromMini?: boolean;
}

export function VideoWatchPage() {
  const { videoId = "" } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const mini = useMiniVideo();
  const later = useLater();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const carried = (location.state ?? {}) as WatchState;
  const known =
    carried.drop && String(carried.drop.id) === videoId ? carried.drop : null;

  const detail = useQuery({
    queryKey: ["drop", videoId],
    queryFn: () => dropsService.detail<{ drop: Drop }>("drops", videoId),
    enabled: Boolean(videoId),
    staleTime: 0,
  });

  const carriedDrop = detail.data?.drop;
  const drop =
    carriedDrop && String(carriedDrop.id) === videoId
      ? carriedDrop
      : (known ?? carriedDrop ?? null);

  const detailRef = useRef(detail);
  useEffect(() => {
    detailRef.current = detail;
  });
  const refreshSource = useCallback(() => {
    void detailRef.current.refetch();
  }, []);
  const more = useMemo(() => carried.more ?? [], [carried.more]);
  const authorName = drop?.author?.username ?? "";
  const authorPage = useQuery({
    queryKey: ["profile", authorName],
    queryFn: () => profileService.byUsername(authorName),
    enabled: Boolean(authorName),
    staleTime: 120_000,
    retry: false,
  });
  const crew = authorPage.data?.followers_count;
  const [speed, setSpeed] = useState(carried.speed ?? 1);
  const [quality, setQuality] = useState<QualityChoice>(
    carried.quality ?? AUTO_QUALITY,
  );
  const [fromAuthor, setFromAuthor] = useState(false);
  const [theater, setTheater] = useState(false);
  const [upsheet, setUpsheet] = useState(false);
  const [share, setShare] = useState(false);
  const [menu, setMenu] = useState(false);
  const [statsOpen, setStatsOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [pull, setPull] = useState(0);
  const [live, setLive] = useState<{ id: string; ratio: number } | null>(null);
  const [handing, setHanding] = useState(false);

  const box = useRef<HTMLDivElement | null>(null);
  const commentsAt = useRef<HTMLDivElement | null>(null);
  const video = useRef<HTMLVideoElement | null>(null);
  const moreAnchor = useRef<HTMLButtonElement | null>(null);
  const drag = useRef<{
    pointer: number;
    y: number;
    x: number;
    fromEdge: boolean;
    dragging: boolean;
  } | null>(null);
  const travel = useRef(120);

  const dropRef = useRef<Drop | null>(drop);
  const moreRef = useRef(more);
  const miniRef = useRef(mini);
  const leftToMini = useRef(false);
  const progress = useRef({ at: 0, playing: false });
  useEffect(() => {
    dropRef.current = drop;
    moreRef.current = more;
    miniRef.current = mini;
  });

  const tookOver = useRef(false);

  const takeOver = useCallback((playing: boolean) => {
    if (!playing || tookOver.current) return;
    const held = miniRef.current;
    const mine = dropRef.current;
    if (!held.drop || !mine) return;
    if (String(held.drop.id) !== String(mine.id)) return;
    tookOver.current = true;
    const node = video.current;
    const ahead = held.getPosition();
    if (node && ahead > node.currentTime + 0.2) {
      try {
        node.currentTime = ahead;
      } catch {
        return;
      }
    }
    held.stop();
  }, []);

  const handToMini = useCallback(() => {
    if (leftToMini.current) return;
    const leaving = dropRef.current;
    if (!leaving) return;
    const { at, playing } = progress.current;
    if (at <= 0.5) return;
    miniRef.current.start(leaving, {
      more: moreRef.current,
      at,
      playing,
    });
  }, []);

  useEffect(() => handToMini, [handToMini]);

  useEffect(() => {
    if (!handing) return;
    if (mini.live) {
      setHanding(false);
      navigate(-1);
      return;
    }
    const timer = window.setTimeout(() => {
      setHanding(false);
      navigate(-1);
    }, 1200);
    return () => window.clearTimeout(timer);
  }, [handing, mini.live, navigate]);

  const ratio =
    drop && live && live.id === String(drop.id)
      ? live.ratio
      : drop
        ? clipRatio(drop)
        : 16 / 9;

  useEffect(() => {
    if (!drop) return;
    if (mini.drop && String(mini.drop.id) !== String(drop.id)) mini.stop();
  }, [drop, mini]);

  const upNext = useMemo(
    () =>
      drop
        ? more.filter((row) => {
            if (String(row.id) === String(drop.id)) return false;
            if (!fromAuthor) return true;
            const mine = drop.author.id;
            const theirs = row.author.id;
            if (mine && theirs) return mine === theirs;
            return drop.author.username === row.author.username;
          })
        : [],
    [more, drop, fromAuthor],
  );

  const index = drop
    ? more.findIndex((row) => String(row.id) === String(drop.id))
    : -1;
  const previous = index > 0 ? more[index - 1] : null;
  const next = index >= 0 && index + 1 < more.length ? more[index + 1] : null;

  function open(row: Drop) {
    setUpsheet(false);
    navigate(`/app/videos/w/${encodeURIComponent(String(row.id))}`, {
      replace: true,
      state: { drop: row, more, speed, quality },
    });
  }

  function leave() {
    if (window.history.length > 1) navigate(-1);
    else navigate("/app/videos");
  }

  function minimize() {
    if (!drop) return;
    leftToMini.current = true;
    const node = video.current;
    mini.start(drop, {
      more,
      at: node?.currentTime ?? 0,
      playing: !(node?.paused ?? false),
    });
    setHanding(true);
  }

  function onPointerDown(event: React.PointerEvent) {
    if (
      (event.target as HTMLElement).closest("button, input, a, [role='slider']")
    )
      return;
    travel.current = Math.max(
      70,
      Math.min(140, (box.current?.clientHeight ?? 360) / 3),
    );
    drag.current = {
      pointer: event.pointerId,
      y: event.clientY,
      x: event.clientX,
      fromEdge: event.clientX <= 28,
      dragging: false,
    };
  }

  function onPointerMove(event: React.PointerEvent) {
    const state = drag.current;
    if (!state || state.pointer !== event.pointerId) return;
    const dy = event.clientY - state.y;
    const dx = event.clientX - state.x;
    if (!state.dragging) {
      if (state.fromEdge && dx > 64 && Math.abs(dx) > Math.abs(dy) * 1.4) {
        drag.current = null;
        leave();
        return;
      }
      if (Math.abs(dy) < 8) return;
      if (Math.abs(dy) <= Math.abs(dx)) return;
      if (dy < 0) {
        if (-dy >= 40) {
          drag.current = null;
          setUpsheet(true);
        }
        return;
      }
      state.dragging = true;
    }
    setPull(Math.max(0, Math.min(1, dy / travel.current)));
  }

  function onPointerUp(event: React.PointerEvent) {
    const state = drag.current;
    if (!state || state.pointer !== event.pointerId) return;
    drag.current = null;
    if (!state.dragging) return;
    if (pull >= 0.4) {
      setPull(0);
      minimize();
      return;
    }
    setPull(0);
  }

  if (!drop && detail.isLoading) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-page">
        <Spinner className="size-6" />
      </div>
    );
  }

  if (!drop) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-page px-6 text-center">
        <p className="text-[15px] font-medium text-dim">
          {tr("That clip is no longer on the server.")}
        </p>
        <button
          type="button"
          onClick={() => navigate("/app/videos")}
          className="rounded-full bg-[color-mix(in_srgb,var(--ink)_6%,transparent)] px-4 py-2 text-[14px] font-medium"
        >
          {tr("Back to Flicks")}
        </button>
      </div>
    );
  }

  const uri = drop.asset?.content_url ?? "";
  const expires = tokenExpiresAt(uri);
  const waiting =
    Boolean(uri) &&
    expires !== null &&
    expires * 1_000 - Date.now() < 60_000 &&
    (detail.isFetching || !detail.isFetched);

  return (
    <div className="min-h-dvh bg-page text-ink">
      <VideosHeader clips={upNext} onOpenClip={open} />

      <div
        className={cn(
          VIDEOS_SHELL,
          "lg:flex lg:h-[calc(100dvh-56px)]",
          theater &&
            "lg:grid lg:h-auto lg:grid-cols-[minmax(0,1fr)_402px] lg:items-start lg:gap-x-6",
        )}
      >
        <div
          className={cn(
            "min-w-0 flex-1 pb-6 md:pb-8 lg:overflow-y-auto lg:pb-8 lg:pt-5 no-scrollbar",
            theater && "lg:contents",
          )}
        >
          <div className={cn("lg:pr-6", theater && "lg:contents")}>
            <div
              ref={box}
              className={cn(
                "relative mx-auto overflow-hidden rounded-[12px] bg-black",
                theater &&
                  "lg:col-span-2 lg:mt-5 lg:max-h-[calc(100dvh-172px)] lg:w-full",
              )}
              style={{
                aspectRatio: String(ratio),
                width: theater
                  ? undefined
                  : `min(100%, calc((100dvh - 112px) * ${ratio}))`,
                transform:
                  pull > 0
                    ? `translateY(${pull * 90}px) scale(${1 - pull * 0.32})`
                    : undefined,
                opacity: pull > 0 ? 1 - pull * 0.5 : undefined,
                transition: drag.current?.dragging
                  ? undefined
                  : "transform 220ms ease-out, opacity 220ms ease-out",
              }}
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={onPointerUp}
              onPointerCancel={() => {
                drag.current = null;
                setPull(0);
              }}
            >
              {uri && !waiting ? (
                <VideoPlayer
                  key={String(drop.id)}
                  url={uri}
                  still={clipStill(drop)}
                  dropId={String(drop.id)}
                  startAt={carried.at ?? 0}
                  autoplay
                  previous={previous ? () => open(previous) : null}
                  next={next ? () => open(next) : null}
                  onUpNext={() => setUpsheet(true)}
                  onRatio={(wide) =>
                    setLive({ id: String(drop.id), ratio: wide })
                  }
                  onTheater={() => setTheater((value) => !value)}
                  onMini={minimize}
                  onProgress={(state) => {
                    progress.current = state;
                    takeOver(state.playing);
                  }}
                  onRefresh={refreshSource}
                  qualities={clipQualities(drop, window.innerHeight)}
                  quality={quality}
                  onQuality={setQuality}
                  speed={speed}
                  onSpeed={setSpeed}
                  videoRef={video}
                />
              ) : uri ? (
                <div className="absolute inset-0 grid place-items-center">
                  <span className="size-8 animate-spin rounded-full border-[2.5px] border-[var(--accent)] border-t-transparent" />
                </div>
              ) : (
                <div className="absolute inset-0 grid place-items-center">
                  <p className="text-[14px] font-medium text-white/70">
                    {tr("This clip is gone.")}
                  </p>
                </div>
              )}
            </div>

            <div
              className={cn("px-4 pt-4 md:px-0", theater && "lg:pt-6")}
              style={{
                opacity: 1 - pull,
                pointerEvents: pull > 0 ? "none" : undefined,
              }}
            >
              <h1 className="text-[20px] font-semibold leading-[1.35]">
                {clipTitle(drop)}
              </h1>

              <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-3">
                <Link
                  to={`/app/u/${encodeURIComponent(drop.author.username)}`}
                  className="flex min-w-0 items-center gap-3"
                >
                  <Avatar user={drop.author} size={40} />
                  <span className="min-w-0">
                    <span className="block truncate text-[15px] font-semibold">
                      {clipAuthor(drop)}
                    </span>
                    {drop.mine || typeof crew === "number" ? (
                      <span className="block truncate text-[12.5px] text-dim">
                        {[
                          drop.mine ? "You" : null,
                          typeof crew === "number" ? `${count(crew)} crew` : null,
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </span>
                    ) : null}
                  </span>
                </Link>

                {!drop.mine ? (
                  <KeepButton
                    author={drop.author}
                    known={drop.author_kept === false}
                    kept={drop.author_kept === true}
                    className="h-8 flex-none rounded-full"
                  />
                ) : null}

                <div className="no-scrollbar -mx-4 flex w-[calc(100%+2rem)] items-center gap-2 overflow-x-auto px-4 lg:mx-0 lg:ml-auto lg:w-auto lg:px-0">
                  <FeltPill drop={drop} />
                  <button
                    type="button"
                    onClick={() =>
                      commentsAt.current?.scrollIntoView({
                        behavior: "smooth",
                        block: "start",
                      })
                    }
                    className={PILL}
                    aria-label={tr("Comments")} title={tr("Comments")}
                  >
                    <FaRegCommentDots className="size-[18px]" aria-hidden />
                    <span className="relative -top-[1px] tabular-nums">
                      {count(drop.comments ?? 0)}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setShare(true)}
                    className={PILL}
                    aria-label={tr("Share")} title={tr("Share")}
                  >
                    <FiShare2 className="size-[18px]" aria-hidden />
                    <span className="relative -top-[1px]">{tr("Share")}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      void later.toggle(drop.id, !later.has(drop.id))
                    }
                    aria-pressed={later.has(drop.id)}
                    aria-label={tr("Watch later")} title={tr("Watch later")}
                    className={cn(PILL, later.has(drop.id) && "text-accent")}
                  >
                    <Clock className="size-[18px]" aria-hidden />
                    <span className="relative -top-[1px]">
                      {later.has(drop.id) ? "Saved" : "Save"}
                    </span>
                  </button>
                  <button
                    ref={moreAnchor}
                    type="button"
                    onClick={() => setMenu((value) => !value)}
                    className={cn(
                      PILL,
                      "px-2.5",
                      menu &&
                        "bg-[color-mix(in_srgb,var(--ink)_12%,transparent)] text-ink",
                    )}
                    aria-label={tr("More")}
                    title={tr("More")}
                    aria-haspopup="menu"
                    aria-expanded={menu}
                  >
                    <MoreVertical className="size-[18px]" aria-hidden />
                  </button>
                </div>
              </div>

              <DescriptionBox drop={drop} />

              <div ref={commentsAt} className="scroll-mt-14">
                <WatchComments drop={drop} />
              </div>
            </div>
          </div>
        </div>

        <aside
          className={cn(
            "scroll-thin mt-6 min-w-0 border-t border-line px-4 pt-4 pb-[calc(104px+env(safe-area-inset-bottom,0px))] md:pb-16",
            theater
              ? "lg:col-start-2 lg:mt-6 lg:border-s lg:border-t-0 lg:px-0 lg:pb-8 lg:ps-6 lg:pt-0"
              : "lg:mt-0 lg:w-[402px] lg:flex-none lg:overflow-y-auto lg:border-l lg:border-t-0 lg:px-0 lg:pb-8 lg:pl-6 lg:pt-5",
          )}
        >
          <div className="no-scrollbar flex items-center gap-2 overflow-x-auto pb-1">
            <Chip
              words="All"
              on={!fromAuthor}
              onClick={() => setFromAuthor(false)}
            />
            <Chip
              words={`From ${clipAuthor(drop)}`}
              on={fromAuthor}
              onClick={() => setFromAuthor(true)}
            />
          </div>

          {upNext.length ? (
            <div className="mt-3">
              <h2 className="mb-1 text-[15px] font-semibold text-ink">
                {tr("Up next")}
              </h2>
              <div>
                {upNext.map((row) => (
                  <SuggestionRow
                    key={String(row.id)}
                    drop={row}
                    onOpen={() => open(row)}
                  />
                ))}
              </div>
            </div>
          ) : (
            <p className="mt-4 text-[13px] text-dim">
              {tr("Nothing else in this stream yet.")}
            </p>
          )}
        </aside>
      </div>

      <Modal
        open={upsheet}
        onClose={() => setUpsheet(false)}
        size="lg"
        className="!border-white/10 !bg-[color-mix(in_srgb,var(--solid)_88%,transparent)] !text-white backdrop-blur-xl"
      >
        <div className="flex items-center gap-2 px-3 pt-3">
          <Chip
            words="All"
            on={!fromAuthor}
            dark
            onClick={() => setFromAuthor(false)}
          />
          <Chip
            words={`From ${clipAuthor(drop)}`}
            on={fromAuthor}
            dark
            onClick={() => setFromAuthor(true)}
          />
        </div>
        <div className="flex gap-3 overflow-x-auto px-3 py-3">
          {upNext.map((row) => (
            <button
              key={String(row.id)}
              type="button"
              onClick={() => open(row)}
              className="w-[200px] flex-none text-left"
            >
              <span className="relative block aspect-video overflow-hidden rounded-[8px] bg-black">
                <AuthedImage
                  src={clipStill(row)}
                  alt=""
                  className="size-full object-cover"
                  quiet
                />
                {clipLength(row.asset?.duration_ms) ? (
                  <span className="absolute bottom-1.5 right-1.5 rounded-[4px] bg-[color-mix(in_srgb,var(--solid)_80%,transparent)] px-1.5 py-0.5 text-[12px] font-semibold tabular-nums text-white">
                    {clipLength(row.asset?.duration_ms)}
                  </span>
                ) : null}
              </span>
              <span className="mt-2 block line-clamp-2 text-[14px] font-medium leading-[1.3] text-white">
                {clipTitle(row)}
              </span>
              <span className="mt-1 block truncate text-[12px] text-white/60">
                {clipAuthor(row)}
              </span>
            </button>
          ))}
        </div>
      </Modal>

      <ShareSheet drop={drop} open={share} onClose={() => setShare(false)} />
      <DropMenu
        drop={drop}
        open={menu}
        anchor={moreAnchor}
        onClose={() => setMenu(false)}
        onStats={() => setStatsOpen(true)}
        onEdit={() => setEditOpen(true)}
        onChanged={() => {
          void queryClient.invalidateQueries({ queryKey: ["drop", String(drop.id)] });
          void queryClient.invalidateQueries({ queryKey: ["videos"] });
        }}
        onRemoved={() => {
          leftToMini.current = true;
          toast({ title: tr("It is gone."), tone: "success" });
          leave();
        }}
      />

      <StatsSheet
        drop={drop}
        open={statsOpen}
        onClose={() => setStatsOpen(false)}
      />

      <EditDrop
        drop={drop}
        open={editOpen}
        onClose={() => setEditOpen(false)}
        onSaved={() => {
          void queryClient.invalidateQueries({ queryKey: ["drop", String(drop.id)] });
          void queryClient.invalidateQueries({ queryKey: ["videos"] });
        }}
      />
    </div>
  );
}

function Chip({
  words,
  on,
  dark,
  onClick,
}: {
  words: string;
  on: boolean;
  dark?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={on}
      className={cn(
        "h-8 flex-none rounded-full px-3 text-[14px] font-medium transition-colors",
        dark
          ? on
            ? "bg-white text-black"
            : "bg-white/14 text-white hover:bg-white/20"
          : on
            ? "bg-accent text-on-accent"
            : "bg-[color-mix(in_srgb,var(--ink)_8%,transparent)] text-ink hover:bg-[color-mix(in_srgb,var(--ink)_12%,transparent)]",
      )}
    >
      <span className="relative -top-[1px]">{words}</span>
    </button>
  );
}

function FeltPill({ drop }: { drop: Drop }) {
  const [liked, setLiked] = useState(Boolean(drop.liked));
  const [likes, setLikes] = useState(drop.likes ?? 0);
  const busy = useRef(false);
  const queryClient = useQueryClient();

  useEffect(() => {
    setLiked(Boolean(drop.liked));
    setLikes(drop.likes ?? 0);
  }, [drop.id, drop.liked, drop.likes]);

  async function tap() {
    if (busy.current) return;
    const wanted = !liked;
    const before = likes;
    busy.current = true;
    setLiked(wanted);
    setLikes(Math.max(0, likes + (wanted ? 1 : -1)));
    try {
      const answer = await dropsService.like("drops", drop.id, wanted);
      setLiked(answer.liked);
      setLikes(answer.likes);
      patchDropLikes(queryClient, drop.id, answer.likes, answer.liked);
    } catch {
      setLiked(!wanted);
      setLikes(before);
    } finally {
      busy.current = false;
    }
  }

  return (
    <button
      type="button"
      onClick={() => void tap()}
      aria-pressed={liked}
      aria-label={tr("Felt")} title={tr("Felt")}
      className={cn(PILL, liked && "text-accent")}
    >
      <Heart
        className={cn("size-[18px]", liked && "fill-current")}
        aria-hidden
      />
      {drop.likes_off ? null : (
        <span className="relative -top-[1px] tabular-nums">{count(likes)}</span>
      )}
    </button>
  );
}

function DescriptionBox({ drop }: { drop: Drop }) {
  const [open, setOpen] = useState(false);
  const [longer, setLonger] = useState(false);
  const body = useRef<HTMLParagraphElement | null>(null);

  useEffect(() => {
    const node = body.current;
    if (!node || open) return;
    setLonger(node.scrollHeight > node.clientHeight + 2);
  }, [drop.body, open]);

  return (
    <div className="mt-4 rounded-[12px] bg-[color-mix(in_srgb,var(--ink)_5%,transparent)] px-3 py-3">
      <p className="text-[14px] font-semibold tabular-nums">
        {clipViews(drop)}
      </p>
      {drop.body.trim() ? (
        <>
          <p
            ref={body}
            className={cn(
              "mt-1 whitespace-pre-wrap break-words text-[14px] leading-[1.5]",
              !open && "line-clamp-2",
            )}
          >
            {drop.body}
          </p>
          {longer || open ? (
            <button
              type="button"
              onClick={() => setOpen((value) => !value)}
              className="mt-1 text-[14px] font-semibold transition-colors hover:text-accent"
            >
              {open ? "Show less" : "Show more"}
            </button>
          ) : null}
        </>
      ) : null}
      {drop.place ? (
        <p className="mt-1 text-[13px] text-dim">{drop.place}</p>
      ) : null}
    </div>
  );
}

function SuggestionRow({ drop, onOpen }: { drop: Drop; onOpen: () => void }) {
  const length = clipLength(drop.asset?.duration_ms);
  return (
    <button
      type="button"
      onClick={onOpen}
      className="flex w-full gap-3 py-1.5 text-left"
    >
      <span className="relative block aspect-video w-[168px] flex-none overflow-hidden rounded-[8px] bg-solid">
        <AuthedImage
          src={clipStill(drop)}
          alt=""
          className="size-full object-cover"
          quiet
        />
        {length ? (
          <span className="absolute bottom-1.5 right-1.5 rounded-[4px] bg-[color-mix(in_srgb,var(--solid)_80%,transparent)] px-1.5 py-0.5 text-[12px] font-semibold tabular-nums text-white">
            {length}
          </span>
        ) : null}
      </span>
      <span className="min-w-0 flex-1 pt-0.5">
        <span className="block line-clamp-2 text-[14px] font-medium leading-[1.3]">
          {clipTitle(drop)}
        </span>
        <span className="mt-1 block truncate text-[12px] text-dim">
          {clipAuthor(drop)}
        </span>
        <span className="block truncate text-[12px] tabular-nums text-dim">
          {clipViews(drop)}
        </span>
      </span>
    </button>
  );
}

export default VideoWatchPage;
