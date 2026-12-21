import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import {
  keepPreviousData,
  useInfiniteQuery,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import {
  ArrowLeft,
  ChevronRight,
  Hash,
  Headphones,
  LayoutGrid,
  Lock,
  MapPin,
  Search,
  TrendingUp,
  UserRound,
  X,
} from "lucide-react";
import { VerifiedTick } from "@/components/icons/Tick";
import { Avatar } from "@/components/ui/Avatar";
import { Blank } from "@/components/ui/Blank";
import { ErrorState } from "@/components/ui/States";
import { TrackRow } from "@/features/audio/TrackRow";
import { rowTrack } from "@/features/audio/rows";
import { Square } from "@/features/profile/ProfileShelf";
import { useLiveRings } from "@/hooks/useLiveRings";
import { audioService } from "@/services/audio.service";
import { authService } from "@/services/auth.service";
import { searchService } from "@/services/search.service";
import { cn } from "@/utils/cn";
import { count } from "@/utils/format";
import type { AudioBoard, Drop, Page, Track, UserCard } from "@/types/api";
import { tr } from "@/i18n/live";

type TabKey =
  | "for-you"
  | "hashtag"
  | "profile"
  | "drops"
  | "location"
  | "audio";

const TABS: { key: TabKey; label: string }[] = [
  { key: "for-you", label: "For you" },
  { key: "hashtag", label: "Hashtag" },
  { key: "profile", label: "Profile" },
  { key: "drops", label: "Drops" },
  { key: "location", label: "Location" },
  { key: "audio", label: "Wave" },
];

const PAUSE = 320;
const FLOOR = 2;
const MIXED = 24;
const RAIL = 3;

const GRID =
  "grid grid-cols-3 gap-1.5 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 xl:grid-cols-8";

function cursorOf(next?: string | null): string | null {
  if (!next) return null;
  try {
    return new URL(next, "https://xelvic.com").searchParams.get("cursor");
  } catch {
    return null;
  }
}

function boardTracks(board?: AudioBoard): Track[] {
  if (!board) return [];
  const rows = [
    ...(board.sounds ?? []),
    ...(board.boards ?? []).flatMap((one) => one.rows ?? []),
  ];
  const seen = new Set<string>();
  const out: Track[] = [];
  for (const row of rows) {
    if (row.name) continue;
    const id = String(row.id ?? "");
    if (!id || seen.has(id)) continue;
    seen.add(id);
    out.push(rowTrack(row));
  }
  return out;
}

function SectionHead({ title, meta }: { title: string; meta?: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3 pb-2 pt-6">
      <h2 className="text-[13px] font-semibold text-ink">{title}</h2>
      {meta ? (
        <span className="text-[12px] tabular-nums text-dim">{meta}</span>
      ) : null}
    </div>
  );
}

function MosaicSkeleton({ tiles = 10 }: { tiles?: number }) {
  return (
    <div className={GRID} aria-hidden>
      {Array.from({ length: tiles }, (_, at) => (
        <div key={at} className="aspect-square rounded-[12px] bg-line-58" />
      ))}
    </div>
  );
}

function RowSkeleton({ rows = 6 }: { rows?: number }) {
  return (
    <div
      className="grid gap-x-3 pt-1 sm:grid-cols-2 lg:grid-cols-3"
      aria-hidden
    >
      {Array.from({ length: rows }, (_, at) => (
        <div key={at} className="flex items-center gap-3 px-2 py-3">
          <div className="size-11 shrink-0 rounded-full bg-line-58" />
          <div className="min-w-0 flex-1 space-y-2">
            <div className="h-3 w-1/2 rounded-full bg-line-58" />
            <div className="h-2.5 w-1/3 rounded-full bg-line-58" />
          </div>
        </div>
      ))}
    </div>
  );
}

const KINDS = [
  { key: "all", label: "All" },
  { key: "hashtag", label: "Hashtags" },
  { key: "word", label: "Words" },
] as const;

function regionName(code?: string): string {
  const key = String(code ?? "")
    .trim()
    .toUpperCase();
  if (!key) return "";
  try {
    return new Intl.DisplayNames(["en"], { type: "region" }).of(key) ?? key;
  } catch {
    return key;
  }
}

function LoadMore({
  hasNext,
  busy,
  onMore,
}: {
  hasNext: boolean;
  busy: boolean;
  onMore: () => void;
}) {
  const foot = useRef<HTMLDivElement>(null);
  const more = useRef(onMore);

  useEffect(() => {
    more.current = onMore;
  }, [onMore]);

  useEffect(() => {
    const node = foot.current;
    if (!node || !hasNext || busy) return;
    const watcher = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) more.current();
      },
      { rootMargin: "600px 0px" },
    );
    watcher.observe(node);
    return () => watcher.disconnect();
  }, [hasNext, busy]);

  return <div ref={foot} className="h-px" />;
}

function deck<T>(rows: T[], seed: number): T[] {
  const out = [...rows];
  let state = seed >>> 0;
  for (let at = out.length - 1; at > 0; at -= 1) {
    state = (state * 1664525 + 1013904223) >>> 0;
    const pick = state % (at + 1);
    const held = out[at];
    out[at] = out[pick];
    out[pick] = held;
  }
  return out;
}

function PersonRow({ person }: { person: UserCard }) {
  const live = useLiveRings();
  const named = Boolean(person.name);
  return (
    <Link
      to={`/app/u/${person.username}`}
      className="flex items-center gap-3 rounded-[12px] px-2 py-2 transition-colors hover:bg-[color-mix(in_srgb,var(--ink)_5%,transparent)]"
    >
      <Avatar user={person} size={44} ring={live.has(String(person.id))} />
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-1.5">
          <span className="truncate text-[14.5px] font-semibold">
            {person.name || `@${person.username}`}
          </span>
          {person.verified ? <VerifiedTick size={14} /> : null}
        </span>
        <span className="flex items-center gap-1.5">
          {named ? (
            <span className="truncate text-[12.5px] text-dim">
              @{person.username}
            </span>
          ) : null}
          {person.is_private ? (
            <Lock className="size-3 shrink-0 text-dim" aria-label={tr("Private")} />
          ) : null}
        </span>
      </span>
      <ChevronRight className="size-4 shrink-0 text-dim" aria-hidden />
    </Link>
  );
}

function TagChip({ text, total }: { text: string; total?: number }) {
  return (
    <Link
      to={`/app/tags/${encodeURIComponent(text)}`}
      className="inline-flex items-center gap-1.5 rounded-full bg-[color-mix(in_srgb,var(--ink)_6%,transparent)] px-3 py-1.5 text-[13px] font-medium text-ink transition-colors hover:bg-[color-mix(in_srgb,var(--ink)_10%,transparent)]"
    >
      <span className="text-dim">#</span>
      {text}
      {total ? (
        <span className="text-[11.5px] tabular-nums text-dim">
          {count(total)}
        </span>
      ) : null}
    </Link>
  );
}

function PlaceChip({
  place,
  total,
  onPick,
}: {
  place: string;
  total?: number;
  onPick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onPick}
      className="inline-flex items-center gap-1.5 rounded-full bg-[color-mix(in_srgb,var(--ink)_6%,transparent)] px-3 py-1.5 text-[13px] font-medium text-ink transition-colors hover:bg-[color-mix(in_srgb,var(--ink)_10%,transparent)]"
    >
      <MapPin className="size-3.5 text-dim" aria-hidden />
      {place}
      {total ? (
        <span className="text-[11.5px] tabular-nums text-dim">
          {count(total)}
        </span>
      ) : null}
    </button>
  );
}

function CountRow({
  icon,
  title,
  line,
  onClick,
  to,
}: {
  icon: React.ReactNode;
  title: string;
  line: string;
  onClick?: () => void;
  to?: string;
}) {
  const inside = (
    <>
      <span className="grid size-9 shrink-0 place-items-center rounded-[10px] bg-[color-mix(in_srgb,var(--ink)_6%,transparent)] text-dim">
        {icon}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[13.5px] font-semibold">
          {title}
        </span>
        <span className="block truncate text-[12px] tabular-nums text-dim">
          {line}
        </span>
      </span>
    </>
  );
  const skin =
    "flex w-full items-center gap-3 rounded-[12px] px-2 py-2.5 text-left transition-colors hover:bg-[color-mix(in_srgb,var(--ink)_5%,transparent)]";
  if (to) {
    return (
      <Link to={to} className={skin}>
        {inside}
      </Link>
    );
  }
  return (
    <button type="button" onClick={onClick} className={skin}>
      {inside}
    </button>
  );
}

function PostsGrid({ drops }: { drops: Drop[] }) {
  return (
    <div className={GRID}>
      {drops.map((drop) => (
        <Square
          key={String(drop.id)}
          drop={drop}
          className="aspect-square rounded-[12px]"
        />
      ))}
    </div>
  );
}

function PlaceDrops({ place, onBack }: { place: string; onBack: () => void }) {
  const feed = useInfiniteQuery({
    queryKey: ["search-place", place],
    queryFn: ({ pageParam }: { pageParam: string | null }) =>
      searchService.placeDrops(place, pageParam),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => cursorOf(last.next),
  });

  const drops = useMemo(
    () => (feed.data?.pages ?? []).flatMap((page) => page.results ?? []),
    [feed.data],
  );

  const foot = useRef<HTMLDivElement>(null);
  const { hasNextPage, isFetchingNextPage, fetchNextPage } = feed;
  useEffect(() => {
    const node = foot.current;
    if (!node || !hasNextPage || isFetchingNextPage) return;
    const watcher = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        void fetchNextPage();
      },
      { rootMargin: "1400px 0px" },
    );
    watcher.observe(node);
    return () => watcher.disconnect();
  }, [hasNextPage, isFetchingNextPage, fetchNextPage, drops.length]);

  return (
    <div className="min-h-dvh pb-[calc(100px+env(safe-area-inset-bottom,0px))] md:pb-16">
      <header className="sticky top-0 z-20 border-b border-line bg-[color-mix(in_srgb,var(--page)_92%,transparent)] backdrop-blur-xl">
        <div className="flex w-full items-center gap-2 px-3 py-2 md:px-6 lg:px-8">
          <button
            type="button"
            onClick={onBack}
            aria-label={tr("Back")}
            className="grid size-10 shrink-0 place-items-center rounded-full text-ink transition-colors hover:bg-[color-mix(in_srgb,var(--ink)_5%,transparent)]"
          >
            <ArrowLeft className="size-5" />
          </button>
          <h1 className="truncate text-[16px] font-semibold">{place}</h1>
        </div>
      </header>

      <main className="w-full px-3 pt-3 md:px-6 lg:px-8">
        {feed.isLoading ? (
          <MosaicSkeleton tiles={12} />
        ) : feed.isError ? (
          <ErrorState error={feed.error} onRetry={() => void feed.refetch()} />
        ) : !drops.length ? (
          <Blank
            icon={<MapPin className="size-[46px]" />}
            title={`Nothing from ${place} yet`}
            line="Posts from here show up in this grid."
          />
        ) : (
          <>
            <PostsGrid drops={drops} />
            {feed.isFetchingNextPage ? (
              <div className="flex justify-center py-4">
                <span className="size-4 animate-spin rounded-full border-2 border-accent border-t-transparent" />
              </div>
            ) : null}
          </>
        )}
        <div ref={foot} className="h-px" />
      </main>
    </div>
  );
}

function SearchField({
  word,
  busy,
  onAsk,
}: {
  word: string;
  busy: boolean;
  onAsk: (word: string) => void;
}) {
  const [draft, setDraft] = useState(word);
  const settled = useRef(word);
  const ask = useRef(onAsk);

  useEffect(() => {
    ask.current = onAsk;
  }, [onAsk]);

  useEffect(() => {
    if (word === settled.current) return;
    settled.current = word;
    setDraft(word);
  }, [word]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const next = draft.trim();
      const value = next.length >= FLOOR ? next : "";
      if (value === settled.current) return;
      settled.current = value;
      ask.current(value);
    }, PAUSE);
    return () => window.clearTimeout(timer);
  }, [draft]);

  function put(value: string) {
    setDraft(value);
    const next = value.trim();
    const settledWord = next.length >= FLOOR ? next : "";
    if (settledWord === settled.current) return;
    settled.current = settledWord;
    ask.current(settledWord);
  }

  return (
    <form
      className="flex h-11 min-w-0 flex-1 items-center gap-2 rounded-full border border-line bg-card px-3.5 focus-within:border-accent/50"
      onSubmit={(event) => {
        event.preventDefault();
        put(draft);
      }}
    >
      <Search className="size-4 shrink-0 text-dim" />
      <input
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
        placeholder={tr("Search")}
        aria-label={tr("Search")}
        className="h-full min-w-0 flex-1 bg-transparent text-[15px] outline-none placeholder:text-dim"
        autoFocus={window.matchMedia("(pointer: fine)").matches}
        autoComplete="off"
        spellCheck={false}
      />
      {busy ? (
        <span className="size-4 shrink-0 animate-spin rounded-full border-2 border-[color-mix(in_srgb,var(--ink)_20%,transparent)] border-t-[var(--dim)]" />
      ) : draft ? (
        <button
          type="button"
          onClick={() => put("")}
          className="text-dim transition-colors hover:text-ink"
          aria-label={tr("Clear search")}
          title={tr("Clear search")}
        >
          <X className="size-4" />
        </button>
      ) : null}
    </form>
  );
}

export function SearchPage() {
  const navigate = useNavigate();
  const client = useQueryClient();
  const [params] = useSearchParams();
  const urlWord = (params.get("q") || "").trim();
  const [asked, setAsked] = useState(urlWord.length >= FLOOR ? urlWord : "");
  const [tab, setTab] = useState<TabKey>("for-you");
  const [strip, setStrip] = useState<TabKey[]>(["for-you"]);
  const [place, setPlace] = useState<string | null>(null);
  const [tagKind, setTagKind] = useState<(typeof KINDS)[number]["key"]>("all");
  const [tagWindow, setTagWindow] = useState<"24h" | "7d">("24h");
  const [pickedWindow, setPickedWindow] = useState(false);
  const [warmTry, setWarmTry] = useState(0);

  useEffect(() => {
    const url = urlWord.length >= FLOOR ? urlWord : "";
    setAsked((held) => (url === held ? held : url));
  }, [urlWord]);

  function ask(next: string) {
    setAsked(next);
    const here = new URL(window.location.href);
    if (next) here.searchParams.set("q", next);
    else here.searchParams.delete("q");
    window.history.replaceState(window.history.state, "", here);
  }

  const typed = Boolean(asked);
  const current: TabKey = strip.includes(tab) ? tab : "for-you";

  const everything = useQuery({
    queryKey: ["search-everything", asked],
    queryFn: () => searchService.everything(asked),
    enabled: typed,
    staleTime: 60_000,
    placeholderData: keepPreviousData,
  });
  const tracks = useQuery({
    queryKey: ["search-tracks", asked],
    queryFn: () =>
      audioService.tracks<{ tracks: Track[]; query: string }>({ q: asked }),
    enabled: typed,
    staleTime: 60_000,
    placeholderData: keepPreviousData,
  });
  const drops = useQuery({
    queryKey: ["search-drops", asked],
    queryFn: () => searchService.drops(asked),
    enabled: typed && current === "drops",
    staleTime: 60_000,
    placeholderData: keepPreviousData,
  });
  const tagRows = useQuery({
    queryKey: ["search-tags", asked],
    queryFn: () => searchService.tags(asked),
    enabled: typed && current === "hashtag",
    staleTime: 60_000,
    placeholderData: keepPreviousData,
  });
  const people = useInfiniteQuery({
    queryKey: ["search-people", asked],
    queryFn: ({ pageParam }: { pageParam: string | null }) =>
      authService.searchUsers(asked, pageParam),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => cursorOf(last.next),
    enabled: typed && current === "profile",
    staleTime: 60_000,
    placeholderData: keepPreviousData,
  });
  const suggestedFeed = useInfiniteQuery({
    queryKey: ["search-people-feed"],
    queryFn: ({ pageParam }: { pageParam: string | null }) =>
      authService.suggestedUsers(pageParam),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => cursorOf(last.next),
    enabled: !typed && current === "profile",
    staleTime: 120_000,
  });
  const places = useQuery({
    queryKey: ["search-places", asked],
    queryFn: () => searchService.placeRows(asked),
    enabled: typed && current === "location",
    staleTime: 60_000,
    placeholderData: keepPreviousData,
  });

  useEffect(() => {
    if (!typed || !everything.isSuccess || everything.isPlaceholderData) return;
    void client.prefetchQuery({
      queryKey: ["search-drops", asked],
      queryFn: () => searchService.drops(asked),
      staleTime: 60_000,
    });
    void client.prefetchQuery({
      queryKey: ["search-tags", asked],
      queryFn: () => searchService.tags(asked),
      staleTime: 60_000,
    });
    void client.prefetchInfiniteQuery({
      queryKey: ["search-people", asked],
      queryFn: ({ pageParam }: { pageParam: string | null }) =>
        authService.searchUsers(asked, pageParam),
      initialPageParam: null as string | null,
      getNextPageParam: (last: Page<UserCard>) => cursorOf(last.next),
      staleTime: 60_000,
    });
    void client.prefetchQuery({
      queryKey: ["search-places", asked],
      queryFn: () => searchService.placeRows(asked),
      staleTime: 60_000,
    });
  }, [
    asked,
    typed,
    everything.isSuccess,
    everything.isPlaceholderData,
    client,
  ]);

  const trends = useQuery({
    queryKey: ["tags-trending"],
    queryFn: () => searchService.trendingTags(),
    enabled: !typed,
    staleTime: 120_000,
  });
  const suggested = useQuery({
    queryKey: ["search-people-suggested"],
    queryFn: () => searchService.suggestedPeople(),
    enabled: !typed,
    staleTime: 120_000,
  });
  const boardTrends = useQuery({
    queryKey: ["tags-trends", pickedWindow ? tagWindow : ""],
    queryFn: () =>
      searchService.trends(pickedWindow ? { window: tagWindow } : {}),
    enabled: !typed && current === "hashtag",
    staleTime: 120_000,
  });

  useEffect(() => {
    if (boardTrends.data?.words_pending !== true) {
      setWarmTry(0);
      return;
    }
    if (warmTry >= 3) return;
    const delay = [6000, 18000, 45000][warmTry] ?? 45000;
    const timer = window.setTimeout(() => {
      setWarmTry((at) => at + 1);
      void boardTrends.refetch();
    }, delay);
    return () => window.clearTimeout(timer);
  }, [boardTrends, warmTry]);

  const mixed = everything.data;
  const trackList = typed ? (tracks.data?.tracks ?? []) : [];
  const silent =
    typed &&
    everything.isSuccess &&
    tracks.isSuccess &&
    !(mixed?.results ?? []).length &&
    !(mixed?.people ?? []).length &&
    !(mixed?.words ?? []).length &&
    !(mixed?.places ?? []).length &&
    !trackList.length;

  const popular = useQuery({
    queryKey: ["search-popular"],
    queryFn: () => searchService.popular(),
    enabled: !typed || silent,
    staleTime: 120_000,
  });
  const board = useQuery({
    queryKey: ["audio-trending"],
    queryFn: () => audioService.trending({ limit: 20 }),
    enabled: !typed || silent,
    staleTime: 120_000,
  });

  const mixedWords = typed ? (mixed?.words ?? []) : [];
  const mixedPeople = typed ? (mixed?.people ?? []) : [];
  const mixedPlaces = typed
    ? (mixed?.places ?? []).filter((one) => String(one.place ?? "").trim())
    : [];
  const mixedCards = typed
    ? silent
      ? (popular.data ?? [])
      : (mixed?.results ?? [])
    : (popular.data ?? []);

  const tagList = typed
    ? tagRows.data?.length
      ? tagRows.data
      : mixedWords
    : (trends.data ?? []);
  const peopleRows = (people.data?.pages ?? []).flatMap(
    (page) => page.results ?? [],
  );
  const feedRows = useMemo(
    () =>
      (suggestedFeed.data?.pages ?? []).flatMap((page, at) =>
        deck(page.results ?? [], at + 7),
      ),
    [suggestedFeed.data],
  );
  const personList = typed
    ? peopleRows.length
      ? peopleRows
      : mixedPeople
    : feedRows;
  const dropList = typed
    ? drops.data?.length
      ? drops.data
      : silent
        ? []
        : mixedCards
    : (popular.data ?? []);
  const placeList = typed
    ? (places.data?.places ?? []).filter((one) =>
        String(one.place ?? "").trim(),
      ).length
      ? (places.data?.places ?? []).filter((one) =>
          String(one.place ?? "").trim(),
        )
      : mixedPlaces
    : [];
  const boardList = boardTracks(board.data);
  const audioList = typed ? trackList : boardList;

  const grid = mixedCards.slice(0, MIXED);
  const rail = (typed ? trackList : boardList).slice(0, RAIL);

  const answered = typed
    ? everything.isFetched
    : popular.isFetched && board.isFetched;

  const visible = useMemo(() => {
    const found: Record<TabKey, boolean> = {
      "for-you": true,
      hashtag: typed ? tagList.length > 0 : true,
      profile: typed ? personList.length > 0 : true,
      drops: dropList.length > 0,
      location: typed && placeList.length > 0,
      audio: audioList.length > 0,
    };
    return TABS.filter((one) => found[one.key]).map((one) => one.key);
  }, [
    typed,
    tagList.length,
    personList.length,
    dropList.length,
    placeList.length,
    audioList.length,
  ]);

  useEffect(() => {
    if (!answered) return;
    setStrip(visible);
    setTab((held) => (visible.includes(held) ? held : "for-you"));
  }, [answered, visible]);

  const busy = typed
    ? everything.isFetching ||
      tracks.isFetching ||
      drops.isFetching ||
      tagRows.isFetching ||
      people.isFetching ||
      places.isFetching
    : trends.isFetching ||
      suggested.isFetching ||
      suggestedFeed.isFetching ||
      boardTrends.isFetching ||
      popular.isFetching ||
      board.isFetching;

  function goBack() {
    if (window.history.length > 1) navigate(-1);
    else navigate("/app");
  }

  if (place) return <PlaceDrops place={place} onBack={() => setPlace(null)} />;

  function forYou() {
    const coreLoading = typed
      ? everything.isLoading || tracks.isLoading
      : popular.isLoading && !popular.data;
    if (coreLoading) return <MosaicSkeleton tiles={10} />;
    if (typed && everything.isError) {
      return (
        <ErrorState
          error={everything.error}
          onRetry={() => void everything.refetch()}
        />
      );
    }
    const peopleRail = typed ? mixedPeople : (suggested.data ?? []).slice(0, 6);
    const wordRail = typed ? mixedWords : (trends.data ?? []).slice(0, 14);
    const empty =
      !grid.length &&
      !peopleRail.length &&
      !wordRail.length &&
      !mixedPlaces.length &&
      !rail.length;
    return (
      <div className="pb-10">
        {silent && asked ? (
          <p className="mt-4 rounded-[12px] border border-line bg-card px-3.5 py-2.5 text-[12.5px] leading-5 text-dim">
            {tr("Nothing says “")}{asked}{tr("”. Here is what is going round.")}
          </p>
        ) : null}

        {peopleRail.length ? (
          <>
            <SectionHead title={tr("People")} />
            <div className="grid gap-x-3 sm:grid-cols-2 lg:grid-cols-3">
              {peopleRail.map((person) => (
                <PersonRow key={person.id} person={person} />
              ))}
            </div>
          </>
        ) : null}

        {wordRail.length ? (
          <>
            <SectionHead title={tr("Tags")} />
            <div className="flex flex-wrap gap-2">
              {wordRail.map((row) => {
                const text = String(row.text ?? "").trim();
                return text ? (
                  <TagChip key={text} text={text} total={row.count} />
                ) : null;
              })}
            </div>
          </>
        ) : null}

        {mixedPlaces.length ? (
          <>
            <SectionHead title={tr("Places")} />
            <div className="flex flex-wrap gap-2">
              {mixedPlaces.map((row) => {
                const name = String(row.place ?? "").trim();
                return name ? (
                  <PlaceChip
                    key={name}
                    place={name}
                    total={row.count}
                    onPick={() => setPlace(name)}
                  />
                ) : null;
              })}
            </div>
          </>
        ) : null}

        {rail.length ? (
          <>
            <SectionHead title={tr("Sounds")} />
            <div className="grid gap-x-3 md:grid-cols-2 xl:grid-cols-3">
              {rail.map((track) => (
                <TrackRow key={track.id} track={track} queue={rail} />
              ))}
            </div>
          </>
        ) : null}

        {grid.length ? (
          <>
            <SectionHead title={tr("Posts")} />
            <PostsGrid drops={grid} />
          </>
        ) : null}

        {empty ? (
          <Blank
            icon={<LayoutGrid className="size-[46px]" />}
            title={asked ? `Nothing here for “${asked}”` : "Nothing here yet"}
            line="Posts land here as people put them up."
          />
        ) : null}
      </div>
    );
  }

  function hashtag() {
    if (!typed) return trendBoard();
    if (tagRows.isLoading && !mixedWords.length) return <RowSkeleton />;
    if (tagRows.isError && !mixedWords.length) {
      return (
        <ErrorState
          error={tagRows.error}
          onRetry={() => void tagRows.refetch()}
        />
      );
    }
    if (!tagList.length) {
      return (
        <Blank
          icon={<Hash className="size-[46px]" />}
          title={`No word starts “${asked}”`}
          line="A tag begins where somebody writes # on a caption."
        />
      );
    }
    return (
      <div className="grid gap-x-3 pb-10 md:grid-cols-2 xl:grid-cols-3">
        {tagList.map((row) => {
          const text = String(row.text ?? "").trim();
          if (!text) return null;
          return (
            <CountRow
              key={text}
              icon={<Hash className="size-4" />}
              title={`#${text}`}
              line={
                row.count === 1 ? "1 post" : `${count(row.count ?? 0)} posts`
              }
              to={`/app/tags/${encodeURIComponent(text)}`}
            />
          );
        })}
      </div>
    );
  }

  function trendBoard() {
    if (boardTrends.isLoading) return <RowSkeleton rows={8} />;
    if (boardTrends.isError) {
      return (
        <ErrorState
          error={boardTrends.error}
          onRetry={() => void boardTrends.refetch()}
        />
      );
    }
    const board = boardTrends.data;
    const place = regionName(board?.country);
    const shownWindow = board?.window ?? (pickedWindow ? tagWindow : "24h");
    const all = board?.trends ?? [];
    const rows = all.filter((row) => tagKind === "all" || row.kind === tagKind);
    const head = (
      <div className="flex flex-wrap items-center justify-between gap-3 pb-2 pt-1">
        <h2 className="text-[14.5px] font-semibold text-ink">
          {tr("Trending")}{place ? ` · ${place}` : ""}
        </h2>
        <div className="flex items-center gap-1">
          {(
            [
              ["24h", "Today"],
              ["7d", "Week"],
            ] as const
          ).map(([key, label]) => {
            const on = shownWindow === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => {
                  setPickedWindow(true);
                  setTagWindow(key);
                }}
                className={cn(
                  "rounded-full px-2.5 py-1 text-[12px] font-medium transition-colors",
                  on
                    ? "bg-[var(--accent-soft)] text-accent"
                    : "text-dim hover:bg-[color-mix(in_srgb,var(--ink)_6%,transparent)] hover:text-ink",
                )}
              >
                {label}
              </button>
            );
          })}
        </div>
      </div>
    );
    const chips = (
      <div className="flex flex-wrap gap-2 pb-2">
        {KINDS.map((one) => {
          const on = tagKind === one.key;
          return (
            <button
              key={one.key}
              type="button"
              onClick={() => setTagKind(one.key)}
              className={cn(
                "rounded-full px-3 py-1.5 text-[12.5px] font-medium transition-colors",
                on
                  ? "bg-[var(--accent-soft)] text-accent"
                  : "bg-[color-mix(in_srgb,var(--ink)_6%,transparent)] text-dim hover:text-ink",
              )}
            >
              {one.label}
            </button>
          );
        })}
      </div>
    );

    if (!board?.enough || !all.length) {
      return (
        <div className="pb-10">
          {head}
          {chips}
          <Blank
            icon={<Hash className="size-[46px]" />}
            title={
              place
                ? `Nothing is trending in ${place} yet`
                : "Nothing is trending yet"
            }
            line={`A word needs ${board?.min_posts ?? 0} posts from ${board?.min_authors ?? 0} people to reach the board.`}
          />
        </div>
      );
    }

    return (
      <div className="pb-10">
        {head}
        {chips}
        {rows.length ? (
          <div className="grid gap-x-3 sm:grid-cols-2 lg:grid-cols-3">
            {rows.map((row, at) => {
              const text = String(row.text ?? "").trim();
              if (!text) return null;
              const tag = row.kind === "hashtag";
              const posts =
                (tag ? (row.total_posts ?? row.posts) : row.posts) ?? 0;
              return (
                <Link
                  key={`${row.kind ?? "word"}-${text}`}
                  to={
                    tag
                      ? `/app/tags/${encodeURIComponent(text)}`
                      : `/app/search?q=${encodeURIComponent(text)}`
                  }
                  className="flex items-center gap-3 rounded-[12px] px-2 py-3 transition-colors hover:bg-[color-mix(in_srgb,var(--ink)_5%,transparent)]"
                >
                  <span className="w-5 shrink-0 text-right text-[14px] font-semibold tabular-nums text-dim">
                    {row.rank ?? at + 1}
                  </span>
                  <span className="min-w-0 flex-1 truncate text-[14px] font-semibold text-ink">
                    {row.display || (tag ? `#${text}` : text)}
                  </span>
                  <span className="shrink-0 text-[12px] tabular-nums text-dim">
                    {count(posts)} {posts === 1 ? "post" : "posts"} ·{" "}
                    {tag ? "hashtag" : "word"}
                  </span>
                  {row.is_new ? (
                    <TrendingUp
                      className="size-4 shrink-0 text-accent"
                      aria-label={tr("New")}
                    />
                  ) : null}
                </Link>
              );
            })}
          </div>
        ) : (
          <p className="px-2 py-6 text-[13px] text-dim">
            {board.words_pending
              ? "Counting the words people wrote in the last day."
              : "No words are above the floor yet."}
          </p>
        )}
      </div>
    );
  }

  function profile() {
    const pager = typed ? people : suggestedFeed;
    if (typed && people.isLoading && !mixedPeople.length)
      return <RowSkeleton />;
    if (typed && people.isError && !personList.length) {
      return (
        <ErrorState
          error={people.error}
          onRetry={() => void people.refetch()}
        />
      );
    }
    if (!typed && suggestedFeed.isLoading) return <RowSkeleton />;
    if (!typed && suggestedFeed.isError && !personList.length) {
      return (
        <ErrorState
          error={suggestedFeed.error}
          onRetry={() => void suggestedFeed.refetch()}
        />
      );
    }
    if (!personList.length) {
      return (
        <Blank
          icon={<UserRound className="size-[46px]" />}
          title={typed ? "Nobody by that name" : "Nobody to suggest yet"}
          line={
            typed
              ? "Try a name or a @handle."
              : "People other people follow show up here."
          }
        />
      );
    }
    return (
      <div className="pb-10 pt-1">
        <div className="grid gap-x-3 sm:grid-cols-2 lg:grid-cols-3">
          {personList.map((person) => (
            <PersonRow key={person.id} person={person} />
          ))}
        </div>
        {pager.isFetchingNextPage ? (
          <div className="flex justify-center py-4">
            <span className="size-4 animate-spin rounded-full border-2 border-accent border-t-transparent" />
          </div>
        ) : null}
        <LoadMore
          hasNext={Boolean(pager.hasNextPage)}
          busy={pager.isFetchingNextPage}
          onMore={() => void pager.fetchNextPage()}
        />
      </div>
    );
  }

  function dropsTab() {
    if (typed && drops.isLoading && !mixedCards.length) {
      return <MosaicSkeleton tiles={12} />;
    }
    if (typed && drops.isError && !mixedCards.length) {
      return (
        <ErrorState error={drops.error} onRetry={() => void drops.refetch()} />
      );
    }
    if (!typed && popular.isLoading) return <MosaicSkeleton tiles={12} />;
    if (!typed && popular.isError) {
      return (
        <ErrorState
          error={popular.error}
          onRetry={() => void popular.refetch()}
        />
      );
    }
    if (!dropList.length) {
      return (
        <Blank
          icon={<LayoutGrid className="size-[46px]" />}
          title={typed ? `Nothing says “${asked}”` : "Nothing going round yet"}
          line="Drops are found by the words in them."
        />
      );
    }
    return (
      <div className="pb-10">
        <PostsGrid drops={dropList} />
      </div>
    );
  }

  function location() {
    if (places.isLoading && !mixedPlaces.length) return <RowSkeleton />;
    if (places.isError && !mixedPlaces.length) {
      return (
        <ErrorState
          error={places.error}
          onRetry={() => void places.refetch()}
        />
      );
    }
    if (!placeList.length) {
      return (
        <Blank
          icon={<MapPin className="size-[46px]" />}
          title={`No place matches “${asked}”`}
          line="Places are the words people typed when they posted."
        />
      );
    }
    return (
      <div className="grid gap-x-3 pb-10 md:grid-cols-2 xl:grid-cols-3">
        {placeList.map((row) => {
          const name = String(row.place ?? "");
          return (
            <CountRow
              key={name}
              icon={<MapPin className="size-4" />}
              title={name}
              line={row.count === 1 ? "1 drop" : `${count(row.count)} drops`}
              onClick={() => setPlace(name)}
            />
          );
        })}
      </div>
    );
  }

  function audio() {
    if (typed && tracks.isLoading) return <RowSkeleton />;
    if (typed && tracks.isError) {
      return (
        <ErrorState
          error={tracks.error}
          onRetry={() => void tracks.refetch()}
        />
      );
    }
    if (!typed && board.isLoading) return <RowSkeleton />;
    if (!typed && board.isError) {
      return (
        <ErrorState error={board.error} onRetry={() => void board.refetch()} />
      );
    }
    if (!audioList.length) {
      return (
        <Blank
          icon={<Headphones className="size-[46px]" />}
          title={
            typed ? `Nothing in the catalogue for “${asked}”` : "No board yet"
          }
          line={
            typed
              ? "Try a title, an artist or a show."
              : "The board fills as people listen."
          }
        />
      );
    }
    return (
      <div className="grid gap-x-3 pb-10 md:grid-cols-2 xl:grid-cols-3">
        {audioList.map((track) => (
          <TrackRow key={track.id} track={track} queue={audioList} />
        ))}
      </div>
    );
  }

  const bodies: Record<TabKey, () => React.ReactNode> = {
    "for-you": forYou,
    hashtag,
    profile,
    drops: dropsTab,
    location,
    audio,
  };

  return (
    <div className="min-h-dvh pb-[calc(100px+env(safe-area-inset-bottom,0px))] md:pb-16">
      <header className="sticky top-0 z-20 border-b border-line bg-[color-mix(in_srgb,var(--page)_92%,transparent)] backdrop-blur-xl">
        <div className="w-full px-3 pt-2 md:px-6 md:pt-3 lg:px-8">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={goBack}
              aria-label={tr("Back")}
              className="grid size-10 shrink-0 place-items-center rounded-full text-ink transition-colors hover:bg-[color-mix(in_srgb,var(--ink)_5%,transparent)]"
            >
              <ArrowLeft className="size-5" />
            </button>
            <SearchField word={asked} busy={busy} onAsk={ask} />
          </div>
          <div
            role="tablist"
            aria-label={tr("Search areas")}
            className="mt-1 flex gap-4 overflow-x-auto pb-0 [scrollbar-width:none] md:gap-5 [&::-webkit-scrollbar]:hidden"
          >
            {strip.map((key) => {
              const one = TABS.find((row) => row.key === key);
              if (!one) return null;
              const on = current === key;
              return (
                <button
                  key={key}
                  type="button"
                  role="tab"
                  aria-selected={on}
                  onClick={() => setTab(key)}
                  className={cn(
                    "relative shrink-0 py-2.5 text-[13.5px] font-semibold transition-colors",
                    on ? "text-ink" : "text-dim hover:text-ink",
                  )}
                >
                  {one.label}
                  {on ? (
                    <span className="absolute inset-x-0 bottom-0 h-[2px] rounded-full bg-accent" />
                  ) : null}
                </button>
              );
            })}
          </div>
        </div>
      </header>

      <main className="w-full px-3 pt-1 md:px-6 lg:px-8">
        {bodies[current]()}
      </main>
    </div>
  );
}

export default SearchPage;
