import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { ChevronDown, Clapperboard, Radio, Search } from "lucide-react";
import { Avatar } from "@/components/ui/Avatar";
import { Blank } from "@/components/ui/Blank";
import { Button } from "@/components/ui/Button";
import { AuthedImage } from "@/components/media/Media";
import { Modal } from "@/components/overlays/Modal";
import { ErrorState } from "@/components/ui/States";
import { VibeViewer } from "@/features/drops/VibeViewer";
import { UploadCards } from "@/features/uploads/UploadRow";
import { VideoCard } from "@/features/videos/VideoCard";
import { VideosHeader, VIDEOS_SHELL as SHELL } from "@/features/videos/VideosHeader";
import {
  CATEGORY_SEARCH_AT,
  CHIPS_SHOWN,
  VIBES_GAPS,
  VIBES_RAIL,
  clipStill,
  cursorFrom,
  isWatchable,
} from "@/features/videos/model";
import { videosService } from "@/services/videos.service";
import { liveService } from "@/services/live.service";
import { useHoverPointer } from "@/hooks/useHoverPointer";
import { useMiniVideo } from "@/hooks/useMiniVideo";
import { useUploads } from "@/hooks/useUploads";
import { useScrollMemory } from "@/hooks/useScrollMemory";
import { cn } from "@/utils/cn";
import { count } from "@/utils/format";
import { warmMedia } from "@/utils/mediaCache";
import type { Drop } from "@/types/api";
import { tr } from "@/i18n/live";

const AUTOPLAY_KEY = "videos_autoplay";
const VIEW_KEY = "xelvic.videos.view";

function readView() {
  try {
    const raw = window.sessionStorage.getItem(VIEW_KEY);
    if (!raw) return { category: "", shelf: "" };
    const held = JSON.parse(raw) as { category?: unknown; shelf?: unknown };
    return {
      category: typeof held.category === "string" ? held.category : "",
      shelf: typeof held.shelf === "string" ? held.shelf : "",
    };
  } catch {
    return { category: "", shelf: "" };
  }
}

function writeView(view: { category: string; shelf: string }) {
  try {
    window.sessionStorage.setItem(VIEW_KEY, JSON.stringify(view));
  } catch {
    return;
  }
}

const GRID =
  "grid grid-cols-1 gap-x-4 gap-y-8 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4";
const MORE_SKELETONS = 4;
const PAGE_PATIENCE = 5000;

type ChipKind = "all" | "topic" | "shelf";

interface Chip {
  kind: ChipKind;
  id: string;
  name: string;
  count?: number;
}

export function VideosPage() {
  const navigate = useNavigate();
  const mini = useMiniVideo();
  const [category, setCategory] = useState(() => readView().category);
  const [shelf, setShelf] = useState(() => readView().shelf);
  const [moreOpen, setMoreOpen] = useState(false);
  const [find, setFind] = useState("");
  const [autoplay, setAutoplay] = useState(
    () => window.localStorage.getItem(AUTOPLAY_KEY) !== "0",
  );
  const [playing, setPlaying] = useState<string | null>(null);
  const [hovered, setHovered] = useState<string | null>(null);
  const [seeking, setSeeking] = useState<string | null>(null);
  const [vibeAt, setVibeAt] = useState<number | null>(null);

  const hoverTimer = useRef<number | null>(null);
  const ratios = useRef(new Map<string, number>());
  const foot = useRef<HTMLDivElement | null>(null);
  const canHover = useHoverPointer();

  const catalogue = useQuery({
    queryKey: ["videos", "categories"],
    queryFn: () => videosService.categories(),
    staleTime: 300_000,
    retry: false,
  });

  const { jobs } = useUploads();
  const pending = jobs.filter((job) => job.kind === "video").length;

  const vibes = useQuery({
    queryKey: ["videos", "vibes"],
    queryFn: () => videosService.vibes(),
    staleTime: 120_000,
    retry: false,
  });

  const feed = useInfiniteQuery({
    queryKey: ["videos", "feed", category],
    queryFn: ({ pageParam }) =>
      videosService.feed({
        category: category || undefined,
        cursor: pageParam,
      }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => cursorFrom(last.next),
    staleTime: 60_000,
  });

  const rows = useMemo(() => {
    const seen = new Set<string>();
    return (feed.data?.pages ?? [])
      .flatMap((page) => page.results ?? [])
      .filter((drop) => {
        if (drop.kind !== "video") return false;
        if (!isWatchable(drop)) return false;
        const id = String(drop.id);
        if (seen.has(id)) return false;
        seen.add(id);
        return true;
      });
  }, [feed.data]);

  useEffect(() => {
    writeView({ category, shelf });
  }, [category, shelf]);

  useScrollMemory("videos", rows.length > 0);

  const vibeRows = useMemo(() => {
    const seen = new Set<string>();
    return (vibes.data?.results ?? []).filter((row) => {
      const id = String(row.id);
      if (seen.has(id)) return false;
      seen.add(id);
      return true;
    });
  }, [vibes.data]);

  const shelves = useMemo(() => {
    const seen = new Set<string>();
    const out: { id: string; name: string }[] = [];
    for (const row of rows) {
      for (const entry of row.shelves ?? []) {
        const id = String(entry.id);
        if (seen.has(id)) continue;
        seen.add(id);
        out.push({ id, name: entry.name });
      }
    }
    return out;
  }, [rows]);

  const shown = useMemo(
    () =>
      shelf
        ? rows.filter((row) =>
            (row.shelves ?? []).some((entry) => String(entry.id) === shelf),
          )
        : rows,
    [rows, shelf],
  );

  const chips = useMemo<Chip[]>(
    () => [
      { kind: "all", id: "", name: "All" },
      ...(catalogue.data?.categories ?? []).map((one) => ({
        kind: "topic" as const,
        id: one.id,
        name: one.name,
        count: one.count,
      })),
      ...shelves.map((entry) => ({
        kind: "shelf" as const,
        id: entry.id,
        name: entry.name,
      })),
    ],
    [catalogue.data, shelves],
  );

  const isChosen = useCallback(
    (chip: Chip) => {
      if (chip.kind === "all") return !category && !shelf;
      if (chip.kind === "topic") return category === chip.id && !shelf;
      return shelf === chip.id && !category;
    },
    [category, shelf],
  );

  const visibleChips = useMemo(() => {
    if (chips.length <= CHIPS_SHOWN) return chips;
    const row = chips.slice(0, CHIPS_SHOWN);
    const chosenAt = chips.findIndex(isChosen);
    if (chosenAt >= CHIPS_SHOWN) row[CHIPS_SHOWN - 1] = chips[chosenAt];
    return row;
  }, [chips, isChosen]);

  const restChips = useMemo(
    () =>
      chips.filter(
        (chip) =>
          !visibleChips.some(
            (row) => row.kind === chip.kind && row.id === chip.id,
          ),
      ),
    [chips, visibleChips],
  );

  const pick = useCallback(
    (live: Set<string>) => {
      if (canHover || !autoplay || mini.drop || seeking) {
        setPlaying(null);
        return;
      }
      let best: string | null = null;
      let most = 0;
      ratios.current.forEach((ratio, id) => {
        if (!live.has(id)) {
          ratios.current.delete(id);
          return;
        }
        if (ratio > most) {
          most = ratio;
          best = id;
        }
      });
      setPlaying(most >= 0.4 ? best : null);
    },
    [autoplay, canHover, mini.drop, seeking],
  );

  const live = useMemo(
    () => new Set(shown.map((row) => String(row.id))),
    [shown],
  );

  useEffect(() => {
    pick(live);
  }, [pick, live]);

  useEffect(() => {
    setHovered(null);
  }, [category, shelf]);

  useEffect(
    () => () => {
      if (hoverTimer.current !== null) window.clearTimeout(hoverTimer.current);
    },
    [],
  );

  const { hasNextPage, isFetchingNextPage, fetchNextPage } = feed;

  const spent = useMemo(() => {
    const seen = new Set<string>();
    const fresh: number[] = [];
    for (const page of feed.data?.pages ?? []) {
      let grew = 0;
      for (const drop of page.results ?? []) {
        const id = String(drop.id);
        if (seen.has(id)) continue;
        seen.add(id);
        if (drop.kind === "video" && isWatchable(drop)) grew += 1;
      }
      fresh.push(grew);
    }
    if (fresh.length < 3) return false;
    const tail = fresh.slice(-3);
    return (
      tail.filter((grew) => grew === 0).length >= 2 ||
      tail.reduce((all, grew) => all + grew, 0) < 4
    );
  }, [feed.data]);

  const [stuck, setStuck] = useState(false);

  useEffect(() => {
    setStuck(false);
  }, [feed.data, category]);

  useEffect(() => {
    if (!isFetchingNextPage) return;
    const timer = window.setTimeout(() => setStuck(true), PAGE_PATIENCE);
    return () => window.clearTimeout(timer);
  }, [isFetchingNextPage]);

  const canPage =
    Boolean(hasNextPage) && !feed.isFetchNextPageError && !spent && !stuck;

  const paging = useRef({
    can: false,
    onScreen: false,
    asking: false,
    ask: () => undefined as void,
  });

  useEffect(() => {
    paging.current.can = canPage;
    paging.current.ask = () => {
      const state = paging.current;
      if (state.asking || !state.can || !state.onScreen) return;
      state.asking = true;
      void fetchNextPage().finally(() => {
        paging.current.asking = false;
      });
    };
    if (!isFetchingNextPage) paging.current.ask();
  }, [canPage, isFetchingNextPage, fetchNextPage]);

  useEffect(() => {
    const node = foot.current;
    if (!node || typeof IntersectionObserver === "undefined") return;
    const watcher = new IntersectionObserver(
      (entries) => {
        paging.current.onScreen = entries.some(
          (entry) => entry.isIntersecting,
        );
        paging.current.ask();
      },
      { rootMargin: "1200px 0px" },
    );
    watcher.observe(node);
    return () => watcher.disconnect();
  }, []);

  useEffect(() => {
    warmMedia([
      ...shown.map((row) => clipStill(row)),
      ...vibeRows.map((row) => clipStill(row)),
    ]);
  }, [shown, vibeRows]);

  function toggleAutoplay() {
    const next = !autoplay;
    setAutoplay(next);
    if (!next) {
      setPlaying(null);
      setHovered(null);
    }
    try {
      window.localStorage.setItem(AUTOPLAY_KEY, next ? "1" : "0");
    } catch {
      return;
    }
  }

  function hoverIn(id: string) {
    if (!canHover) return;
    if (hoverTimer.current !== null) window.clearTimeout(hoverTimer.current);
    hoverTimer.current = window.setTimeout(() => {
      hoverTimer.current = null;
      setHovered(id);
    }, 300);
  }

  function hoverOut(id: string) {
    if (hoverTimer.current !== null) {
      window.clearTimeout(hoverTimer.current);
      hoverTimer.current = null;
    }
    setHovered((current) => (current === id ? null : current));
    setSeeking((current) => (current === id ? null : current));
  }

  function openClip(drop: Drop) {
    if (mini.drop && String(mini.drop.id) !== String(drop.id)) mini.stop();
    navigate(`/app/videos/w/${encodeURIComponent(String(drop.id))}`, {
      state: { drop, more: shown },
    });
  }

  function openVibe(drop: Drop) {
    const at = vibeRows.findIndex((row) => String(row.id) === String(drop.id));
    setVibeAt(at < 0 ? 0 : at);
  }


  const blocks = useMemo(() => {
    const out = new Map<number, Drop[]>();
    if (shelf || !vibeRows.length) return out;
    let at = 0;
    let block = 0;
    for (const gap of VIBES_GAPS) {
      at = Math.ceil((at + gap) / 4) * 4;
      const slice = vibeRows.slice(
        block * VIBES_RAIL,
        block * VIBES_RAIL + VIBES_RAIL,
      );
      if (slice.length < VIBES_RAIL || at > shown.length) break;
      out.set(at, slice);
      block += 1;
    }
    return out;
  }, [shelf, vibeRows, shown.length]);

  const narrowed = find.trim().toLowerCase();
  const foundChips = narrowed
    ? restChips.filter((chip) => chip.name.toLowerCase().includes(narrowed))
    : restChips;

  const playingId =
    seeking ??
    (autoplay && !mini.drop ? (canHover ? hovered : playing) : null);

  return (
    <div className="min-h-dvh text-ink">
      <VideosHeader
        clips={shown}
        onOpenClip={openClip}
        autoplay={{ on: autoplay, canHover, onToggle: toggleAutoplay }}
      >
        <div
          className={cn(
            SHELL,
            "no-scrollbar flex items-center gap-2 overflow-x-auto",
            chips.length > 1 ? "pb-3" : "hidden",
          )}
        >
          {chips.length > 1
            ? visibleChips.map((chip) => (
                <button
                  key={`${chip.kind}-${chip.id || "all"}`}
                  type="button"
                  aria-pressed={isChosen(chip)}
                  onClick={() => {
                    if (chip.kind === "all") {
                      setCategory("");
                      setShelf("");
                    } else if (chip.kind === "topic") {
                      setCategory(chip.id);
                      setShelf("");
                    } else {
                      setShelf(chip.id);
                      setCategory("");
                    }
                  }}
                  className={cn(
                    "h-8 flex-none rounded-full px-3 text-[14px] font-medium transition-colors",
                    isChosen(chip)
                      ? "bg-[color-mix(in_srgb,var(--accent)_14%,transparent)] text-accent"
                      : "bg-[color-mix(in_srgb,var(--ink)_8%,transparent)] text-ink hover:bg-[color-mix(in_srgb,var(--ink)_12%,transparent)]",
                  )}
                >
                  <span className="relative -top-[1px]">{chip.name}</span>
                </button>
              ))
            : null}
          {restChips.length ? (
            <button
              type="button"
              onClick={() => setMoreOpen(true)}
              className="inline-flex h-8 flex-none items-center gap-1.5 rounded-full bg-[color-mix(in_srgb,var(--ink)_8%,transparent)] px-3 text-[14px] font-medium text-dim transition-colors hover:bg-[color-mix(in_srgb,var(--ink)_12%,transparent)] hover:text-ink"
            >
              <span className="relative -top-[1px]">{tr("More")}</span>
              <ChevronDown className="size-4" aria-hidden />
            </button>
          ) : null}
        </div>
      </VideosHeader>

      <main
        className={cn(
          SHELL,
          "pt-4 pb-[calc(104px+env(safe-area-inset-bottom,0px))] md:pt-6 md:pb-16",
        )}
      >
        <LiveStrip />

        {feed.isLoading ? (
          <div className={GRID}>
            <UploadCards />
            {Array.from({ length: 8 }, (_, index) => (
              <VideoSkeleton key={index} />
            ))}
          </div>
        ) : feed.isError && !shown.length ? (
          <>
            {pending ? (
              <div className={cn(GRID, "mb-6")}>
                <UploadCards />
              </div>
            ) : null}
            <ErrorState error={feed.error} onRetry={() => void feed.refetch()} />
          </>
        ) : !shown.length && pending ? (
          <div className={GRID}>
            <UploadCards />
          </div>
        ) : !shown.length ? (
          <Blank
            icon={<Clapperboard className="size-11" />}
            title={
              feed.data?.pages?.[0]?.caught_up
                ? "You have watched everything"
                : "No clips yet"
            }
            line={
              feed.data?.pages?.[0]?.caught_up
                ? "New clips turn up here as people post them."
                : "When somebody posts a clip, it shows up here."
            }
            action={
              <Button
                variant="secondary"
                size="sm"
                className="mt-4"
                onClick={() => void feed.refetch()}
              >
                {tr("Look again")}
              </Button>
            }
          />
        ) : (
          <div className={GRID}>
            <UploadCards />
            {shown.map((drop, at) => (
              <div key={String(drop.id)} className="contents">
                <VideoCard
                  drop={drop}
                  playing={playingId === String(drop.id)}
                  seeking={seeking === String(drop.id)}
                  onOpen={() => openClip(drop)}
                  onHoverIn={() => hoverIn(String(drop.id))}
                  onHoverOut={() => hoverOut(String(drop.id))}
                  onSeek={() => {
                    setPlaying(String(drop.id));
                    setSeeking(String(drop.id));
                  }}
                  onSeekClose={() => setSeeking(null)}
                  onVisible={(ratio) => {
                    ratios.current.set(String(drop.id), ratio);
                    pick(live);
                  }}
                />
                {blocks.get(at + 1) ? (
                  <div className="sm:col-span-2 lg:col-span-3 xl:col-span-4">
                    <VibesBlock
                      vibes={blocks.get(at + 1) ?? []}
                      onOpen={openVibe}
                      onSeeAll={() => setVibeAt(0)}
                    />
                  </div>
                ) : null}
              </div>
            ))}
            {canPage && isFetchingNextPage
              ? Array.from({ length: MORE_SKELETONS }, (_, index) => (
                  <VideoSkeleton key={`more-${index}`} />
                ))
              : null}
          </div>
        )}

        {shown.length > 0 && !canPage && !(stuck && isFetchingNextPage) ? (
          <div className="flex justify-center py-6">
            {feed.isFetchNextPageError ? (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => void fetchNextPage()}
              >
                {tr("Try again")}
              </Button>
            ) : (
              <p className="text-[13px] text-dim">{tr("That is every clip.")}</p>
            )}
          </div>
        ) : null}

        <div ref={foot} className="h-px" />
      </main>

      <Modal
        open={moreOpen}
        onClose={() => setMoreOpen(false)}
        title={tr("Categories")}
        description="Every shelf with enough clips to be a page."
      >
        <div className="p-2 pb-3">
          {restChips.length >= CATEGORY_SEARCH_AT ? (
            <label className="mb-2 flex h-10 items-center gap-2.5 rounded-full border border-line bg-card px-4">
              <Search className="size-[18px] flex-none text-dim" aria-hidden />
              <input
                value={find}
                onChange={(event) => setFind(event.target.value)}
                placeholder={tr("Find a category")}
                className="min-w-0 flex-1 bg-transparent text-[14px] outline-none placeholder:text-dim"
              />
            </label>
          ) : null}
          {foundChips.length ? (
            foundChips.map((chip) => (
              <button
                key={`${chip.kind}-${chip.id}`}
                type="button"
                onClick={() => {
                  if (chip.kind === "topic") {
                    setCategory(chip.id);
                    setShelf("");
                  } else if (chip.kind === "shelf") {
                    setShelf(chip.id);
                    setCategory("");
                  } else {
                    setCategory("");
                    setShelf("");
                  }
                  setMoreOpen(false);
                }}
                className="flex w-full items-center justify-between gap-3 rounded-[10px] px-3 py-2.5 text-left transition-colors hover:bg-ink-6"
              >
                <span className="text-[14px] font-medium">{chip.name}</span>
                {typeof chip.count === "number" ? (
                  <span className="text-[12px] tabular-nums text-dim">
                    {chip.count} {chip.count === 1 ? "clip" : "clips"}
                  </span>
                ) : null}
              </button>
            ))
          ) : (
            <p className="px-3 py-5 text-[14px] text-dim">
              {tr("Nothing by that name.")}
            </p>
          )}
        </div>
      </Modal>

      {vibeAt !== null && vibeRows.length ? (
        <VibeViewer
          vibes={vibeRows}
          index={Math.min(vibeAt, vibeRows.length - 1)}
          onIndex={setVibeAt}
          onClose={() => setVibeAt(null)}
        />
      ) : null}
    </div>
  );
}

function VibesBlock({
  vibes,
  onOpen,
  onSeeAll,
}: {
  vibes: Drop[];
  onOpen: (drop: Drop) => void;
  onSeeAll: () => void;
}) {
  if (!vibes.length) return null;
  return (
    <section className="pb-2">
      <div className="mb-3 flex items-center gap-3">
        <h2 className="flex-1 text-[16px] font-semibold">{tr("Vibes")}</h2>
        <button
          type="button"
          onClick={onSeeAll}
          className="text-[13px] font-medium text-accent transition-colors hover:opacity-80"
        >
          {tr("See all")}
        </button>
      </div>
      <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 md:mx-0 md:grid md:grid-cols-6 md:overflow-visible md:px-0">
        {vibes.map((vibe) => (
          <button
            key={String(vibe.id)}
            type="button"
            onClick={() => onOpen(vibe)}
            aria-label={`${vibe.author.name || vibe.author.username}, Vibe`} title={`${vibe.author.name || vibe.author.username}, Vibe`}
            className="relative aspect-[9/15] w-[150px] flex-none overflow-hidden rounded-[12px] bg-solid focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 sm:w-[180px] md:w-auto md:min-w-0"
          >
            {clipStill(vibe) ? (
              <AuthedImage
                src={clipStill(vibe)}
                alt=""
                className="size-full object-cover"
                quiet
              />
            ) : null}
            <span className="absolute inset-x-3 bottom-3 truncate text-left text-[13px] font-semibold text-white [text-shadow:0_1px_4px_rgba(0,0,0,0.7)]">
              {vibe.author.name || vibe.author.username}
            </span>
          </button>
        ))}
      </div>
    </section>
  );
}

function VideoSkeleton() {
  const bar = "bg-line-58";
  return (
    <div aria-hidden className="-m-2 rounded-[14px] p-2">
      <div className={cn("aspect-video w-full rounded-[12px]", bar)} />
      <div className="mt-3 flex items-start gap-3">
        <div className={cn("size-9 flex-none rounded-full", bar)} />
        <div className="min-w-0 flex-1 space-y-2 pt-0.5">
          <div className={cn("h-3.5 w-full rounded-full", bar)} />
          <div className={cn("h-3.5 w-2/3 rounded-full", bar)} />
          <div className={cn("h-3 w-1/3 rounded-full", bar)} />
        </div>
      </div>
    </div>
  );
}

function LiveStrip() {
  const lives = useQuery({
    queryKey: ["live", "now"],
    queryFn: () => liveService.shelf(),
    staleTime: 20_000,
    refetchInterval: 30_000,
    retry: false,
  });
  const rows = lives.data?.lives ?? [];
  if (!rows.length) return null;
  return (
    <section className="pb-4">
      <div className="mb-3 flex items-center gap-3">
        <p className="flex flex-1 items-center gap-1.5 text-[13px] font-semibold text-ink">
          <Radio className="size-[15px] text-accent" aria-hidden />
          {tr("Live now")}
        </p>
        <Link to="/app/live" className="text-[13px] font-medium text-accent">
          {tr("See all")}
        </Link>
      </div>
      <div className="no-scrollbar flex gap-3 overflow-x-auto pb-1">
        {rows.map((row) => (
          <Link
            key={row.id}
            to={`/app/live/${row.id}`}
            className="flex w-[200px] flex-none items-center gap-2.5 rounded-[12px] border border-line bg-card px-3 py-2.5 transition-colors hover:border-accent/40"
          >
            {row.owner ? (
              <Avatar
                user={{
                  name: row.owner.name,
                  username: row.owner.username,
                  avatar: row.owner.avatar,
                }}
                size={32}
              />
            ) : null}
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[13px] font-medium">
                {row.title || row.owner?.name || "Live"}
              </span>
              <span className="block truncate text-[12px] tabular-nums text-dim">
                {count(row.viewers)} {tr("watching")}
              </span>
            </span>
          </Link>
        ))}
      </div>
    </section>
  );
}

export default VideosPage;
