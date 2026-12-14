import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import {
  keepPreviousData,
  useInfiniteQuery,
  useQuery,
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
  UserRound,
  X,
} from "lucide-react";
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
import type { AudioBoard, Track, UserCard } from "@/types/api";

type TabKey = "for-you" | "hashtag" | "profile" | "drops" | "location" | "audio";

const TABS: { key: TabKey; label: string }[] = [
  { key: "for-you", label: "For you" },
  { key: "hashtag", label: "Hashtag" },
  { key: "profile", label: "Profile" },
  { key: "drops", label: "Drops" },
  { key: "location", label: "Location" },
  { key: "audio", label: "Audio" },
];

const PAUSE = 300;
const FLOOR = 2;
const MIXED = 24;
const RAIL = 3;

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

function SectionHead({ children }: { children: React.ReactNode }) {
  return (
    <h2 className="px-3 pb-2 pt-4 text-[12px] font-bold tracking-[0.01em] text-dim">
      {children}
    </h2>
  );
}


function Bars({ rows = 5, tall = false }: { rows?: number; tall?: boolean }) {
  return (
    <div className="space-y-2 px-3 pt-3">
      {Array.from({ length: rows }, (_, at) => (
        <div
          key={at}
          className={cn(
            "relative overflow-hidden rounded-[13px] bg-line-58 after:absolute after:inset-0 after:-translate-x-full after:animate-shimmer after:bg-skeleton after:content-['']",
            tall ? "h-16" : "h-14",
          )}
        />
      ))}
    </div>
  );
}

function PersonRow({ person }: { person: UserCard }) {
  const live = useLiveRings();
  const named = Boolean(person.name);
  return (
    <Link
      to={`/app/u/${person.username}`}
      className="flex items-center gap-3 rounded-[13px] px-3 py-2.5 transition hover:bg-[color-mix(in_srgb,var(--ink)_5%,transparent)]"
    >
      <Avatar user={person} size={42} ring={live.has(String(person.id))} />
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-1.5">
          <span className="truncate text-[13px] font-bold">
            {person.name || `@${person.username}`}
          </span>
          {person.is_private ? (
            <Lock className="size-3 shrink-0 text-dim" aria-label="Private" />
          ) : null}
        </span>
        {named ? (
          <span className="block truncate text-[11.5px] text-dim">
            @{person.username}
          </span>
        ) : null}
      </span>
      <ChevronRight className="size-4 shrink-0 text-dim" />
    </Link>
  );
}

function TagChip({ text, total }: { text: string; total?: number }) {
  return (
    <Link
      to={`/app/tags/${encodeURIComponent(text)}`}
      className="inline-flex items-center gap-1.5 rounded-full border border-[color-mix(in_srgb,var(--accent)_22%,transparent)] bg-[color-mix(in_srgb,var(--accent)_10%,transparent)] px-3 py-1.5 text-[13px] font-bold text-accent transition hover:bg-[color-mix(in_srgb,var(--accent)_16%,transparent)]"
    >
      #{text}
      {total ? (
        <span className="text-[11.5px] font-semibold text-dim">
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
      className="inline-flex items-center gap-1.5 rounded-full border border-[color-mix(in_srgb,var(--accent)_22%,transparent)] bg-[color-mix(in_srgb,var(--accent)_10%,transparent)] px-3 py-1.5 text-[13px] font-bold text-accent transition hover:bg-[color-mix(in_srgb,var(--accent)_16%,transparent)]"
    >
      <MapPin className="size-3.5" aria-hidden />
      {place}
      {total ? (
        <span className="text-[11.5px] font-semibold text-dim">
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
      <span className="grid size-[42px] shrink-0 place-items-center rounded-[12px] bg-[color-mix(in_srgb,var(--accent)_12%,transparent)] text-accent">
        {icon}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[15px] font-bold">{title}</span>
        <span className="block truncate text-[12.5px] text-dim">{line}</span>
      </span>
      <ChevronRight className="size-4 shrink-0 text-dim" />
    </>
  );
  const skin =
    "flex w-full items-center gap-3 rounded-[13px] px-3 py-2.5 text-left transition hover:bg-[color-mix(in_srgb,var(--ink)_5%,transparent)]";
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

function PostsGrid({ drops }: { drops: Parameters<typeof Square>[0]["drop"][] }) {
  return (
    <div className="grid grid-cols-3 gap-1 p-1">
      {drops.map((drop) => (
        <Square key={String(drop.id)} drop={drop} className="aspect-square" />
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
        <div className="mx-auto flex w-full max-w-[860px] items-center gap-1.5 px-3 py-2">
          <button
            type="button"
            onClick={onBack}
            aria-label="Back"
            className="grid size-10 shrink-0 place-items-center rounded-full text-ink transition hover:bg-[color-mix(in_srgb,var(--ink)_5%,transparent)]"
          >
            <ArrowLeft className="size-5" />
          </button>
          <h1 className="truncate text-[17px] font-extrabold">{place}</h1>
        </div>
      </header>

      <main className="mx-auto w-full max-w-[860px]">
        {feed.isLoading ? (
          <Bars rows={6} />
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

export function SearchPage() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const urlWord = (params.get("q") || "").trim();
  const [draft, setDraft] = useState(params.get("q") || "");
  const [asked, setAsked] = useState(urlWord.length >= FLOOR ? urlWord : "");
  const [tab, setTab] = useState<TabKey>("for-you");
  const [strip, setStrip] = useState<TabKey[]>(["for-you"]);
  const [place, setPlace] = useState<string | null>(null);

  useEffect(() => {
    if (urlWord === asked) return;
    setDraft(urlWord);
    setAsked(urlWord.length >= FLOOR ? urlWord : "");
  }, [urlWord, asked]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const word = draft.trim();
      const next = word.length >= FLOOR ? word : "";
      setAsked(next);
      setParams(next ? { q: next } : {}, { replace: true });
    }, PAUSE);
    return () => window.clearTimeout(timer);
  }, [draft, setParams]);

  const typed = Boolean(asked);

  const everything = useQuery({
    queryKey: ["search-everything", asked],
    queryFn: () => searchService.everything(asked),
    enabled: typed,
    staleTime: 60_000,
    placeholderData: keepPreviousData,
  });
  const drops = useQuery({
    queryKey: ["search-drops", asked],
    queryFn: () => searchService.drops(asked),
    enabled: typed,
    staleTime: 60_000,
    placeholderData: keepPreviousData,
  });
  const tagRows = useQuery({
    queryKey: ["search-tags", asked],
    queryFn: () => searchService.tags(asked),
    enabled: typed,
    staleTime: 60_000,
    placeholderData: keepPreviousData,
  });
  const people = useQuery({
    queryKey: ["search-people", asked],
    queryFn: () => authService.searchUsers(asked),
    enabled: typed,
    staleTime: 60_000,
    placeholderData: keepPreviousData,
  });
  const places = useQuery({
    queryKey: ["search-places", asked],
    queryFn: () => searchService.placeRows(asked),
    enabled: typed,
    staleTime: 60_000,
    placeholderData: keepPreviousData,
  });
  const tracks = useQuery({
    queryKey: ["search-tracks", asked],
    queryFn: () => audioService.tracks<{ tracks: Track[]; query: string }>({ q: asked }),
    enabled: typed,
    staleTime: 60_000,
    placeholderData: keepPreviousData,
  });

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

  const mixed = everything.data;
  const trackList = typed ? tracks.data?.tracks ?? [] : [];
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

  const tagList = typed ? tagRows.data ?? [] : trends.data ?? [];
  const personList = typed ? people.data?.results ?? [] : suggested.data ?? [];
  const dropList = typed ? drops.data ?? [] : popular.data ?? [];
  const placeList = typed
    ? (places.data?.places ?? []).filter((one) => String(one.place ?? "").trim())
    : [];
  const boardList = boardTracks(board.data);
  const audioList = typed ? trackList : boardList;

  const mixedCards = typed
    ? silent
      ? popular.data ?? []
      : mixed?.results ?? []
    : popular.data ?? [];
  const mixedPeople = typed ? mixed?.people ?? [] : [];
  const mixedWords = typed ? mixed?.words ?? [] : [];
  const mixedPlaces = typed ? (mixed?.places ?? []).filter((one) => String(one.place ?? "").trim()) : [];
  const mixedRail = typed
    ? (silent ? boardList : trackList).slice(0, RAIL)
    : boardList.slice(0, RAIL);
  const grid = mixedCards.slice(0, MIXED);

  const answered = typed
    ? everything.isFetched &&
      drops.isFetched &&
      tagRows.isFetched &&
      people.isFetched &&
      places.isFetched &&
      tracks.isFetched
    : trends.isFetched &&
      suggested.isFetched &&
      popular.isFetched &&
      board.isFetched;

  const visible = useMemo(() => {
    const found: Record<TabKey, boolean> = {
      "for-you": true,
      hashtag: tagList.length > 0,
      profile: personList.length > 0,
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
    setTab((current) => (visible.includes(current) ? current : "for-you"));
  }, [answered, visible]);

  const busy = typed
    ? everything.isFetching ||
      drops.isFetching ||
      tagRows.isFetching ||
      people.isFetching ||
      places.isFetching ||
      tracks.isFetching
    : trends.isFetching ||
      suggested.isFetching ||
      popular.isFetching ||
      board.isFetching;

  function settle(text: string) {
    const word = text.trim();
    const next = word.length >= FLOOR ? word : "";
    setAsked(next);
    setParams(next ? { q: next } : {}, { replace: true });
  }

  function goBack() {
    if (window.history.length > 1) navigate(-1);
    else navigate("/app");
  }

  if (place) return <PlaceDrops place={place} onBack={() => setPlace(null)} />;

  function forYou() {
    if (typed && everything.isLoading) return <Bars rows={6} tall />;
    if ((silent || !typed) && (popular.isLoading || board.isLoading)) {
      return <Bars rows={6} tall />;
    }
    if (typed && everything.isError) {
      return (
        <ErrorState
          error={everything.error}
          onRetry={() => void everything.refetch()}
        />
      );
    }
    const empty =
      !grid.length &&
      !mixedPeople.length &&
      !mixedWords.length &&
      !mixedPlaces.length &&
      !mixedRail.length;
    return (
      <div className="pb-6">
        {silent && asked ? (
          <p className="mx-3 mt-4 rounded-[12px] border border-line bg-card px-3 py-2 text-[12.5px] leading-5 text-dim">
            Nothing says “{asked}”. Here is what is going round.
          </p>
        ) : null}

        {mixedPeople.length ? (
          <>
            <SectionHead>People</SectionHead>
            <div className="divide-y divide-line/70">
              {mixedPeople.map((person) => (
                <PersonRow key={person.id} person={person} />
              ))}
            </div>
          </>
        ) : null}

        {mixedWords.length ? (
          <>
            <SectionHead>Tags</SectionHead>
            <div className="flex flex-wrap gap-2 px-3">
              {mixedWords.map((row) => {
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
            <SectionHead>Places</SectionHead>
            <div className="flex flex-wrap gap-2 px-3">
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

        {mixedRail.length ? (
          <>
            <SectionHead>Sounds</SectionHead>
            <div className="divide-y divide-line/70">
              {mixedRail.map((track) => (
                <TrackRow key={track.id} track={track} queue={mixedRail} />
              ))}
            </div>
          </>
        ) : null}

        {grid.length ? <PostsGrid drops={grid} /> : null}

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
    if (tagRows.isLoading && typed) return <Bars rows={6} />;
    if (tagRows.isError && typed) {
      return (
        <ErrorState error={tagRows.error} onRetry={() => void tagRows.refetch()} />
      );
    }
    if (trends.isLoading && !typed) return <Bars rows={6} />;
    if (trends.isError && !typed) {
      return <ErrorState error={trends.error} onRetry={() => void trends.refetch()} />;
    }
    if (!tagList.length) {
      return (
        <Blank
          icon={<Hash className="size-[46px]" />}
          title={asked ? `No word starts “${asked}”` : "No words yet"}
          line="A tag begins where somebody writes # on a caption."
        />
      );
    }
    return (
      <div className="divide-y divide-line/70 pb-6">
        {tagList.map((row) => (
          <CountRow
            key={row.text}
            icon={<Hash className="size-5" />}
            title={`#${row.text}`}
            line={row.count === 1 ? "1 post" : `${count(row.count)} posts`}
            to={`/app/tags/${encodeURIComponent(row.text)}`}
          />
        ))}
      </div>
    );
  }

  function profile() {
    if (typed && people.isLoading) return <Bars rows={6} />;
    if (typed && people.isError) {
      return (
        <ErrorState error={people.error} onRetry={() => void people.refetch()} />
      );
    }
    if (!typed && suggested.isLoading) return <Bars rows={6} />;
    if (!typed && suggested.isError) {
      return (
        <ErrorState
          error={suggested.error}
          onRetry={() => void suggested.refetch()}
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
      <div className="divide-y divide-line/70 pb-6">
        {personList.map((person) => (
          <PersonRow key={person.id} person={person} />
        ))}
      </div>
    );
  }

  function dropsTab() {
    if (typed && drops.isLoading) return <Bars rows={6} tall />;
    if (typed && drops.isError) {
      return <ErrorState error={drops.error} onRetry={() => void drops.refetch()} />;
    }
    if (!typed && popular.isLoading) return <Bars rows={6} tall />;
    if (!typed && popular.isError) {
      return (
        <ErrorState error={popular.error} onRetry={() => void popular.refetch()} />
      );
    }
    if (!dropList.length) {
      return (
        <Blank
          icon={<LayoutGrid className="size-[46px]" />}
          title={
            typed ? `Nothing says “${asked}”` : "Nothing going round yet"
          }
          line="Drops are found by the words in them."
        />
      );
    }
    return (
      <div className="pb-6">
        <PostsGrid drops={dropList} />
      </div>
    );
  }

  function location() {
    if (places.isLoading) return <Bars rows={6} />;
    if (places.isError) {
      return <ErrorState error={places.error} onRetry={() => void places.refetch()} />;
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
      <div className="divide-y divide-line/70 pb-6">
        {placeList.map((row) => {
          const name = String(row.place ?? "");
          return (
            <CountRow
              key={name}
              icon={<MapPin className="size-5" />}
              title={name}
              line={
                row.count === 1 ? "1 drop" : `${count(row.count)} drops`
              }
              onClick={() => setPlace(name)}
            />
          );
        })}
      </div>
    );
  }

  function audio() {
    if (typed && tracks.isLoading) return <Bars rows={6} tall />;
    if (typed && tracks.isError) {
      return <ErrorState error={tracks.error} onRetry={() => void tracks.refetch()} />;
    }
    if (!typed && board.isLoading) return <Bars rows={6} tall />;
    if (!typed && board.isError) {
      return <ErrorState error={board.error} onRetry={() => void board.refetch()} />;
    }
    if (!audioList.length) {
      return (
        <Blank
          icon={<Headphones className="size-[46px]" />}
          title={
            typed ? `Nothing in the catalogue for “${asked}”` : "No board yet"
          }
          line={typed ? "Try a title, an artist or a show." : "The board fills as people listen."}
        />
      );
    }
    return (
      <div className="divide-y divide-line/70 pb-6">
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
  const current = strip.includes(tab) ? tab : "for-you";

  return (
    <div className="min-h-dvh pb-[calc(100px+env(safe-area-inset-bottom,0px))] md:pb-16">
      <header className="sticky top-0 z-20 bg-[color-mix(in_srgb,var(--page)_92%,transparent)] backdrop-blur-xl">
        <div className="mx-auto w-full max-w-[860px] px-3 pt-2 md:pt-4">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={goBack}
              aria-label="Back"
              className="grid size-10 shrink-0 place-items-center rounded-full text-ink transition hover:bg-[color-mix(in_srgb,var(--ink)_5%,transparent)]"
            >
              <ArrowLeft className="size-5" />
            </button>
            <form
              className="flex h-11 min-w-0 flex-1 items-center gap-2 rounded-full border border-line bg-card px-3.5 focus-within:border-accent/50"
              onSubmit={(event) => {
                event.preventDefault();
                settle(draft);
              }}
            >
              <Search className="size-4 shrink-0 text-dim" />
              <input
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                placeholder="Search"
                aria-label="Search"
                className="h-full min-w-0 flex-1 bg-transparent text-[15px] outline-none placeholder:text-dim"
                autoFocus
                autoComplete="off"
                spellCheck={false}
              />
              {busy ? (
                <span className="size-4 shrink-0 animate-spin rounded-full border-2 border-[color-mix(in_srgb,var(--ink)_20%,transparent)] border-t-[var(--dim)]" />
              ) : draft ? (
                <button
                  type="button"
                  onClick={() => {
                    setDraft("");
                    settle("");
                  }}
                  className="text-dim hover:text-ink"
                  aria-label="Clear search"
                  title="Clear search"
                >
                  <X className="size-4" />
                </button>
              ) : null}
            </form>
          </div>
          <div
            role="tablist"
            aria-label="Search areas"
            className="mt-1 flex gap-0.5 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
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
                    "relative shrink-0 px-3 py-2 text-[13.5px] font-bold transition",
                    on ? "text-ink" : "text-dim hover:text-ink",
                  )}
                >
                  {one.label}
                  {on ? (
                    <span className="absolute inset-x-3 bottom-0 h-[2px] rounded-full bg-accent" />
                  ) : null}
                </button>
              );
            })}
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-[860px]">
        {bodies[current]()}
      </main>
    </div>
  );
}