import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import {
  AudioLines,
  BarChart3,
  Clock3,
  Heart,
  ImageIcon,
  LayoutGrid,
  ListMusic,
  MessageCircle,
  Pin,
  Play,
  Repeat2,
  Store,
  Type,
} from "lucide-react";
import { AuthedImage } from "@/components/media/Media";
import { apiPathFrom } from "@/config/urls";
import { dropsService } from "@/services/drops.service";
import { ShowcaseShelf } from "@/features/showcase/ShowcaseShelf";
import { RepostCard } from "@/features/drops/RepostCard";
import {
  repostShelfKey,
  repostShelfNext,
  repostShelfRows,
} from "./reposts";
import { ApiError, errorMessage } from "@/utils/errors";
import { cn } from "@/utils/cn";
import { count } from "@/utils/format";
import { usePreferences } from "@/hooks/usePreferences";
import type { Drop, Page, RepostPage } from "@/types/api";

/**
 * A profile's posts, under one row of three tabs.
 *
 * Ported from `ProfileShelf` in `app/lib/screens/drop_grid.dart`. A profile is
 * the one page where somebody is looking at *one person's* posts, so they are
 * laid side by side as tabs rather than stacked down the page.
 *
 * The Drops and the Audios come out of one answer — the drops shelf, split by
 * whether a drop is a sound — so a private account's wall is drawn once, over
 * all three tabs. The Vibes are their own table and their own ask, made in
 * parallel with the drops rather than on the first tap: the app asked
 * sequentially until 2026-10-23, which is the spinner the owner reported
 * (*"profile page me drops vibes audios sab bhot time leta hai load hone me"*).
 *
 * Memories are *not* one of these tabs. The owner asked on 2026-09-28 to keep
 * that shelf where it always was — its own strip up the page above this row.
 *
 * A tap on a tile goes to the drop's own page, which is what the web has where
 * the app pushes a feed of one person's posts opened at the one touched. The
 * grid is a way to find a thing rather than a way to read it, and the drop page
 * is where it is read.
 */

/** What a person's drops answer carries besides the page. See `drops.services.gate`. */
interface ShelfGate {
  view?: boolean;
  mode?: string;
  title?: string;
  text?: string;
}

interface ShelfPage extends Page<Drop> {
  gate?: ShelfGate;
  can_post?: boolean;
}

/**
 * The mark a sound's square wears, by the kind it was filed under.
 *
 * The app's `soundMark` in two answers: a set of tracks or a spoken form is a
 * queue, everything else is a level. A set of tracks is not the same thing as
 * one track, and the square is the only place that can be said before opening.
 */
function SoundMark({ kind, className }: { kind?: string | null; className?: string }) {
  const spoken = [
    "podcast",
    "audiobook",
    "interview",
    "comedy",
    "news",
    "story",
    "devotional",
    "sports",
    "education",
  ];
  const Icon = spoken.includes(String(kind ?? "")) ? ListMusic : AudioLines;
  return <Icon className={className} aria-hidden />;
}

/** A sound's name: its own title, else its words, else the app's word for one. */
function soundName(drop: Drop, audioWord: string): string {
  const named = String(drop.title ?? "").trim();
  if (named) return named;
  const caption = String(drop.body ?? "").trim();
  if (caption) return caption;
  return audioWord;
}

/** Whether a drop is a sound. `Drop.isSound` — the kind, and not the mime. */
function isSound(drop: Drop): boolean {
  return drop.kind === "audio";
}

/** What the square draws: a sound's cover, else the asset's own still. */
function stillOf(drop: Drop): string | null {
  if (isSound(drop)) {
    return drop.cover?.thumbnail_url || drop.cover?.content_url || null;
  }
  return drop.asset?.thumbnail_url || drop.asset?.content_url || null;
}

/**
 * Where a tile goes.
 *
 * A Vibe is a row in its own table and has no drop page �?" `/drops/{id}/`
 * would 404 on it. It opens in the Vibes walk where it plays, which is the
 * same door every other list of clips uses; a drop opens on its own page.
 */
function dropTo(drop: Drop): string {
  const handle = String(drop.author?.username ?? "").trim();
  if (drop.kind === "vibe") {
    if (handle) {
      return `/profile/${encodeURIComponent(handle)}/vibes?at=${encodeURIComponent(String(drop.id))}`;
    }
    return `/drops?vibe=${encodeURIComponent(drop.id)}`;
  }
  if (!handle) return `/drops/${drop.id}`;
  const tab = isSound(drop) ? "audios" : "drops";
  return `/profile/${encodeURIComponent(handle)}/posts?tab=${tab}&at=${encodeURIComponent(String(drop.id))}`;
}

/**
 * Where a pinned tile goes: the post's own page, not the feed.
 *
 * The app's `openPost`, which is what the pinned strip is drawn with — one post
 * on the page a profile's own tiles open, a Vibe where a Vibe is played. The
 * strip is one post somebody chose to put on top, so a press opens that post
 * rather than a walk through the shelf it sits above.
 */
function postTo(drop: Drop): string {
  if (drop.kind === "vibe") return vibeTo(drop);
  return `/drops/${drop.id}`;
}

/**
 * Where a tile in the Vibes tab goes: that person's own walk, opened on the
 * clip that was touched.
 *
 * The app's `_openVibe` — `VibesScreen(vibes: _vibes, start: id, solo: true)`. A
 * walk of the shelf's own, so it plays exactly these clips and opens on the one
 * pressed; the key is the author's so a plain video on the tab lands here too.
 */
function vibeTo(drop: Drop): string {
  const handle = String(drop.author?.username ?? "").trim();
  if (handle) {
    return `/profile/${encodeURIComponent(handle)}/vibes?at=${encodeURIComponent(String(drop.id))}`;
  }
  return `/drops?vibe=${encodeURIComponent(String(drop.id))}`;
}

/**
 * One square in the grid.
 *
 * The grid is a mosaic: five columns on a wide screen, dense flow, a repeating
 * set of spans so the wall reads as a wall rather than a table. A tile is the
 * media under a dark foot, the media-kind mark in its top corner, and the two
 * counts under the words — the shape the reference's post grid draws.
 */
const MOSAIC =
  "grid grid-flow-dense grid-cols-2 gap-1.5 auto-rows-[140px] md:grid-cols-3 sm:gap-2 sm:auto-rows-[170px] lg:grid-cols-5";

const CELL_SPANS = [
  "",
  "",
  "row-span-2",
  "",
  "",
  "lg:col-span-2",
  "row-span-2",
  "",
  "row-span-2",
  "",
  "",
];

const STAGGERED = ["h-[160px]", "h-[200px]", "h-[240px]", "h-[280px]"];

function cellSpan(index: number): string {
  return CELL_SPANS[index % CELL_SPANS.length];
}

function stagger(id: string): string {
  let hash = 0;
  for (let i = 0; i < id.length; i += 1) {
    hash = (hash * 31 + id.charCodeAt(i)) | 0;
  }
  return STAGGERED[Math.abs(hash) % STAGGERED.length];
}

function clockOf(ms?: number | null): string | null {
  const total = Math.floor(Number(ms ?? 0) / 1000);
  if (!total) return null;
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
}

function mediaTitle(drop: Drop, t: (key: string) => string): string {
  const words = String(drop.body ?? "").trim();
  return (
    String(drop.title ?? "").trim() ||
    (isSound(drop) ? soundName(drop, t("Audio")) : words) ||
    t("A drop")
  );
}

export function Square({ drop, className }: { drop: Drop; className?: string }) {
  const { t } = usePreferences();
  const still = stillOf(drop);
  const sound = isSound(drop);
  const clip = drop.kind === "video" || drop.kind === "vibe";
  const title = mediaTitle(drop, t);
  const Mark = sound
    ? null
    : clip
      ? Play
      : drop.kind === "image"
        ? ImageIcon
        : drop.kind === "poll"
          ? BarChart3
          : Type;

  return (
    <Link
      to={dropTo(drop)}
      className={cn(
        "group relative overflow-hidden rounded-xl bg-[color-mix(in_srgb,var(--accent)_16%,var(--card))]",
        className,
      )}
    >
      {still ? (
        <AuthedImage
          src={still}
          alt=""
          className="absolute inset-0 h-full w-full"
          imgClassName="h-full w-full transition duration-500 group-hover:scale-[1.03]"
        />
      ) : (
        <span className="absolute inset-0 flex items-center justify-center bg-[linear-gradient(135deg,color-mix(in_srgb,var(--accent)_85%,#13131A),color-mix(in_srgb,var(--ink)_70%,#13131A))]">
          {sound ? (
            <SoundMark kind={drop.sound_kind} className="size-7 text-white" />
          ) : Mark ? (
            <Mark className="size-7 text-white/80" aria-hidden />
          ) : null}
        </span>
      )}

      <span className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/70 via-black/10 to-transparent" />

      <span className="absolute right-2 top-2 flex size-8 items-center justify-center rounded-full bg-black/45 text-white backdrop-blur">
        {sound ? (
          <SoundMark kind={drop.sound_kind} className="size-4" />
        ) : Mark ? (
          <Mark className="size-4" aria-hidden />
        ) : null}
      </span>

      <span className="absolute inset-x-0 bottom-0 p-3">
        {drop.kind !== "text" ? (
          <span className="line-clamp-2 max-h-10 overflow-hidden text-[13px] font-medium leading-[1.35] text-white/95">
            {title}
          </span>
        ) : null}
        <span className="mt-0.5 flex items-center gap-3 text-[11px] font-medium text-white/80">
          <span className="flex items-center gap-1">
            <Heart className="size-3.5" aria-hidden />
            {count(drop.likes)}
          </span>
          <span className="flex items-center gap-1">
            <MessageCircle className="size-3.5" aria-hidden />
            {count(drop.comments)}
          </span>
        </span>
      </span>
    </Link>
  );
}

/**
 * One clip in the Vibes wall: a staggered card, the play disc over the still,
 * the length in the corner and a play tag beside it.
 */
function VibeCard({ drop }: { drop: Drop }) {
  const still = stillOf(drop);
  const time = clockOf(drop.asset?.duration_ms);

  return (
    <Link
      to={vibeTo(drop)}
      className={cn(
        "group relative block break-inside-avoid overflow-hidden rounded-xl bg-black",
        stagger(String(drop.id)),
      )}
    >
      {still ? (
        <AuthedImage
          src={still}
          alt=""
          className="absolute inset-0 h-full w-full"
          imgClassName="h-full w-full transition duration-500 group-hover:scale-[1.03]"
        />
      ) : (
        <span className="absolute inset-0 flex items-center justify-center bg-[linear-gradient(135deg,#1F2937,#111827)]">
          <Play className="size-10 text-white/70" aria-hidden />
        </span>
      )}

      <span className="pointer-events-none absolute inset-0 bg-black/20 transition-colors duration-200 group-hover:bg-black/40" />

      <span className="absolute inset-0 flex items-center justify-center">
        <span className="flex size-12 items-center justify-center rounded-full bg-white/20 text-white backdrop-blur">
          <Play className="size-5 fill-current" aria-hidden />
        </span>
      </span>

      <span className="absolute left-2 top-2 flex items-center rounded-full bg-black/50 p-2 text-white">
        <Play className="size-3 fill-current" aria-hidden />
      </span>

      {time ? (
        <span className="absolute right-2 top-2 flex items-center gap-1 rounded-full bg-black/50 px-2 py-1 text-[10px] text-white">
          <Clock3 className="size-3" aria-hidden />
          {time}
        </span>
      ) : null}
    </Link>
  );
}

/** One sound in the Audios tab: its cover, its name, who put it up, how long. */
function AudioCard({ drop }: { drop: Drop }) {
  const { t } = usePreferences();
  const cover = stillOf(drop);
  const time = clockOf(drop.asset?.duration_ms);

  return (
    <Link
      to={dropTo(drop)}
      className="flex w-full items-center gap-3 rounded-lg border border-line bg-[color-mix(in_srgb,var(--ink)_4%,var(--card))] px-3 py-2 text-left transition-colors duration-150 hover:bg-card"
    >
      <span className="relative flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-[color-mix(in_srgb,var(--accent)_15%,var(--card))]">
        {cover ? (
          <AuthedImage
            src={cover}
            alt=""
            className="absolute inset-0 h-full w-full"
            imgClassName="h-full w-full"
          />
        ) : (
          <SoundMark kind={drop.sound_kind} className="size-6 text-accent" />
        )}
        <span className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/35 to-transparent" />
      </span>

      <span className="min-w-0 flex-1">
        <span className="block truncate text-[14px] font-semibold">
          {soundName(drop, t("Audio"))}
        </span>
        <span className="mt-0.5 block truncate text-[12px] text-dim">
          @{drop.author?.username ?? ""}
        </span>
      </span>

      {time ? (
        <span className="flex shrink-0 items-center gap-1 text-[12px] text-dim">
          <Clock3 className="size-3" aria-hidden />
          {time}
        </span>
      ) : null}
    </Link>
  );
}


function kindLabel(drop: Drop, t: (key: string) => string): string {
  if (isSound(drop)) return t("Audio");
  if (drop.kind === "video" || drop.kind === "vibe") return t("Vibe");
  if (drop.kind === "image") return t("Photo");
  if (drop.kind === "poll") return t("Poll");
  return t("Note");
}

export function PinnedStrip({
  username,
  className,
}: {
  username: string;
  className?: string;
}) {
  const { t } = usePreferences();
  const answer = useQuery({
    queryKey: ["pinned", username],
    queryFn: () => dropsService.pinned(username),
    enabled: Boolean(username),
    retry: false,
  });
  const pinned = answer.data?.pinned ?? [];
  if (!pinned.length) return null;

  return (
    <div className={className}>
      <div className="flex items-center gap-1.5 pb-2">
        <Pin className="size-4 text-accent" aria-hidden />
        <span className="text-[12.5px] font-semibold text-ink">
          {t("Pinned")}
        </span>
      </div>
      <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
        {pinned.map((drop) => (
          <PinnedTile key={String(drop.id)} drop={drop} />
        ))}
      </div>
    </div>
  );
}

function PinnedTile({ drop }: { drop: Drop }) {
  const { t } = usePreferences();
  const still = stillOf(drop);
  const sound = isSound(drop);
  const clip = drop.kind === "video" || drop.kind === "vibe";
  const words = String(drop.body ?? "").trim();
  const title =
    String(drop.title ?? "").trim() ||
    (sound ? soundName(drop, t("Audio")) : words) ||
    t("A drop");

  return (
    <Link
      to={postTo(drop)}
      state={drop.kind === "vibe" ? { vibe: drop } : undefined}
      className="flex min-w-0 flex-col"
    >
      <span className="relative block aspect-square overflow-hidden rounded-[12px] bg-[color-mix(in_srgb,var(--accent)_10%,transparent)]">
        {still ? (
          <AuthedImage
            src={still}
            alt=""
            className="absolute inset-0 h-full w-full"
            imgClassName="h-full w-full"
          />
        ) : sound ? (
          <span className="absolute inset-0 flex items-center justify-center">
            <SoundMark kind={drop.sound_kind} className="size-6 text-accent" />
          </span>
        ) : clip ? (
          <span className="absolute inset-0 flex items-center justify-center text-accent">
            <Play className="size-[22px] fill-current" aria-hidden />
          </span>
        ) : (
          <span className="absolute inset-0 flex items-center justify-center p-2">
            <span className="line-clamp-4 text-center text-[12px] leading-[1.3]">
              {words || t("A drop")}
            </span>
          </span>
        )}
        {clip ? (
          <span className="absolute right-1.5 top-1.5 flex size-6 items-center justify-center rounded-[6px] bg-[color-mix(in_srgb,var(--ink)_55%,transparent)] text-[var(--page)]">
            <Play className="size-[14px] fill-current" aria-hidden />
          </span>
        ) : null}
        {sound && still ? (
          <span className="absolute right-1.5 top-1.5 flex size-6 items-center justify-center rounded-[6px] bg-[color-mix(in_srgb,var(--ink)_55%,transparent)] text-[var(--page)]">
            <SoundMark kind={drop.sound_kind} className="size-[14px]" />
          </span>
        ) : null}
      </span>
      <span className="mt-2 block truncate text-[14px] font-medium">
        {title}
      </span>
      <span className="mt-0.5 block truncate text-[12px] text-dim">
        {kindLabel(drop, t)}
      </span>
    </Link>
  );
}

type Shelf = "drops" | "vibes" | "reposts" | "showcase" | "audios";

export function ProfileShelf({
  username,
  mine,
  hasShowcase = false,
  variant = "default",
}: {
  username: string;
  mine: boolean;
  hasShowcase?: boolean;
  variant?: "default" | "showcase";
}) {
  const { t } = usePreferences();
  const showcase = variant === "showcase";
  const [tab, setTab] = useState<Shelf>("drops");

  const shelf = useInfiniteQuery<ShelfPage>({
    queryKey: ["profile-shelf", username],
    queryFn: ({ pageParam }) => dropsService.userShelf(username, String(pageParam)),
    initialPageParam: `/drops/users/${encodeURIComponent(username)}/`,
    getNextPageParam: (last) => apiPathFrom(last.next),
    enabled: Boolean(username),
  });

  const vibes = useInfiniteQuery<ShelfPage>({
    queryKey: ["profile-vibes", username],
    queryFn: ({ pageParam }) => dropsService.userVibes(username, String(pageParam)),
    initialPageParam: `/drops/users/${encodeURIComponent(username)}/vibes/`,
    getNextPageParam: (last) => apiPathFrom(last.next),
    enabled: Boolean(username),
  });

  const reposts = useInfiniteQuery<RepostPage>({
    queryKey: repostShelfKey(username, mine),
    queryFn: ({ pageParam }) => {
      const next = pageParam ? String(pageParam) : undefined;
      return mine
        ? dropsService.myReposts(next)
        : dropsService.userReposts(username, next);
    },
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => repostShelfNext(last),
    enabled: Boolean(username) && tab === "reposts",
    retry: false,
  });

  const rows = useMemo(() => shelf.data?.pages.flatMap((page) => page.results) ?? [], [shelf.data]);
  const drops = useMemo(() => rows.filter((drop) => !isSound(drop)), [rows]);
  const sounds = useMemo(() => rows.filter(isSound), [rows]);
  // The Vibes shelf opted into repost entries too; the grid is a wall of the
  // person's own clips, so entries are left to the Reposts tab.
  const vibeRows = useMemo(
    () =>
      (vibes.data?.pages ?? [])
        .flatMap((page) => page.results)
        .filter((row): row is Drop => !("type" in row && row.type === "repost")),
    [vibes.data],
  );
  const repostRows = useMemo(
    () => repostShelfRows(reposts.data?.pages),
    [reposts.data],
  );

  /**
   * The server's own sentence for a wall, and whether a wall is what this is.
   *
   * An empty gate is not a locked one: the drops arrived, so they were allowed
   * through, and a payload that forgot to say so must not turn into a wall over
   * a grid that is right there.
   */
  const gate =
    shelf.data?.pages?.[0]?.gate ?? reposts.data?.pages?.[0]?.gate;
  const locked = gate ? gate.view === false && Boolean(gate.mode) : false;

  /**
   * The next page, asked for as the reader nears the foot.
   *
   * The app listens to the page's own scroll and fetches at 600 points from the
   * bottom; a sentinel with the same margin is the web's way of saying the same
   * thing, and it fires the same "before they reach the gap" way.
   */
  const foot = useRef<HTMLDivElement>(null);
  const active = tab === "vibes" ? vibes : tab === "reposts" ? reposts : shelf;
  useEffect(() => {
    const node = foot.current;
    if (!node || locked) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        if (active.hasNextPage && !active.isFetchingNextPage) void active.fetchNextPage();
      },
      // The phone's 600 points assumed the answer was already on its way. Here
      // the first byte takes hundreds of milliseconds, so the sentinel asks
      // further out — the next page arrives while there is still something to
      // read, not after the reader has reached a spinner.
      { rootMargin: "1800px 0px" },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [active, locked]);

  const pills: { key: Shelf; label: string; icon: typeof LayoutGrid }[] = [
    { key: "drops", label: t("Drops"), icon: LayoutGrid },
    { key: "vibes", label: t("Vibes"), icon: Play },
    { key: "reposts", label: t("Reposts"), icon: Repeat2 },
    ...(hasShowcase ? [{ key: "showcase" as const, label: t("Showcase"), icon: Store }] : []),
    { key: "audios", label: t("Audios"), icon: AudioLines },
  ];

  const spinner = (
    <div className="flex justify-center py-5">
      <span className="size-5 animate-spin rounded-full border-2 border-accent border-t-transparent" />
    </div>
  );

  /** The app's own one-line answer, drawn where a grid would be. */
  const line = (text: string) => (
    <p
      className={cn(
        "py-5 text-[13px] leading-5 text-dim",
        showcase ? "px-1" : "px-[18px]",
      )}
    >
      {text}
    </p>
  );

  function body() {
    if (tab === "showcase") return <ShowcaseShelf username={username} mine={mine} />;
    if (tab === "reposts") {
      if (locked) {
        return (
          <div className={cn("py-12 text-center", showcase ? "px-1" : "px-[18px]")}>
            <p className="text-[14px] font-semibold">{gate?.title || t("This account is private")}</p>
            <p className="mx-auto mt-1 max-w-[320px] text-[12px] leading-5 text-dim">
              {gate?.text || t("Keep this account to see what they put up.")}
            </p>
          </div>
        );
      }
      if (reposts.isError) {
        const error = reposts.error;
        if (error instanceof ApiError && (error.status === 403 || error.status === 404)) {
          return (
            <div className={cn("py-12 text-center", showcase ? "px-1" : "px-[18px]")}>
              <p className="text-[14px] font-semibold">{t("This account is private")}</p>
              <p className="mx-auto mt-1 max-w-[320px] text-[12px] leading-5 text-dim">
                {error.status === 404
                  ? t("That account is not here.")
                  : error.message || t("Keep this account to see what they put up.")}
              </p>
            </div>
          );
        }
        return line(errorMessage(error));
      }
      if (!reposts.data) return spinner;
      if (!repostRows.length && !reposts.isFetchingNextPage) {
        return line(mine ? t("No reposts yet") : t("Nothing here yet."));
      }
      return (
        <div className={cn("flex flex-col gap-3", showcase ? undefined : "px-[18px]")}>
          {repostRows.map((entry) => (
            <RepostCard key={String(entry.repost_id)} entry={entry} />
          ))}
          {reposts.isFetchingNextPage ? spinner : null}
          {reposts.hasNextPage && !reposts.isFetchingNextPage ? (
            <button
              type="button"
              onClick={() => void reposts.fetchNextPage()}
              className="self-center rounded-full border border-line bg-card px-4 py-2 text-[12px] font-bold text-ink transition hover:border-accent/35 hover:bg-accent-5"
            >
              Load more
            </button>
          ) : null}
        </div>
      );
    }
    if (shelf.isLoading) return spinner;
    if (shelf.isError) return line(errorMessage(shelf.error));
    if (locked) {
      return (
        <div className={cn("py-12 text-center", showcase ? "px-1" : "px-[18px]")}>
          <p className="text-[14px] font-semibold">{gate?.title || t("This account is private")}</p>
          <p className="mx-auto mt-1 max-w-[320px] text-[12px] leading-5 text-dim">
            {gate?.text || t("Keep this account to see what they put up.")}
          </p>
        </div>
      );
    }

    const grid = (list: Drop[], busy: boolean) => (
      <div className={showcase ? undefined : "px-[18px]"}>
        {tab === "vibes" ? (
          <div className="columns-2 gap-1.5 space-y-3 sm:columns-4 lg:gap-2">
            {list.map((drop) => (
              <VibeCard key={String(drop.id)} drop={drop} />
            ))}
          </div>
        ) : tab === "audios" ? (
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {list.map((drop) => (
              <AudioCard key={String(drop.id)} drop={drop} />
            ))}
          </div>
        ) : (
          <div className={MOSAIC}>
            {list.map((drop, index) => (
              <Square
                key={String(drop.id)}
                drop={drop}
                className={cellSpan(index)}
              />
            ))}
          </div>
        )}
        {busy ? spinner : null}
      </div>
    );

    if (tab === "vibes") {
      if (vibes.isLoading && !vibeRows.length) return spinner;
      if (vibes.isError) return line(errorMessage(vibes.error));
      if (!vibeRows.length) {
        return line(mine ? t("No vibes yet") : t("Nothing here yet"));
      }
      return grid(vibeRows, vibes.isFetchingNextPage);
    }

    const list = tab === "audios" ? sounds : drops;
    if (list.length) return grid(list, shelf.isFetchingNextPage);
    // A private account does not drop — "private" and "posted where anybody can
    // read it" are two answers to one question — so the empty line says so
    // rather than offering a way in that is not there.
    if (mine && shelf.data?.pages?.[0]?.can_post === false) {
      return line(
        t(
          "A private profile does not drop. Make your profile public again and what you put up shows here.",
        ),
      );
    }
    return line(
      mine
        ? tab === "audios"
          ? t("No audios yet")
          : t("Nothing dropped yet")
        : t("Nothing here yet."),
    );
  }

  return (
    <div>
      <div
        className={cn(
          "no-scrollbar flex overflow-x-auto",
          showcase
            ? "items-center gap-2 pb-3"
            : "gap-2 px-[18px] pb-1.5 pt-[18px]",
        )}
      >
        {pills.map((pill) => {
          const on = tab === pill.key;
          const Icon = pill.icon;
          return (
            <button
              key={pill.key}
              type="button"
              onClick={() => setTab(pill.key)}
              className={cn(
                "shrink-0 rounded-[10px] border transition-colors duration-150",
                showcase
                  ? "inline-flex items-center gap-2 px-4 py-2 text-[13px]"
                  : "px-3 py-2 text-[13px]",
                on
                  ? showcase
                    ? "border-transparent bg-accent font-semibold text-on-accent shadow-[0_8px_18px_-12px_color-mix(in_srgb,var(--accent)_90%,transparent)]"
                    : "border-[color-mix(in_srgb,var(--accent)_50%,transparent)] bg-[color-mix(in_srgb,var(--accent)_14%,transparent)] font-semibold text-accent"
                  : "border-transparent bg-[color-mix(in_srgb,var(--ink)_5%,transparent)] font-medium text-[color-mix(in_srgb,var(--ink)_70%,transparent)]",
              )}
              aria-pressed={on}
            >
              {showcase ? <Icon className="size-4" aria-hidden /> : null}
              {pill.label}
            </button>
          );
        })}
      </div>
      <div className="mt-1">{body()}</div>
      <div ref={foot} className="h-px" />
    </div>
  );
}