import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import {
  useInfiniteQuery,
  useQuery,
  useQueryClient,
  type InfiniteData,
} from "@tanstack/react-query";
import {
  ArrowRight,
  BarChart3,
  Bell,
  BellOff,
  Clapperboard,
  ImagePlus,
  MoreVertical,
  Music2,
  Play,
  Plus,
  Sparkles,
  StickyNote,
  Users,
  Video,
} from "lucide-react";
import { Avatar } from "@/components/ui/Avatar";
import { Button } from "@/components/ui/Button";
import { AuthedImage } from "@/components/media/Media";
import { Modal } from "@/components/overlays/Modal";
import { PageHeader } from "@/components/layout/Page";
import { EmptyState, ErrorState } from "@/components/ui/States";
import { VerifiedTick } from "@/components/icons/Tick";
import { SheetRow } from "@/features/profile/parts";
import { setSoundMuted } from "@/utils/playback";
import { DropCard } from "@/features/drops/DropCard";
import { DropComposer, type ComposerMode } from "@/features/drops/DropComposer";
import { EditDrop } from "@/features/drops/EditDrop";
import { RepostCard } from "@/features/drops/RepostCard";
import { collectFeedEntries } from "@/features/drops/repost";
import { SensitiveVeil } from "@/features/drops/SensitiveVeil";
import { SuggestShelf } from "@/features/drops/SuggestShelf";
import { VibeViewer } from "@/features/drops/VibeViewer";
import { dropsFeedQuery, dropsVibesQuery } from "@/features/drops/feedQueries";
import {
  FEED_VIBE_SHARE_FALLBACK,
  filledWithVibes,
  mixedFeed,
  railClips,
  shelfOrder,
  walkOf,
} from "@/features/drops/mix";
import {
  dropIsClip,
  feedEntryKey,
  isRepostEntry,
} from "@/features/drops/model";
import {
  dismissKind,
  fetchSuggestions,
  loadSuggestState,
  rememberShown,
  suggestShelfSpots,
  type SuggestSpot,
} from "@/features/drops/suggest";
import { chatService } from "@/services/chat.service";
import { socialService, type Suggestion } from "@/services/social.service";
import { cn } from "@/utils/cn";
import { errorMessage } from "@/utils/errors";
import { count, timeAgoShort } from "@/utils/format";
import { useAuth } from "@/hooks/useAuth";
import { useToast } from "@/hooks/useToast";
import { useWideScreen } from "@/hooks/useWideScreen";
import { dropsService } from "@/services/drops.service";
import type { Drop, FeedEntry, Page, UserCard } from "@/types/api";
import { tr } from "@/i18n/live";

type Around = { person: UserCard; what: string };

function whatTheyDid(drop: Drop): string {
  if (drop.kind === "text") {
    const note = (drop.body ?? "").trim().split("\n")[0];
    return note || "posted a note";
  }
  const did =
    drop.kind === "audio"
      ? "shared a sound"
      : drop.kind === "video" || drop.kind === "vibe"
        ? "shared a clip"
        : drop.kind === "image"
          ? (drop.gallery?.length ?? 0) > 1
            ? `shared ${drop.gallery?.length} photos`
            : "shared a photo"
          : drop.kind === "poll"
            ? "asked the crowd"
            : "posted";
  const who = drop.collab?.people?.[0];
  const beside = who
    ? `with ${((who.name ?? "").trim() || who.username).split(/\s+/)[0]}`
    : drop.place
      ? `in ${drop.place}`
      : "";
  return beside ? `${did} ${beside}` : did;
}

function Aside({ people }: { people: Around[] }) {
  const navigate = useNavigate();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const threads = useQuery({
    queryKey: ["threads-aside"],
    queryFn: () => chatService.threads(),
    staleTime: 20_000,
  });
  const requests = useQuery({
    queryKey: ["requests-count"],
    queryFn: () => socialService.requestCount(),
    retry: false,
  });
  const suggested = useQuery({
    queryKey: ["aside-keep"],
    queryFn: () => fetchSuggestions("popular", 5),
    staleTime: 5 * 60_000,
  });
  const [kept, setKept] = useState<Set<string>>(new Set());
  const [requested, setRequested] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState<Set<string>>(new Set());

  const recent = threads.data?.threads?.slice(0, 5) ?? [];
  const pending = requests.data?.pending ?? 0;
  const keepable = (suggested.data ?? []).slice(0, 5);

  async function keep(person: Suggestion) {
    const id = String(person.id);
    if (busy.has(id) || person.following || kept.has(id) || requested.has(id)) {
      return;
    }
    setBusy((current) => new Set(current).add(id));
    try {
      const answer = await socialService.follow<{
        relation?: { following?: boolean; requested?: boolean } | null;
      }>(id);
      const following = answer.relation?.following === true;
      const asked = answer.relation?.requested === true;
      setKept((current) => (following ? new Set(current).add(id) : current));
      setRequested((current) =>
        asked && !following ? new Set(current).add(id) : current,
      );
      if (following) {
        void queryClient.invalidateQueries({ queryKey: ["drops"] });
        void queryClient.invalidateQueries({ queryKey: ["profile", person.username] });
      }
    } catch (error) {
      toast({
        title: tr("That did not work"),
        description: errorMessage(error),
        tone: "error",
      });
    } finally {
      setBusy((current) => {
        const next = new Set(current);
        next.delete(id);
        return next;
      });
    }
  }

  return (
    <aside className="hidden w-[300px] shrink-0 xl:col-start-4 xl:block">
      <div className="sticky top-[68px]">
        {pending > 0 ? (
          <Link
            to="/alerts"
            className="mb-4 flex items-center gap-2.5 text-[13px] text-dim transition-colors hover:text-ink"
          >
            <span
              className="size-1.5 shrink-0 rounded-full bg-accent"
              aria-hidden
            />
            <span className="min-w-0 flex-1 truncate">
              <span className="font-semibold text-ink">{pending} {tr("waiting")}</span>{" "}
              {tr("in your requests")}
            </span>
            <ArrowRight className="size-3.5 shrink-0" />
          </Link>
        ) : null}

        {people.length ? (
          <section aria-labelledby="drops-aside-around" className="mb-2">
            <h2
              id="drops-aside-around"
              className="mb-2 text-[14px] font-semibold tracking-[-0.01em]"
            >
              {tr("Around now")}
            </h2>
            <div className="flex gap-2">
              {people.slice(0, 4).map(({ person, what }) => {
                const label = (person.name ?? "").trim() || person.username;
                const short = label.split(/\s+/)[0];
                return (
                  <Link
                    key={person.id}
                    to={`/profile/${encodeURIComponent(person.username)}`}
                    aria-label={`${label} · ${what}`}
                    title={`${label} · ${what}`}
                    className="group flex w-14 min-w-0 flex-col items-center gap-1 rounded-lg py-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                  >
                    <Avatar user={person} size={44} />
                    <span className="w-full truncate text-center text-[11.5px] font-medium text-dim transition-colors group-hover:text-ink">
                      {short}
                    </span>
                  </Link>
                );
              })}
            </div>
          </section>
        ) : null}

        <section
          aria-labelledby="drops-aside-convos"
        >
          <div className="flex items-baseline justify-between pb-1">
            <h2
              id="drops-aside-convos"
              className="text-[14px] font-semibold tracking-[-0.01em]"
            >
              {tr("Recent conversations")}
            </h2>
            <Link
              to="/convo"
              className="text-[12px] text-dim transition-colors hover:text-ink"
            >
              {tr("All")}
            </Link>
          </div>
          {threads.isLoading ? (
            <div className="space-y-3 px-4 pb-4" aria-hidden>
              {[0, 1, 2].map((row) => (
                <div key={row} className="flex items-center gap-2.5">
                  <div className="relative size-8 overflow-hidden rounded-full bg-line-58 after:absolute after:inset-0 after:-translate-x-full after:animate-shimmer after:bg-skeleton after:content-['']" />
                  <div className="flex-1 space-y-2">
                    <div className="relative h-2.5 w-24 overflow-hidden rounded-full bg-line-58 after:absolute after:inset-0 after:-translate-x-full after:animate-shimmer after:bg-skeleton after:content-['']" />
                    <div className="relative h-2 w-32 overflow-hidden rounded-full bg-line-58 after:absolute after:inset-0 after:-translate-x-full after:animate-shimmer after:bg-skeleton after:content-['']" />
                  </div>
                </div>
              ))}
            </div>
          ) : recent.length ? (
            <ul className="">
              {recent.map((thread) => {
                const person = thread.member ?? thread.members?.[0]?.user;
                const title =
                  thread.title || person?.name || person?.username || "Convo";
                return (
                  <li key={thread.id}>
                    <Link
                      to={`/convo/${thread.id}`}
                      className="flex items-center gap-3 py-1.5 transition-colors hover:bg-ink-4"
                    >
                      <Avatar
                        user={person}
                        name={title}
                        src={thread.avatar}
                        size={32}
                      />
                      <span className="min-w-0 flex-1">
                        <span className="flex items-baseline gap-2">
                          <span className="truncate text-[13px] font-medium">
                            {title}
                          </span>
                          <span className="ms-auto shrink-0 text-[11px] tabular-nums text-dim">
                            {timeAgoShort(
                              thread.last_message?.created_at ??
                                thread.last_message_at,
                            )}
                          </span>
                        </span>
                        <span className="mt-0.5 flex items-center gap-2">
                          <span
                            className={cn(
                              "truncate text-[12px] text-dim",
                              (thread.unread ?? 0) > 0 && "text-ink",
                            )}
                          >
                            {thread.last_message?.body || "No messages yet"}
                          </span>
                          {thread.unread ? (
                            <span className="ms-auto flex min-w-4 shrink-0 items-center justify-center rounded-full bg-accent px-1 text-[10px] font-semibold leading-4 tabular-nums text-on-accent">
                              {thread.unread > 9 ? "9+" : thread.unread}
                            </span>
                          ) : null}
                        </span>
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          ) : (
            <div className="px-4 pb-4">
              <p className="text-[12.5px] leading-5 text-dim">
                {tr("No conversations yet.")}
              </p>
              <Link
                to="/search"
                className="mt-1 inline-block text-[12.5px] font-semibold text-accent hover:underline"
              >
                {tr("Find people")}
              </Link>
            </div>
          )}
        </section>

        {keepable.length ? (
          <section
            aria-labelledby="drops-aside-keep"
            className="mt-2 border-t border-line pt-2"
          >
            <div className="mb-1 flex items-baseline justify-between">
              <h2
                id="drops-aside-keep"
                className="text-[14px] font-semibold tracking-[-0.01em]"
              >
                {tr("People to follow")}
              </h2>
              <button
                type="button"
                onClick={() => navigate("/search")}
                className="text-[12px] text-dim transition-colors hover:text-ink"
              >
                {tr("See more")}
              </button>
            </div>
            <ul className="pb-1">
              {keepable.map((person) => {
                const id = String(person.id);
                const label = (person.name ?? "").trim() || person.username;
                const isKept = person.following === true || kept.has(id);
                const isRequested = requested.has(id);
                const isBusy = busy.has(id);
                return (
                  <li key={id} className="flex items-center gap-2.5 py-1.5">
                    <Link
                      to={`/profile/${encodeURIComponent(person.username)}`}
                      className="flex min-w-0 flex-1 items-center gap-2.5 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                    >
                      <Avatar user={person} name={label} size={32} />
                      <span className="min-w-0">
                        <span className="-mt-1 block truncate text-[13px] font-medium">
                          {label}
                        </span>
                        <span className="-mt-0.5 block truncate text-[11.5px] text-dim">
                          @{person.username}
                        </span>
                      </span>
                    </Link>
                    <button
                      type="button"
                      onClick={() => void keep(person)}
                      disabled={isKept || isRequested || isBusy}
                      aria-pressed={isKept}
                      className={cn(
                        "h-7 flex-none rounded-full px-2.5 text-[11.5px] font-semibold transition-colors",
                        isKept || isRequested
                          ? "text-dim"
                          : "text-accent hover:bg-accent-5",
                      )}
                    >
                      {isBusy
                        ? "..."
                        : isKept
                          ? "Following"
                          : isRequested
                            ? "Asked"
                            : "Follow"}
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        ) : null}
      </div>
    </aside>
  );
}

function SectionHead({
  id,
  title,
  action,
  onAction,
  className,
}: {
  id?: string;
  title: string;
  action?: string;
  onAction?: () => void;
  className?: string;
}) {
  return (
    <div className={cn("flex items-baseline justify-between pb-1", className)}>
      <h2 id={id} className="text-[14px] font-semibold tracking-[-0.01em]">
        {title}
      </h2>
      {action ? (
        <button
          type="button"
          onClick={onAction}
          className="-me-2 rounded-full px-2 py-1 text-[12.5px] font-semibold text-accent transition-colors hover:bg-[var(--accent-soft)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        >
          {action}
        </button>
      ) : null}
    </div>
  );
}

/**
 * A small filled capsule with an icon and a number on it — `_Pill` in
 * `screens/drops.dart`.
 *
 * 62% of the theme's solid ink, which is the same dark in every theme, because
 * the pill sits over a picture and a white-on-white pill would vanish on the
 * pale ones. `--solid` is that ink; `--ink` is the *text* colour and flips.
 */
function Pill({ icon, text }: { icon: ReactNode; text: string }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-[color-mix(in_srgb,var(--solid)_62%,transparent)] px-2 py-0.5 text-[11px] font-semibold leading-[15px] tabular-nums text-white">
      {icon}
      {text}
    </span>
  );
}

function VibeCard({ vibe, onOpen }: { vibe: Drop; onOpen: () => void }) {
  const firstName = (vibe.author.name || vibe.author.username || "").split(
    " ",
  )[0];
  const still = vibe.asset?.thumbnail_url ?? null;
  const others = Number(vibe.collab?.count ?? 0);

  return (
    <button
      type="button"
      onClick={onOpen}
      className="group w-[110px] shrink-0 snap-start rounded-[10px] text-start focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
      aria-label={`${vibe.author.name || vibe.author.username}'s Vibe, ${count(vibe.views ?? 0)} views`}
      title={`${vibe.author.name || vibe.author.username}'s Vibe, ${count(vibe.views ?? 0)} views`}
    >
      <span className="relative block h-[168px] w-[110px] overflow-hidden rounded-[10px] bg-[color-mix(in_srgb,var(--accent)_10%,var(--card))] ring-1 ring-[color-mix(in_srgb,var(--ink)_8%,transparent)] transition duration-200 group-hover:ring-[color-mix(in_srgb,var(--ink)_18%,transparent)] group-focus-visible:ring-2 group-focus-visible:ring-accent">
        <SensitiveVeil
          sensitive={Boolean(vibe.sensitive)}
          openable={Boolean(vibe.openable)}
          cover={vibe.asset ?? null}
          note={vibe.mine ? "Yours. Everybody else sees it covered." : null}
        >
          {still ? (
            <AuthedImage
              src={still}
              alt={`${firstName}'s Vibe`}
              className="block size-full transition duration-200 group-hover:scale-[1.02]"
            />
          ) : vibe.asset?.content_url ? (
            // The clip is on the server and the phone cut no poster: a blank to
            // wait on, never the tombstone.
            <span className="block size-full" />
          ) : (
            <span className="flex size-full items-center justify-center p-2 text-center text-[10.5px] font-semibold text-dim">
              {tr("It is gone")}
            </span>
          )}
        </SensitiveVeil>

        <span className="absolute start-1.5 top-1.5 block size-9 rounded-full bg-card shadow-[0_0_8px_rgb(8_8_12_/_0.22)] ring-1 ring-[color-mix(in_srgb,var(--ink)_10%,transparent)]">
          <Avatar user={vibe.author} size={36} className="p-[3px]" />
        </span>
        <span className="absolute bottom-1.5 start-1.5">
          <Pill
            icon={<Play className="size-3 fill-current" aria-hidden />}
            text={count(vibe.views ?? 0)}
          />
        </span>
        {/* The other names, as a count and nothing more: a name on the same line
            would be an ellipsis. The word for it is on the card this opens. */}
        {others > 1 ? (
          <span className="absolute bottom-1.5 end-1.5">
            <Pill
              icon={<Users className="size-3" aria-hidden />}
              text={count(others)}
            />
          </span>
        ) : null}
      </span>
      <span className="mt-1 flex w-[112px] items-center gap-1">
        <span className="truncate text-[12.5px] font-semibold text-ink">
          {firstName}
        </span>
        {vibe.author.verified ? <VerifiedTick size={12} /> : null}
      </span>
    </button>
  );
}

function CreateRow({
  icon,
  label,
  line,
  onClick,
}: {
  icon: ReactNode;
  label: string;
  line: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex w-full items-center gap-3 rounded-[12px] px-3 py-2.5 text-left transition-colors hover:bg-[color-mix(in_srgb,var(--ink)_5%,transparent)]"
    >
      <span className="flex size-8 shrink-0 items-center justify-center text-dim">
        {icon}
      </span>
      <span className="min-w-0">
        <span className="block text-[14px] font-semibold leading-5">
          {label}
        </span>
        <span className="block text-[12px] leading-4 text-dim">{line}</span>
      </span>
    </button>
  );
}

/** One row of the feed: an ordinary card or a repost wrapping its original. */
function FeedRow({
  item,
  onOpen,
  onRemoved,
}: {
  item: FeedEntry;
  onOpen: (drop: Drop) => void;
  onRemoved: (id: string) => void;
}) {
  if (isRepostEntry(item)) {
    const original = item.original;
    return (
      <RepostCard
        entry={item}
        onOpen={dropIsClip(original) ? () => onOpen(original) : undefined}
        onRemoved={onRemoved}
      />
    );
  }
  return (
    <DropCard
      drop={item}
      onOpen={dropIsClip(item) ? () => onOpen(item) : undefined}
      onRemoved={onRemoved}
    />
  );
}

export function DropsPage() {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const wide = useWideScreen();
  const { user } = useAuth();
  const { toast } = useToast();
  const [params, setParams] = useSearchParams();
  const [createOpen, setCreateOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [vibeIndex, setVibeIndex] = useState<number | null>(null);
  const composing = params.get("compose") === "1";
  const modeParam = params.get("mode");
  const composerMode: ComposerMode =
    modeParam === "vibe" ||
    modeParam === "poll" ||
    modeParam === "note" ||
    modeParam === "sound" ||
    modeParam === "video"
      ? modeParam
      : "drop";

  useEffect(() => {
    setSoundMuted(false);
  }, []);

  // Both shelves' options live in `features/drops/feedQueries.ts` because this
  // page is not their only reader: the prefetcher warms them by the same
  // object. Stated here as well, they disagreed — see that file.
  const feed = useInfiniteQuery(dropsFeedQuery);

  const vibes = useInfiniteQuery(dropsVibesQuery);
  const vibeRows = useMemo<Drop[]>(() => {
    // A hand dealt twice is one clip, not two tiles with the same key. The
    // server deals one shelf the first time and the walk asks for hands after
    // that, so a clip can arrive in two of them — the app's `_fillMore` drops
    // the second copy for the same reason.
    const seen = new Set<string>();
    return (vibes.data?.pages ?? [])
      .flatMap((page) => page.results)
      .filter((row): row is Drop => {
        // Repost entries ride in the same results list behind `reposts=1`;
        // the walk is a shelf of clips, so an entry's original is left to
        // the Drops feed / profile Reposts tab where a repost header can draw.
        if (isRepostEntry(row)) return false;
        if (seen.has(row.id)) return false;
        seen.add(row.id);
        return true;
      });
  }, [vibes.data]);

  /**
   * The salt the rail's order and the weave are drawn from.
   *
   * Drawn once per opening of the page, which is the app's promise kept to the
   * letter it can keep here: the shelf is a *shuffled* order — see
   * `shelfOrder` — so that the strip above the feed is not a second telling of
   * the same order as the top of the page under it, and the order has to hold
   * still while the page is open, because a card that moves as it is tapped is
   * a card tapped wrongly. The app draws a fresh salt on every deal of the
   * shelf; a browser cannot tell "a fresh deal" from "the same page re-read
   * after a heart landed", and re-dealing on the second would be exactly the
   * card that moves under the thumb.
   */
  const [salt] = useState(() => Math.floor(Math.random() * 0x80000000));

  /** The shelf in its own order — the rail and the weave are both read from it. */
  const shelf = useMemo(() => shelfOrder(vibeRows, salt), [vibeRows, salt]);
  const vibeParam = params.get("vibe");
  /** Where a clip stands in the walk, which is the shelf's own order. */
  const vibeAt = (id: unknown) =>
    shelf.findIndex((vibe) => String(vibe.id) === String(id));

  /**
   * A clip the walk was opened on that the shelf has never held.
   *
   * A plain video in the feed is not a Vibe, so it is not on the shelf — and the
   * app does not open it on a page of its own either (that was the report of
   * 2026-10-19: *"agar drop sirf single video hai to click karne pe single
   * screen pe ja raha, hata kar vibe pe play hona chahiye"*). It is handed to
   * the walk's own head instead: see [walk].
   */
  const [walkLead, setWalkLead] = useState<Drop | null>(null);

  /**
   * What the walk walks: the shelf, in its own order, with a lead in front of
   * it when the clip that was pressed is not one of the shelf's own.
   *
   * The app's `Drops.it.carry(one)`: *"a single video pressed in the feed is not
   * on the shelf — it is not a Vibe — and a walk handed `[it, ...shelf]` is one
   * this screen may not lengthen"*, so the phone gives it to the store's tail
   * and opens on it. Here the lead sits at the head of the list the walk is
   * handed, which is the same promise kept one simpler way: the clip under the
   * thumb is where the walk opens, the shelf is a swipe from it, and the hand
   * the walk asks for at the end is asked for by the page as it always was —
   * `onNeedMore` — so the walk still does not run out.
   */
  const walk = useMemo(() => walkOf(shelf, walkLead), [shelf, walkLead]);

  /**
   * Open the walk on a clip — a tile on the strip, a card in the feed, or a
   * plain video a card is playing.
   *
   * A clip the shelf no longer holds is not opened at nought: the walk would
   * then start on somebody else's clip, which is a different thing from the one
   * that was pressed. It is carried in front of the shelf instead. See [walk].
   */
  function openVibe(one: Drop) {
    const at = vibeAt(one.id);
    if (at >= 0) {
      setWalkLead(null);
      setVibeIndex(at);
      return;
    }
    setWalkLead(one);
    setVibeIndex(0);
  }
  // A card's ⋮ offers Update on its own author's post, and the app opens its
  // composer in edit mode with that post loaded. Here the post is already in
  // hand — it is the card that was tapped — so the modal takes it directly and
  // only a deep link has to read one.
  const editId = params.get("edit");

  const carried = useRef<string | null>(null);
  useEffect(() => {
    if (!vibeParam) return;
    const index = shelf.findIndex((vibe) => String(vibe.id) === vibeParam);
    if (index >= 0) {
      setVibeIndex(index);
      return;
    }
    if (vibes.isLoading || carried.current === vibeParam) return;
    carried.current = vibeParam;
    void dropsService
      .detail<{ vibe?: Drop; drop?: Drop }>("drops/vibes", vibeParam)
      .then((answer) => {
        const one = answer.vibe ?? answer.drop;
        if (!one) return;
        setWalkLead(one);
        setVibeIndex(0);
      })
      .catch(() => {
        toast({ title: tr("That is not there any more."), tone: "error" });
      });
  }, [vibeParam, shelf, vibes.isLoading, toast]);

  function closeVibe() {
    setVibeIndex(null);
    // The lead goes with it. A clip carried in front of the shelf belongs to the
    // walk it was carried into, not to the page: opening the strip's own first
    // tile afterwards has to open on that tile rather than on the video somebody
    // pressed ten minutes ago. See [walk].
    setWalkLead(null);
    setParams(
      (current) => {
        const copy = new URLSearchParams(current);
        copy.delete("vibe");
        return copy;
      },
      { replace: true },
    );
  }

  const drops = useMemo<FeedEntry[]>(
    () => collectFeedEntries(feed.data?.pages ?? []),
    [feed.data],
  );

  // An empty first page is two answers and the server says which: a corpus
  // with nothing in it, or a corpus this reader has finished. The app draws
  // "Nothing here yet" for the first and "You've seen the whole feed" for the
  // second, and a page that said the first over the second is telling somebody
  // nobody posts rather than that they have read everything.
  const caughtUp = feed.data?.pages?.[0]?.caught_up === true;

  /**
   * How many of this page's cards the server says should be clips.
   *
   * Read off the page rather than asked for on its own: the number is a
   * property of this reader and changes with them, and a second request for a
   * float would be a request on the hot path for something the feed's own
   * answer can carry in four bytes. The fallback is the app's — the share a
   * reader with no history is shown — and it stands only until a page arrives
   * carrying one.
   */
  const share = feed.data?.pages?.[0]?.vibe_share ?? FEED_VIBE_SHARE_FALLBACK;

  // An exhausted feed is not a sentence about having read everything: it is
  // wherever the shelf is still holding past the rail. See `filledWithVibes`.
  const filling = caughtUp && !drops.length;
  const filled = useMemo(
    () => (filling ? filledWithVibes(shelf) : []),
    [filling, shelf],
  );

  /**
   * The feed as it is drawn: the drops the server dealt, with clips woven in.
   *
   * The app's `Drops.mixed`, and the same arithmetic — see `features/drops/
   * mix.ts`, which is that file carried over whole. It is a *view*: `drops`
   * stays the server's own page in the server's own order, because the next
   * page's cursor counts on it.
   */
  const woven = useMemo(
    () =>
      filled.length ? filled : mixedFeed({ drops, vibes: shelf, share, salt }),
    [filled, drops, shelf, share, salt],
  );

  /**
   * The rail: the shelf, less the clips the feed is drawing at its head.
   *
   * The rule and the one place it is read narrower than the app reads it are in
   * `railClips`, beside the owner's own report of what the app's reading did
   * here — *"for you ke upar jo vibes ka section tha wo bhi hat gya hai, please
   * use rakhiye"* (2026-11-06) — because it is arithmetic over two lists and it
   * is worth testing as such. See `mix.test.ts`.
   */
  const rail = useMemo(
    () => railClips({ shelf, woven, filling }),
    [filling, shelf, woven],
  );

  const around = useMemo<Around[]>(() => {
    const freshest = new Map<string, Drop>();
    for (const drop of drops) {
      if (isRepostEntry(drop)) continue;
      if (!drop.author.online) continue;
      const id = String(drop.author.id);
      const held = freshest.get(id);
      if (!held || Date.parse(drop.created_at) > Date.parse(held.created_at)) {
        freshest.set(id, drop);
      }
    }
    return [...freshest.values()]
      .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at))
      .slice(0, 4)
      .map((drop) => ({
        person: drop.author,
        what: whatTheyDid(drop),
      }));
  }, [drops]);

  const account = user?.username ?? "";
  const [memory, setMemory] = useState(() => loadSuggestState(account));
  useEffect(() => {
    setMemory(loadSuggestState(account));
  }, [account]);
  const [suggestSeed] = useState(() => Math.floor(Math.random() * 0x80000000));
  const [closedShelves, setClosedShelves] = useState<Set<string>>(new Set());

  const spots = useMemo(
    () =>
      suggestShelfSpots(woven.length, {
        seed: suggestSeed,
        lastKind: memory.lastKind,
        dismissed: memory.dismissedKinds,
      }),
    [woven.length, suggestSeed, memory],
  );

  const feedRows = useMemo(() => {
    const byAfter = new Map<number, SuggestSpot[]>();
    for (const spot of spots) {
      const key = `${spot.after}-${spot.kind}`;
      if (closedShelves.has(key)) continue;
      byAfter.set(spot.after, [...(byAfter.get(spot.after) ?? []), spot]);
    }
    const out: Array<{ drop: FeedEntry } | { spot: SuggestSpot }> = [];
    woven.forEach((drop, index) => {
      out.push({ drop });
      for (const spot of byAfter.get(index + 1) ?? []) out.push({ spot });
    });
    return out;
  }, [woven, spots, closedShelves]);

  function dropShelf(spot: SuggestSpot) {
    setClosedShelves((current) =>
      new Set(current).add(`${spot.after}-${spot.kind}`),
    );
  }

  function closeShelf(spot: SuggestSpot) {
    dropShelf(spot);
    if (account) dismissKind(account, spot.kind);
    setMemory(loadSuggestState(account));
  }

  /**
   * The next page, asked for as the foot of the feed comes into view.
   *
   * The app's `Drops._more` fetches when the scroll is 400 points from the
   * bottom; a sentinel with the same job says the same thing in a browser, and
   * the wider margin is there because a feed is read by flicking — the page is
   * wanted before the thumb reaches the end of the one in hand, not after.
   *
   * This replaced a "Load more" button. The button was honest and it was not
   * the app: a feed does not stop to ask, and a reader who has to press for
   * every page is a reader who sees ten drops and leaves.
   */
  const foot = useRef<HTMLDivElement | null>(null);
  // Which shelf the foot is asking. A feed with nothing left in it is drawn
  // from the shelf's own tail — see `filledWithVibes` — and the thing the foot
  // wants then is the next hand of clips, not a page of drops that has already
  // been read to its end.
  const more = filling ? vibes : feed;
  const { hasNextPage, isFetchingNextPage, fetchNextPage } = more;
  const fed = useRef(0);
  useEffect(() => {
    const node = foot.current;
    if (!node || !hasNextPage || isFetchingNextPage) return;
    // How far above the fold the foot starts asking. Two thousand pixels is
    // roughly three cards of lead: the first byte from this server takes
    // hundreds of milliseconds, so a margin measured in one screen arrived with
    // the reader already at the foot — and the foot is where the spinner was.
    const near = () => node.getBoundingClientRect().top - window.innerHeight < 2000;
    const ask = () => {
      if (near()) void fetchNextPage();
    };
    // The phone asks from its scroll listener and nowhere else, which is what
    // keeps a page that deals nothing new from becoming an endless round of
    // requests: the reader has to keep pushing for the next one. A list that
    // grew since the last ask gets one for free, so the first screen never
    // waits on a thumb.
    if (woven.length > fed.current) {
      fed.current = woven.length;
      ask();
    }
    document.addEventListener("scroll", ask, { capture: true, passive: true });
    return () => document.removeEventListener("scroll", ask, { capture: true });
  }, [hasNextPage, isFetchingNextPage, fetchNextPage, woven.length]);

  /**
   * A card is gone from this page — hidden, or taken down by its author.
   *
   * Taken out of the pages in hand rather than re-asked for. Invalidating
   * `["drops"]` re-fetched every page the reader had scrolled to — ten of them
   * after ten screens — to learn that one card is gone. The server has already
   * been told by the menu that hid it; the page just stops drawing it.
   *
   * *Both* shelves are swept, because one clip can be a card in the feed and a
   * tile on the strip above it: a sweep that reached only the feed would leave
   * the tile drawing a clip the reader has just taken down, and a sweep that
   * reached only the shelf would leave the card.
   */
  function forget(id: string) {
    const sweep = (
      old: InfiniteData<Page<FeedEntry>, string | undefined> | undefined,
    ) =>
      old
        ? {
            ...old,
            pages: old.pages.map((page) => ({
              ...page,
              results: page.results.filter((row) =>
                isRepostEntry(row)
                  ? String(row.original.id) !== id
                  : String(row.id) !== id,
              ),
            })),
          }
        : old;
    queryClient.setQueryData<InfiniteData<Page<FeedEntry>, string | undefined>>(
      dropsFeedQuery.queryKey,
      sweep,
    );
    queryClient.setQueryData<InfiniteData<Page<FeedEntry>, string | undefined>>(
      dropsVibesQuery.queryKey,
      sweep,
    );
  }

  function openComposer(mode: ComposerMode = "drop") {
    setParams((current) => {
      const copy = new URLSearchParams(current);
      copy.set("compose", "1");
      if (mode === "drop") copy.delete("mode");
      else copy.set("mode", mode);
      return copy;
    });
  }

  function closeComposer() {
    setParams((current) => {
      const copy = new URLSearchParams(current);
      copy.delete("compose");
      copy.delete("mode");
      return copy;
    });
  }

  return (
    <div className="pb-[calc(88px+env(safe-area-inset-bottom,0px))] md:pb-28">
      <PageHeader
        title={tr("Drops")}
        subtitle="The room you keep"
        width="max-w-[1240px] md:ps-[50px]"
        actions={
          <>
            <Link
              to="/alerts"
              className="inline-flex size-10 flex-none items-center justify-center rounded-full text-dim transition-colors hover:bg-ink-6 hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              aria-label={tr("Notices")}
              title={tr("Notices")}
            >
              <Bell className="size-5" />
            </Link>
            <Button
              size="sm"
              icon={<Plus className="size-5" />}
              onClick={() => setCreateOpen(true)}
              className="min-h-9"
              aria-haspopup="dialog"
            >
              {tr("Create")}
            </Button>
            <button
              type="button"
              onClick={() => setMenuOpen(true)}
              className="inline-flex size-10 flex-none items-center justify-center rounded-full text-dim transition-colors hover:bg-ink-6 hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
              aria-label={tr("More")}
              title={tr("More")}
            >
              <MoreVertical className="size-5" />
            </button>
          </>
        }
      />

      <div className="mx-auto w-full max-w-[1240px] px-4 md:px-7 xl:max-w-none xl:px-0">
        <div className="flex justify-center pt-1 xl:grid xl:grid-cols-[1fr_minmax(0,540px)_1fr_300px_1fr]">
          <div className="min-w-0 w-full max-w-[430px] xl:col-start-2 xl:max-w-[540px]">
            {rail.length ? (
              <section aria-labelledby="drops-vibe-heading" className="mb-2">
                <SectionHead
                  id="drops-vibe-heading"
                  title={tr("Vibes")}
                  action={rail[0] ? "See all" : undefined}
                  onAction={rail[0] ? () => openVibe(rail[0]) : undefined}
                />
                <div className="no-scrollbar -mx-1 flex snap-x snap-mandatory scroll-px-1 gap-2 overflow-x-auto px-1 pb-1">
                  {rail.map((vibe) => (
                    <VibeCard
                      key={vibe.id}
                      vibe={vibe}
                      onOpen={() => openVibe(vibe)}
                    />
                  ))}
                </div>
              </section>
            ) : null}

            <section aria-labelledby="drops-for-you-heading">
              <SectionHead
                id="drops-for-you-heading"
                title=""
                className={cn(rail.length && "border-t border-line pt-2")}
              />
              {feed.isLoading ? (
                <div className="space-y-4" aria-hidden>
                  {[0, 1, 2].map((row) => (
                    <div key={row} className="space-y-3 py-2">
                      <div className="flex items-center gap-3">
                        <div className="relative size-10 overflow-hidden rounded-full bg-line-58 after:absolute after:inset-0 after:-translate-x-full after:animate-shimmer after:bg-skeleton after:content-['']" />
                        <div className="flex-1 space-y-2">
                          <div className="relative h-3 w-32 overflow-hidden rounded-full bg-line-58 after:absolute after:inset-0 after:-translate-x-full after:animate-shimmer after:bg-skeleton after:content-['']" />
                          <div className="relative h-2.5 w-24 overflow-hidden rounded-full bg-line-58 after:absolute after:inset-0 after:-translate-x-full after:animate-shimmer after:bg-skeleton after:content-['']" />
                        </div>
                      </div>
                      <div className="space-y-2">
                        <div className="relative h-3 w-full overflow-hidden rounded-full bg-line-58 after:absolute after:inset-0 after:-translate-x-full after:animate-shimmer after:bg-skeleton after:content-['']" />
                        <div className="relative h-3 w-3/4 overflow-hidden rounded-full bg-line-58 after:absolute after:inset-0 after:-translate-x-full after:animate-shimmer after:bg-skeleton after:content-['']" />
                      </div>
                      <div className="relative mt-3 aspect-[4/3] w-full overflow-hidden rounded-[16px] bg-line-58 after:absolute after:inset-0 after:-translate-x-full after:animate-shimmer after:bg-skeleton after:content-['']" />
                    </div>
                  ))}
                </div>
              ) : feed.isError ? (
                <ErrorState
                  error={feed.error}
                  onRetry={() => void feed.refetch()}
                />
              ) : woven.length === 0 ? (
                <EmptyState
                  title={
                    caughtUp ? "You've seen the whole feed" : "Nothing here yet"
                  }
                  body={
                    caughtUp
                      ? "New drops land here as people post them. Pull it up again later."
                      : "Drops from people you follow turn up here."
                  }
                  action={
                    <div className="flex gap-2">
                      <Button onClick={() => navigate("/search")}>
                        {tr("Find people")}                      </Button>
                      <Button
                        variant="secondary"
                        icon={<Plus className="size-4" />}
                        onClick={() => openComposer("drop")}
                      >
                        {tr("Post something")}
                      </Button>
                    </div>
                  }
                />
              ) : (
                <div>
                  {feedRows.map((row) =>
                    "spot" in row ? (
                      <SuggestShelf
                        key={`shelf-${row.spot.after}-${row.spot.kind}`}
                        kind={row.spot.kind}
                        onShown={(kind) => {
                          rememberShown(account, kind);
                        }}
                        onClose={() => closeShelf(row.spot)}
                        onEmpty={() => dropShelf(row.spot)}
                      />
                    ) : (
                      <div key={feedEntryKey(row.drop)} className="feed-item">
                        <FeedRow
                          item={row.drop}
                          onOpen={openVibe}
                          onRemoved={forget}
                        />
                      </div>
                    ),
                  )}
                  {filling ? (
                    vibes.hasNextPage ? (
                      <div ref={foot} className="flex justify-center py-6">
                        {vibes.isFetchingNextPage ? (
                          <span
                            className="size-5 animate-spin rounded-full border-2 border-accent border-t-transparent"
                            aria-label={tr("Loading more clips")}
                          />
                        ) : null}
                      </div>
                    ) : (
                      <p className="py-6 text-center text-[12px] text-dim">
                        {tr("That is everything for now")}
                      </p>
                    )
                  ) : feed.hasNextPage ? (
                    <div ref={foot} className="flex justify-center py-6">
                      {feed.isFetchingNextPage ? (
                        <span
                          className="size-5 animate-spin rounded-full border-2 border-accent border-t-transparent"
                          aria-label={tr("Loading more drops")}
                        />
                      ) : null}
                    </div>
                  ) : (
                    <p className="py-6 text-center text-[12px] text-dim">
                      {tr("You have seen the whole feed")}
                    </p>
                  )}
                </div>
              )}
            </section>
          </div>
          {wide ? <Aside people={around} /> : null}
        </div>
      </div>

      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title={tr("Create")}
        description="Put something up."
        size="sm"
      >
        <div className="space-y-1 p-2">
          <CreateRow
            icon={<ImagePlus className="size-4" />}
            label="Drop"
            line="A run of pictures"
            onClick={() => {
              setCreateOpen(false);
              openComposer("drop");
            }}
          />
          <CreateRow
            icon={<StickyNote className="size-4" />}
            label="Note"
            line="Words only"
            onClick={() => {
              setCreateOpen(false);
              openComposer("note");
            }}
          />
          <CreateRow
            icon={<Clapperboard className="size-4" />}
            label="Vibe"
            line="Short video"
            onClick={() => {
              setCreateOpen(false);
              openComposer("vibe");
            }}
          />
          <CreateRow
            icon={<Video className="size-4" />}
            label="Flick"
            line="Goes to the Flicks tab"
            onClick={() => {
              setCreateOpen(false);
              openComposer("video");
            }}
          />
          <CreateRow
            icon={<Music2 className="size-4" />}
            label="Sound"
            line="A recording"
            onClick={() => {
              setCreateOpen(false);
              openComposer("sound");
            }}
          />
          <CreateRow
            icon={<BarChart3 className="size-4" />}
            label="Poll"
            line="A question"
            onClick={() => {
              setCreateOpen(false);
              openComposer("poll");
            }}
          />
          <CreateRow
            icon={<Sparkles className="size-4" />}
            label="Moment"
            line="Up for a day"
            onClick={() => {
              setCreateOpen(false);
              navigate("/moments?compose=1");
            }}
          />
        </div>
      </Modal>

      <Modal
        open={menuOpen}
        onClose={() => setMenuOpen(false)}
        title={tr("More")}
        size="sm"
      >
        <div className="pb-2">
          <SheetRow
            icon={<BellOff className="size-[18px]" />}
            label="Muted accounts"
            line="Their posts stay out of your feed until you unmute them."
            onClick={() => {
              setMenuOpen(false);
              navigate("/drops/muted");
            }}
          />
        </div>
      </Modal>

      <EditDrop
        // Both shelves, because a post's Update row is reachable from a card of
        // either kind and a clip is not in the feed's own pages.
        drop={
          editId
            ? (drops.find(
                (row): row is Drop =>
                  !isRepostEntry(row) && String(row.id) === editId,
              ) ??
              shelf.find((row) => String(row.id) === editId) ??
              null)
            : null
        }
        dropId={editId ?? undefined}
        open={Boolean(editId)}
        onClose={() => {
          setParams(
            (current) => {
              const copy = new URLSearchParams(current);
              copy.delete("edit");
              return copy;
            },
            { replace: true },
          );
        }}
        onSaved={() => {
          void queryClient.invalidateQueries({ queryKey: ["drops"] });
          void queryClient.invalidateQueries({ queryKey: ["drop"] });
        }}
      />

      <DropComposer
        open={composing}
        mode={composerMode}
        onClose={closeComposer}
        onCreated={() => {
          void queryClient.invalidateQueries({ queryKey: ["drops"] });
          if (composerMode === "video") {
            void queryClient.invalidateQueries({ queryKey: ["videos"] });
            navigate("/videos");
          }
        }}
      />

      {vibeIndex !== null && walk.length ? (
        <VibeViewer
          // `walk` and not `shelf`: a plain video pressed in the feed is not a
          // Vibe, so it is in front of the shelf rather than on it — and opening
          // it is what the owner reported missing on 2026-11-06. See [walk].
          vibes={walk}
          index={Math.min(vibeIndex, walk.length - 1)}
          onIndex={setVibeIndex}
          onClose={closeVibe}
          // A thumb nearing the end of the hand it was dealt asks for the next
          // one, which is `Drops.vibeBatch` in the app: the walk never runs out
          // while the shelf has more.
          onNeedMore={() => {
            if (vibes.hasNextPage && !vibes.isFetchingNextPage)
              void vibes.fetchNextPage();
          }}
          // The bar's camera: the reel is where a clip is watched, so it is
          // also one of the two ways another one is put up.
          onRecord={() => {
            closeVibe();
            openComposer("vibe");
          }}
        />
      ) : null}
    </div>
  );
}
