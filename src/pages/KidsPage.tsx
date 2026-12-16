import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { keepPreviousData, useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { ArrowLeft, Bell, CloudOff, Search, Smile, Tv, Zap } from "lucide-react";
import { errorMessage } from "@/utils/errors";
import {
  kidsCursor,
  kidsDoor,
  kidsName,
  mergeNewest,
  type KidsShelfKey,
} from "@/features/kids/model";
import { kidsService } from "@/services/kids.service";
import { KidSticker, LOOK, lookHeading } from "@/features/kids/style";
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
import { useToast } from "@/hooks/useToast";
import type { Drop } from "@/types/api";
import { Puzzle } from "lucide-react";

const VISITED_KEY = "xelvic.kids.visited";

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
  const { toast } = useToast();
  const [shelf, setShelf] = useState<KidsShelfKey>("all");
  const [lastVisit, setLastVisit] = useState<number | null>(null);
  const [bellSeen, setBellSeen] = useState(false);
  const [bell, setBell] = useState(false);
  const [searching, setSearching] = useState(false);

  useEffect(() => {
    setLastVisit(readVisit());
    stampVisit();
  }, []);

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
    () => mergeNewest(shortsDrops.data?.results ?? [], shortsVibes.data?.results ?? []),
    [shortsDrops.data, shortsVibes.data],
  );
  const longRows = useMemo(
    () => mergeNewest(longDrops.data?.results ?? [], longVibes.data?.results ?? []),
    [longDrops.data, longVibes.data],
  );
  const allRows = useMemo(() => mergeNewest(shortRows, longRows), [shortRows, longRows]);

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
    (shortsDrops.isError || shortsVibes.isError || longDrops.isError || longVibes.isError);
  const allEmpty = shelf === "all" && !allBusy && !allRows.length && !allFailed;

  const shelfBusy = content && (drops.isLoading || vibes.isLoading);
  const shelfFailed =
    content && !shelfBusy && !shelfRows.length && (drops.isError || vibes.isError);
  const shelfEmpty =
    content && !shelfBusy && !shelfRows.length && !drops.isError && !vibes.isError;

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
  }, [content, hasNext, fetchingNext, dropsNext, vibesNext, moreDrops, moreVibes, shelfRows.length]);

  const newest = allRows[0] ?? shelfRows[0] ?? null;

  return (
    <div className="min-h-dvh" style={{ background: LOOK.sky }}>
      <div className="mx-auto w-full max-w-[860px] pb-10">
        <div className="flex items-center gap-2.5 px-3 pb-1 pt-2">
          <KidsRoundMark
            mark={ArrowLeft}
            label="Back"
            onClick={() => toast({ title: "Please long press to exit", tone: "info" })}
            onLongPress={() => navigate("/app/drops")}
          />
          <span className="min-w-0 flex-1">
            <KidsWordmark />
          </span>
          <KidsRoundMark mark={Search} label="Search Kids" onClick={() => setSearching(true)} />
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

        {shelf === "all" ? (
          <>
            <KidsHero
              title="Let's Explore Kids World!"
              line="Watch • Learn • Play • Enjoy"
              start={newest !== null}
              onStart={() => {
                if (newest) navigate(kidsDoor(newest));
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
                title="Could not reach the server."
                line={errorMessage(shortsDrops.error ?? longDrops.error)}
              />
            ) : allEmpty ? (
              <KidsNote
                icon={Smile}
                title="Nothing in Kids yet"
                line="Posts marked for kids show up here once they are rated all-ages"
              />
            ) : (
              <>
                <section className="pt-4.5">
                  <KidsSectionHead
                    title="Short Videos"
                    wash={LOOK.lemon}
                    mark={Zap}
                    onSeeAll={() => setShelf("shorts")}
                  />
                  {shortRows.length ? (
                    <div className="no-scrollbar mt-2.5 flex gap-2.5 overflow-x-auto px-4">
                      {shortRows.map((drop) => (
                        <KidsShortCard key={String(drop.id)} drop={drop} />
                      ))}
                    </div>
                  ) : (
                    <p className="mx-4 mt-2.5 rounded-[14px] border px-3.5 py-3.5 text-[12.5px]" style={{ background: "rgba(255,255,255,0.7)", borderColor: LOOK.line, color: LOOK.dim }}>
                      Nothing here yet. Try another shelf.
                    </p>
                  )}
                </section>

                <section className="pt-4.5">
                  <KidsSectionHead
                    title="Long Videos"
                    wash={LOOK.lilac}
                    mark={Tv}
                    onSeeAll={() => setShelf("long")}
                  />
                  {longRows.length ? (
                    <div className="mt-2.5 grid grid-cols-2 gap-2.5 px-4">
                      {longRows.slice(0, 2).map((drop) => (
                        <KidsWideCard key={String(drop.id)} drop={drop} />
                      ))}
                    </div>
                  ) : (
                    <p className="mx-4 mt-2.5 rounded-[14px] border px-3.5 py-3.5 text-[12.5px]" style={{ background: "rgba(255,255,255,0.7)", borderColor: LOOK.line, color: LOOK.dim }}>
                      Nothing here yet. Try another shelf.
                    </p>
                  )}
                </section>
              </>
            )}

            <section className="pt-4.5">
              <KidsSectionHead title="Fun Activities" wash={LOOK.mint} mark={Puzzle} />
              <div className="mt-2.5">
                <KidsActivityStrip />
              </div>
            </section>

            <section className="px-4 pt-5">
              <div
                className="flex items-center gap-3 rounded-[22px] px-4 py-3.5"
                style={{ background: LOOK.pinkWash }}
              >
                <KidSticker src="/kids/kid_panda.png" size={74} />
                <div className="min-w-0 flex-1">
                  <p className="line-clamp-2" style={lookHeading(17)}>
                    Play &amp; Learn Together!
                  </p>
                  <div className="mt-2.5">
                    <KidsPillButton
                      onClick={() => navigate("/app/kids/play")}
                      background={LOOK.pink}
                      foreground={LOOK.card}
                    >
                      Explore More
                    </KidsPillButton>
                  </div>
                </div>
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
                  title="Could not reach the server."
                  line={errorMessage(drops.error ?? vibes.error)}
                />
              ) : shelfEmpty ? (
                <KidsNote icon={Smile} title="Nothing here yet. Try another shelf." />
              ) : (
                <>
                  <KidsGrid rows={shelfRows} portrait={shelf === "shorts"} />
                  {fetchingNext ? (
                    <div className="flex justify-center py-6">
                      <span
                        className="size-5 animate-spin rounded-full border-2"
                        style={{ borderColor: LOOK.pink, borderTopColor: "transparent" }}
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

      <Modal open={bell} onClose={() => setBell(false)} title="New in Kids" size="sm">
        <div className="max-h-[52vh] overflow-y-auto">
          {newRows.length ? (
            <ul>
              {newRows.map((drop) => (
                <li key={String(drop.id)} style={{ borderTop: `1px solid ${LOOK.line}` }}>
                  <Link
                    to={kidsDoor(drop)}
                    className="flex items-center gap-2.5 py-2.5"
                    onClick={() => setBell(false)}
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
                      <span className="mt-0.5 block truncate text-[11px]" style={{ color: LOOK.dim }}>
                        {drop.author?.name || drop.author?.username}
                      </span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="py-8 text-center text-[13.5px]" style={{ color: LOOK.dim }}>
              Nothing new since your last visit.
            </p>
          )}
        </div>
      </Modal>

      <KidsSearchSheet open={searching} onClose={() => setSearching(false)} />
    </div>
  );
}

function KidsSearchSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [draft, setDraft] = useState("");
  const [rows, setRows] = useState<Drop[]>([]);
  const [busy, setBusy] = useState(false);
  const [asked, setAsked] = useState(false);
  const [trouble, setTrouble] = useState(false);
  const generation = useRef(0);

  useEffect(() => {
    if (!open) return;
    const clean = draft.trim();
    if (!clean) {
      generation.current += 1;
      setRows([]);
      setBusy(false);
      setAsked(false);
      setTrouble(false);
      return;
    }
    setBusy(true);
    const timer = window.setTimeout(() => {
      const mine = (generation.current += 1);
      void (async () => {
        const answers = await Promise.all([
          kidsService.shelf({ q: clean, limit: 20 }).catch(() => null),
          kidsService.vibes({ q: clean, limit: 20 }).catch(() => null),
        ]);
        if (mine !== generation.current) return;
        setBusy(false);
        setAsked(true);
        setTrouble(!answers[0] && !answers[1]);
        setRows(mergeNewest(answers[0]?.results ?? [], answers[1]?.results ?? []));
      })();
    }, 300);
    return () => window.clearTimeout(timer);
  }, [draft, open]);

  return (
    <Modal open={open} onClose={onClose} title="Search Kids" size="lg">
      <div
        className="flex h-12 items-center gap-2 rounded-2xl border px-3.5"
        style={{ background: LOOK.sky, borderColor: LOOK.line }}
      >
        <Search size={18} color={LOOK.dim} aria-hidden />
        <input
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          placeholder="Search Kids"
          aria-label="Search Kids"
          autoComplete="off"
          spellCheck={false}
          className="min-w-0 flex-1 bg-transparent text-[15px] outline-none"
          style={{ color: LOOK.ink }}
        />
      </div>
      <div className="pt-3">
        {busy && !rows.length ? (
          <div className="flex justify-center py-8">
            <span
              className="size-5 animate-spin rounded-full border-2"
              style={{ borderColor: LOOK.pink, borderTopColor: "transparent" }}
            />
          </div>
        ) : !asked ? (
          <KidsSearchHint icon={Smile} line="Try one word of it." />
        ) : trouble ? (
          <KidsSearchHint icon={CloudOff} line="Cannot reach the server." />
        ) : rows.length ? (
          <div className="grid max-h-[62vh] grid-cols-2 gap-2.5 overflow-y-auto">
            {rows.map((drop) => (
              <KidsWideCard key={String(drop.id)} drop={drop} />
            ))}
          </div>
        ) : (
          <KidsSearchHint icon={Search} line="Nothing matched that. Try another word." />
        )}
      </div>
    </Modal>
  );
}

function KidsSearchHint({ icon: Mark, line }: { icon: typeof Search; line: string }) {
  return (
    <div className="py-8 text-center">
      <Mark size={36} color="rgba(35,49,77,0.25)" className="mx-auto" aria-hidden />
      <p className="mt-2.5 text-[13px]" style={{ color: LOOK.dim }}>
        {line}
      </p>
    </div>
  );
}

export default KidsPage;
