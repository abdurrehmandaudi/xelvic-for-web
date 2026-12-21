import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  keepPreviousData,
  useInfiniteQuery,
  useQuery,
} from "@tanstack/react-query";
import {
  ArrowLeft,
  Bell,
  CloudOff,
  Search,
  Smile,
  Tv,
  Zap,
} from "lucide-react";
import { errorMessage } from "@/utils/errors";
import { cn } from "@/utils/cn";
import {
  kidsCursor,
  kidsName,
  mergeNewest,
  type KidsShelfKey,
} from "@/features/kids/model";
import { kidsService } from "@/services/kids.service";
import {
  KidSticker,
  KidsShell,
  LOOK,
  lookHeading,
} from "@/features/kids/style";
import {
  KidsActivityStrip,
  KidsChips,
  KidsGrid,
  KidsHero,
  KidsNote,
  KidsPillButton,
  KidsRoundMark,
  KidsSectionHead,
  KidsShortCard,
  KidsSkeleton,
  KidsStill,
  KidsWideCard,
  KidsWordmark,
} from "@/features/kids/parts";
import { Modal } from "@/components/overlays/Modal";
import { STORAGE_KEYS } from "@/constants/storage";
import { SearchSuggest } from "@/features/videos/SearchSuggest";
import { VibeViewer } from "@/features/drops/VibeViewer";
import { Puzzle } from "lucide-react";
import type { Drop } from "@/types/api";
import { tr } from "@/i18n/live";

const VISITED_KEY = "xelvic.kids.visited";

const SEARCH_LOOK = {
  card: LOOK.card,
  line: LOOK.line,
  ink: LOOK.ink,
  dim: LOOK.dim,
  solid: LOOK.sky,
  accent: LOOK.pink,
};

function searchTitle(drop: Drop): string {
  return kidsName(drop) || "A kids post";
}

function searchAuthor(drop: Drop): string {
  return drop.author?.name || drop.author?.username || "";
}

function readVisit(): number | null {
  try {
    const raw = window.localStorage.getItem(VISITED_KEY);
    if (!raw) return null;
    const at = Number(raw);
    return Number.isFinite(at) ? at : null;
  } catch {
    return null;
  }
}

function stampVisit() {
  try {
    window.localStorage.setItem(VISITED_KEY, String(Date.now()));
  } catch {
    return;
  }
}

export function KidsPage() {
  const navigate = useNavigate();
  const [shelf, setShelf] = useState<KidsShelfKey>("all");
  const [lastVisit, setLastVisit] = useState<number | null>(null);
  const [bellSeen, setBellSeen] = useState(false);
  const [bell, setBell] = useState(false);
  const [open, setOpen] = useState(false);
  const [barShown, setBarShown] = useState(false);
  const [barLive, setBarLive] = useState(false);
  const [focusOn, setFocusOn] = useState(false);
  const [draft, setDraft] = useState("");
  const [word, setWord] = useState("");
  const [walk, setWalk] = useState<{ rows: Drop[]; at: number } | null>(null);
  const searchBox = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setLastVisit(readVisit());
    stampVisit();
  }, []);

  useEffect(() => {
    const clean = draft.trim();
    if (clean === word) return;
    if (!clean) {
      setWord("");
      return;
    }
    const timer = window.setTimeout(() => setWord(clean), 320);
    return () => window.clearTimeout(timer);
  }, [draft, word]);

  useEffect(() => {
    if (open) setBarShown(true);
  }, [open]);

  useEffect(() => {
    if (!barShown) return;
    if (open) {
      let inner = 0;
      const outer = window.requestAnimationFrame(() => {
        inner = window.requestAnimationFrame(() => setBarLive(true));
      });
      return () => {
        window.cancelAnimationFrame(outer);
        window.cancelAnimationFrame(inner);
      };
    }
    setBarLive(false);
    const timer = window.setTimeout(() => setBarShown(false), 320);
    return () => window.clearTimeout(timer);
  }, [barShown, open]);

  const searchShelf = useQuery({
    queryKey: ["kids", "search", "shelf", word],
    queryFn: () => kidsService.shelf({ q: word, limit: 24 }),
    enabled: word.length > 0,
    staleTime: 60_000,
  });
  const searchVibes = useQuery({
    queryKey: ["kids", "search", "vibes", word],
    queryFn: () => kidsService.vibes({ q: word, limit: 18 }),
    enabled: word.length > 0,
    staleTime: 60_000,
  });
  const foundRows = useMemo(
    () =>
      mergeNewest(
        searchShelf.data?.results ?? [],
        searchVibes.data?.results ?? [],
      ),
    [searchShelf.data, searchVibes.data],
  );
  const searchBusy =
    word.length > 0 && (searchShelf.isLoading || searchVibes.isLoading);
  const searchTrouble =
    word.length > 0 &&
    !searchBusy &&
    !foundRows.length &&
    (searchShelf.isError || searchVibes.isError);

  function shutSearch() {
    const node = searchBox.current;
    if (node && node.contains(document.activeElement)) return;
    if (draft.trim()) return;
    setFocusOn(false);
    setOpen(false);
  }

  function ask(word: string) {
    setDraft(word);
    setWord(word);
  }

  const content = shelf !== "all" && shelf !== "games";
  const filter = content ? shelf : undefined;

  const shortsDrops = useQuery({
    queryKey: ["kids", "shorts", "drops"],
    queryFn: () => kidsService.shelf({ shelf: "shorts", limit: 12 }),
    staleTime: 60_000,
    enabled: shelf === "all",
  });
  const shortsVibes = useQuery({
    queryKey: ["kids", "shorts", "vibes"],
    queryFn: () => kidsService.vibes({ shelf: "shorts", limit: 8 }),
    staleTime: 60_000,
    enabled: shelf === "all",
  });
  const longDrops = useQuery({
    queryKey: ["kids", "long", "drops"],
    queryFn: () => kidsService.shelf({ shelf: "long", limit: 6 }),
    staleTime: 60_000,
    enabled: shelf === "all",
  });
  const longVibes = useQuery({
    queryKey: ["kids", "long", "vibes"],
    queryFn: () => kidsService.vibes({ shelf: "long", limit: 4 }),
    staleTime: 60_000,
    enabled: shelf === "all",
  });

  const drops = useInfiniteQuery({
    queryKey: ["kids", "drops", shelf],
    queryFn: ({ pageParam }) =>
      kidsService.shelf({ shelf: filter, cursor: pageParam, limit: 20 }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => kidsCursor(last.next),
    enabled: content,
    placeholderData: keepPreviousData,
    staleTime: 60_000,
  });

  const vibes = useInfiniteQuery({
    queryKey: ["kids", "vibes", shelf],
    queryFn: ({ pageParam }) =>
      kidsService.vibes({ shelf: filter, cursor: pageParam, limit: 20 }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => kidsCursor(last.next),
    enabled: content,
    placeholderData: keepPreviousData,
    staleTime: 60_000,
  });

  const shortRows = useMemo(
    () =>
      mergeNewest(
        shortsDrops.data?.results ?? [],
        shortsVibes.data?.results ?? [],
      ),
    [shortsDrops.data, shortsVibes.data],
  );
  const longRows = useMemo(
    () =>
      mergeNewest(longDrops.data?.results ?? [], longVibes.data?.results ?? []),
    [longDrops.data, longVibes.data],
  );
  const allRows = useMemo(
    () => mergeNewest(shortRows, longRows),
    [shortRows, longRows],
  );

  const shelfRows = useMemo(
    () =>
      mergeNewest(
        (drops.data?.pages ?? []).flatMap((page) => page.results ?? []),
        (vibes.data?.pages ?? []).flatMap((page) => page.results ?? []),
      ),
    [drops.data, vibes.data],
  );

  const newRows = useMemo(() => {
    if (lastVisit === null) return [];
    return allRows.filter((row) => {
      const at = row.created_at ? Date.parse(row.created_at) : Number.NaN;
      return Number.isFinite(at) && at > lastVisit;
    });
  }, [allRows, lastVisit]);

  const hasNew = !bellSeen && newRows.length > 0;

  const allBusy =
    shelf === "all" &&
    (shortsDrops.isLoading ||
      shortsVibes.isLoading ||
      longDrops.isLoading ||
      longVibes.isLoading);
  const allFailed =
    shelf === "all" &&
    !allBusy &&
    !allRows.length &&
    (shortsDrops.isError ||
      shortsVibes.isError ||
      longDrops.isError ||
      longVibes.isError);
  const allEmpty = shelf === "all" && !allBusy && !allRows.length && !allFailed;

  const shelfBusy = content && (drops.isLoading || vibes.isLoading);
  const shelfFailed =
    content &&
    !shelfBusy &&
    !shelfRows.length &&
    (drops.isError || vibes.isError);
  const shelfEmpty =
    content &&
    !shelfBusy &&
    !shelfRows.length &&
    !drops.isError &&
    !vibes.isError;

  const foot = useRef<HTMLDivElement>(null);
  const hasNext = drops.hasNextPage || vibes.hasNextPage;
  const fetchingNext = drops.isFetchingNextPage || vibes.isFetchingNextPage;
  const dropsNext = drops.hasNextPage;
  const vibesNext = vibes.hasNextPage;
  const moreDrops = drops.fetchNextPage;
  const moreVibes = vibes.fetchNextPage;

  useEffect(() => {
    const node = foot.current;
    if (!content || !node || !hasNext || fetchingNext) return;
    const watcher = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        if (dropsNext) void moreDrops();
        if (vibesNext) void moreVibes();
      },
      { rootMargin: "1200px 0px" },
    );
    watcher.observe(node);
    return () => watcher.disconnect();
  }, [
    content,
    hasNext,
    fetchingNext,
    dropsNext,
    vibesNext,
    moreDrops,
    moreVibes,
    shelfRows.length,
  ]);

  const newest = allRows[0] ?? shelfRows[0] ?? null;

  function openKid(one: Drop) {
    const url = one.asset?.content_url ?? "";
    if (one.kind === "vibe") {
      const rows = mergeNewest(allRows, shelfRows).filter(
        (row) => row.kind === "vibe",
      );
      const at = rows.findIndex((row) => String(row.id) === String(one.id));
      if (at >= 0) {
        setWalk({ rows, at });
        return;
      }
      setWalk({ rows: [one, ...rows], at: 0 });
      return;
    }
    if (one.kind === "video" && url) {
      setWalk({ rows: [one], at: 0 });
      return;
    }
    navigate(`/app/drops/${encodeURIComponent(String(one.id))}`);
  }

  return (
    <>
      <KidsShell>
        <div className="w-full">
          <div className="flex items-center gap-2.5 pb-1 pt-2">
            <KidsRoundMark
              mark={ArrowLeft}
              label="Back"
              onClick={() =>
                window.history.length > 1 ? navigate(-1) : navigate("/app/drops")
              }
            />
            <div
              ref={searchBox}
              className="relative min-w-0 flex-1"
              onMouseLeave={shutSearch}
              onBlur={(event) => {
                if (
                  event.currentTarget.contains(
                    event.relatedTarget as Node | null,
                  )
                ) {
                  return;
                }
                if (draft.trim()) return;
                setFocusOn(false);
                setOpen(false);
              }}
            >
              <div
                className={cn(
                  "flex items-center gap-2.5 transition-[opacity,transform] duration-200 ease-out",
                  open
                    ? "pointer-events-none scale-[0.98] opacity-0"
                    : "opacity-100",
                )}
              >
                <span className="min-w-0 flex-1">
                  <KidsWordmark />
                </span>
                <span className="shrink-0" onMouseEnter={() => setOpen(true)}>
                  <KidsRoundMark
                    mark={Search}
                    label="Search Kids"
                    onClick={() => {
                      setFocusOn(true);
                      setOpen(true);
                    }}
                  />
                </span>
              </div>
              <div
                aria-hidden={!barLive}
                className={cn(
                  "absolute inset-y-0 right-0 z-10 flex items-center overflow-x-clip transition-[width,opacity] duration-500 ease-out",
                  barLive
                    ? "pointer-events-auto w-full opacity-100"
                    : "pointer-events-none w-11 opacity-0",
                )}
              >
                {barShown ? (
                  <SearchSuggest
                    className="w-full"
                    clips={foundRows}
                    initial={draft}
                    autoFocus={focusOn}
                    onDraft={setDraft}
                    onSearch={(next) => {
                      setFocusOn(false);
                      ask(next);
                    }}
                    onOpenClip={(drop) => {
                      setOpen(false);
                      setDraft("");
                      setWord("");
                      openKid(drop);
                    }}
                    recentKey={STORAGE_KEYS.kidsSearches}
                    placeholder={tr("Search Kids")}
                    label="Search Kids"
                    titleOf={searchTitle}
                    authorOf={searchAuthor}
                    palette={SEARCH_LOOK}
                  />
                ) : null}
              </div>
            </div>
            <KidsRoundMark
              mark={Bell}
              label="New in Kids"
              dot={hasNew}
              onClick={() => {
                setBellSeen(true);
                setBell(true);
              }}
            />
          </div>

          {word ? (
            <div className="pt-3">
              {searchBusy && !foundRows.length ? (
                <KidsSkeleton />
              ) : searchTrouble ? (
                <KidsNote
                  icon={CloudOff}
                  title={tr("Could not reach the server.")}
                  line={errorMessage(searchShelf.error ?? searchVibes.error)}
                />
              ) : foundRows.length ? (
                <div className="grid grid-cols-2 gap-x-2.5 gap-y-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
                  {foundRows.map((drop) => (
                    <KidsWideCard
                      key={String(drop.id)}
                      drop={drop}
                      onOpen={openKid}
                    />
                  ))}
                </div>
              ) : (
                <KidsNote
                  icon={Search}
                  title={tr("Nothing matched that.")}
                  line="Try another word."
                />
              )}
            </div>
          ) : shelf === "all" ? (
            <>
              <KidsHero
                start={newest !== null}
                onStart={() => {
                  if (newest) openKid(newest);
                }}
              />
              <div className="pt-1.5">
                <KidsChips
                  value={shelf}
                  onChange={setShelf}
                  onGames={() => navigate("/app/kids/play")}
                />
              </div>
              {allBusy && !allRows.length ? (
                <div className="pt-4">
                  <KidsSkeleton />
                </div>
              ) : allFailed ? (
                <KidsNote
                  icon={CloudOff}
                  title={tr("Could not reach the server.")}
                  line={errorMessage(shortsDrops.error ?? longDrops.error)}
                />
              ) : allEmpty ? (
                <KidsNote
                  icon={Smile}
                  title={tr("Nothing in Kids yet")}
                  line="Posts marked for kids show up here once they are rated all-ages"
                />
              ) : (
                <>
                  <section className="pt-5">
                    <KidsSectionHead
                      title={tr("Short Flicks")}
                      wash={LOOK.lemon}
                      mark={Zap}
                      onSeeAll={() => setShelf("shorts")}
                    />
                    {shortRows.length ? (
                      <div className="no-scrollbar mt-3 flex gap-2.5 overflow-x-auto sm:grid sm:grid-cols-4 sm:gap-3 sm:overflow-visible md:grid-cols-5 lg:grid-cols-6 lg:gap-3.5">
                        {shortRows.map((drop) => (
                          <div
                            key={String(drop.id)}
                            className="w-[138px] shrink-0 sm:w-auto"
                          >
                            <KidsShortCard drop={drop} fill onOpen={openKid} />
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p
                        className="mt-3 rounded-[14px] border px-3.5 py-3.5 text-[12.5px]"
                        style={{
                          background: "rgba(255,255,255,0.7)",
                          borderColor: LOOK.line,
                          color: LOOK.dim,
                        }}
                      >
                        {tr("Nothing here yet. Try another shelf.")}
                      </p>
                    )}
                  </section>

                  <section className="pt-5">
                    <KidsSectionHead
                      title={tr("Long Flicks")}
                      wash={LOOK.lilac}
                      mark={Tv}
                      onSeeAll={() => setShelf("long")}
                    />
                    {longRows.length ? (
                      <div className="mt-3 grid grid-cols-2 gap-2.5 sm:gap-3 md:grid-cols-4">
                        {longRows.slice(0, 4).map((drop) => (
                          <KidsWideCard
                            key={String(drop.id)}
                            drop={drop}
                            onOpen={openKid}
                          />
                        ))}
                      </div>
                    ) : (
                      <p
                        className="mt-3 rounded-[14px] border px-3.5 py-3.5 text-[12.5px]"
                        style={{
                          background: "rgba(255,255,255,0.7)",
                          borderColor: LOOK.line,
                          color: LOOK.dim,
                        }}
                      >
                        {tr("Nothing here yet. Try another shelf.")}
                      </p>
                    )}
                  </section>
                </>
              )}

              <section className="pt-5">
                <KidsSectionHead
                  title={tr("Fun Activities")}
                  wash={LOOK.mint}
                  mark={Puzzle}
                />
                <div className="mt-3">
                  <KidsActivityStrip />
                </div>
              </section>

              <section className="pt-5">
                <div
                  className="flex items-center gap-4 rounded-[24px] px-4 py-4 sm:px-6"
                  style={{ background: LOOK.pinkWash }}
                >
                  <KidSticker src="/kids/kid_panda.png" size={78} />
                  <div className="min-w-0 flex-1">
                    <p
                      className="line-clamp-2"
                      style={lookHeading("clamp(17px, 1.5vw, 22px)")}
                    >
                      Play &amp; Learn Together!
                    </p>
                    <p
                      className="mt-1 hidden text-[12.5px] font-semibold sm:block"
                      style={{ color: LOOK.dim }}
                    >
                      {tr("Twelve games and a hundred levels to climb.")}
                    </p>
                  </div>
                  <div className="hidden shrink-0 sm:block">
                    <KidsPillButton
                      onClick={() => navigate("/app/kids/play")}
                      background={LOOK.pink}
                      foreground={LOOK.card}
                    >
                      {tr("Explore More")}
                    </KidsPillButton>
                  </div>
                </div>
                <div className="mt-3 sm:hidden">
                  <KidsPillButton
                    onClick={() => navigate("/app/kids/play")}
                    background={LOOK.pink}
                    foreground={LOOK.card}
                  >
                    {tr("Explore More")}
                  </KidsPillButton>
                </div>
              </section>
            </>
          ) : (
            <>
              <div className="pt-1.5">
                <KidsChips
                  value={shelf}
                  onChange={(key) => {
                    setShelf(key);
                    window.scrollTo({ top: 0 });
                  }}
                  onGames={() => navigate("/app/kids/play")}
                />
              </div>
              <div className="pt-4">
                {shelfBusy && !shelfRows.length ? (
                  <KidsSkeleton />
                ) : shelfFailed ? (
                  <KidsNote
                    icon={CloudOff}
                    title={tr("Could not reach the server.")}
                    line={errorMessage(drops.error ?? vibes.error)}
                  />
                ) : shelfEmpty ? (
                  <KidsNote
                    icon={Smile}
                    title={tr("Nothing here yet. Try another shelf.")}
                  />
                ) : (
                  <>
                    <KidsGrid
                      rows={shelfRows}
                      portrait={shelf === "shorts"}
                      onOpen={openKid}
                    />
                    {fetchingNext ? (
                      <div className="flex justify-center py-6">
                        <span
                          className="size-5 animate-spin rounded-full border-2"
                          style={{
                            borderColor: LOOK.pink,
                            borderTopColor: "transparent",
                          }}
                        />
                      </div>
                    ) : null}
                  </>
                )}
              </div>
              <div ref={foot} className="h-px" />
            </>
          )}
        </div>
      </KidsShell>
      <Modal
        open={bell}
        onClose={() => setBell(false)}
        title={tr("New in Kids")}
        size="sm"
      >
        <div className="max-h-[52vh] overflow-y-auto">
          {newRows.length ? (
            <ul>
              {newRows.map((drop) => (
                <li
                  key={String(drop.id)}
                  style={{ borderTop: `1px solid ${LOOK.line}` }}
                >
                  <button
                    type="button"
                    className="flex w-full items-center gap-2.5 py-2.5 text-left"
                    onClick={() => {
                      setBell(false);
                      openKid(drop);
                    }}
                  >
                    <span className="size-14 shrink-0 overflow-hidden rounded-[10px]">
                      <KidsStill drop={drop} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span
                        className="line-clamp-2 block text-[13px] font-semibold"
                        style={{ color: LOOK.ink }}
                      >
                        {kidsName(drop) || "Kids"}
                      </span>
                      <span
                        className="mt-0.5 block truncate text-[11px]"
                        style={{ color: LOOK.dim }}
                      >
                        {drop.author?.name || drop.author?.username}
                      </span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p
              className="py-8 text-center text-[13.5px]"
              style={{ color: LOOK.dim }}
            >
              {tr("Nothing new since your last visit.")}
            </p>
          )}
        </div>
      </Modal>

      {walk ? (
        <VibeViewer
          vibes={walk.rows}
          index={walk.at}
          onIndex={(at) =>
            setWalk((current) => (current ? { ...current, at } : current))
          }
          onClose={() => setWalk(null)}
        />
      ) : null}
    </>
  );
}

export default KidsPage;
