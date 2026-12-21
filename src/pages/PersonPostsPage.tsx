import { useEffect, useMemo, useRef } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import {
  useInfiniteQuery,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { ChevronLeft, ImageOff, ListMusic, Pause, Play } from "lucide-react";
import { AuthedImage } from "@/components/media/Media";
import { Avatar } from "@/components/ui/Avatar";
import { EmptyState, ErrorState, PageSkeleton } from "@/components/ui/States";
import { apiPathFrom } from "@/config/urls";
import { DropCard } from "@/features/drops/DropCard";
import { dropIsClip } from "@/features/drops/model";
import { artistBackdrop } from "@/features/audio/backdrop";
import { LikeButton, rowTrack } from "@/features/audio/rows";
import { audioService } from "@/services/audio.service";
import { dropsService } from "@/services/drops.service";
import { profileService } from "@/services/profile.service";
import { usePreferences } from "@/hooks/usePreferences";
import { usePlayer } from "@/hooks/usePlayer";
import { cn } from "@/utils/cn";
import { ago, count, duration } from "@/utils/format";
import type { Drop, Page, Track } from "@/types/api";
import { PageHeader } from "@/components/layout/Page";
import { tr } from "@/i18n/live";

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

interface SoundTrack extends Track {
  at: string;
}

function trackOfDrop(drop: Drop): SoundTrack {
  const author = drop.author;
  return {
    id: drop.id,
    kind: drop.sound_kind === "podcast" ? "podcast" : "music",
    source: "drop",
    title: drop.title?.trim() || "Wave",
    artist: author.name || author.username,
    artist_slug: author.username,
    artist_id: author.id,
    artist_avatar: author.avatar,
    seconds: drop.asset?.duration_ms
      ? Math.round(drop.asset.duration_ms / 1000)
      : 0,
    plays: drop.views ?? 0,
    liked: drop.liked,
    cover_url: drop.cover?.content_url || author.avatar,
    stream_url: drop.asset?.content_url ?? null,
    at: drop.created_at,
  };
}

function SoundRow({
  track,
  index,
  queue,
}: {
  track: SoundTrack;
  index: number;
  queue: SoundTrack[];
}) {
  const player = usePlayer();
  const on = player.current?.id === track.id;
  const playing = on && player.playing;
  const cover =
    track.cover_url ||
    track.cover?.thumbnail_url ||
    track.cover?.content_url;

  return (
    <div
      className={cn(
        "group grid grid-cols-[28px_40px_minmax(0,1fr)_auto_auto_36px] items-center gap-3 rounded-[8px] px-2 py-2 transition-colors duration-150 hover:bg-[color-mix(in_srgb,var(--ink)_4%,transparent)]",
        on && "bg-[var(--accent-soft)]",
      )}
    >
      <span
        className={cn(
          "text-right text-[12px] tabular-nums",
          on ? "text-accent" : "text-dim",
        )}
      >
        {index + 1}
      </span>
      <button
        type="button"
        onClick={() => {
          if (on) player.toggle();
          else player.play(track, queue);
        }}
        className="group/cover relative size-10 shrink-0 overflow-hidden rounded-[6px] bg-[color-mix(in_srgb,var(--ink)_6%,var(--card))] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
        aria-label={playing ? `Pause ${track.title}` : `Play ${track.title}`} title={playing ? `Pause ${track.title}` : `Play ${track.title}`}
      >
        {cover ? (
          <AuthedImage src={cover} alt="" className="size-full" />
        ) : (
          <span className="flex size-full items-center justify-center text-dim">
            <ListMusic className="size-4" aria-hidden />
          </span>
        )}
        <span
          className={cn(
            "absolute inset-0 flex items-center justify-center bg-[rgb(10_10_16_/_0.45)] text-white transition-opacity duration-150",
            on ? "opacity-100" : "opacity-0 group-hover/cover:opacity-100",
          )}
        >
          {playing ? (
            <Pause className="size-4 fill-current" aria-hidden />
          ) : (
            <Play className="ml-0.5 size-4 fill-current" aria-hidden />
          )}
        </span>
      </button>
      <button
        type="button"
        onClick={() => {
          if (on) player.toggle();
          else player.play(track, queue);
        }}
        className="min-w-0 text-left"
      >
        <span
          className={cn(
            "block truncate text-[14px] font-medium",
            on ? "text-accent" : "text-ink",
          )}
        >
          {track.title}
        </span>
        <span className="mt-0.5 block truncate text-[11.5px] text-dim">
          {ago(track.at)}
        </span>
      </button>
      <span className="hidden shrink-0 text-right text-[12px] tabular-nums text-dim sm:block">
        {count(track.plays ?? 0)} {tr("plays")}
      </span>
      <span className="shrink-0 text-right text-[12px] tabular-nums text-dim">
        {duration(track.seconds ?? 0)}
      </span>
      <LikeButton id={String(track.id)} liked={track.liked} drop />
    </div>
  );
}

function SoundCard({
  track,
  queue,
}: {
  track: SoundTrack | Track;
  queue: Track[];
}) {
  const player = usePlayer();
  const on = player.current?.id === track.id;
  const playing = on && player.playing;
  const cover =
    track.cover_url ||
    track.cover?.thumbnail_url ||
    track.cover?.content_url;

  return (
    <button
      type="button"
      onClick={() => {
        if (on) player.toggle();
        else player.play(track, queue);
      }}
      className="group w-[120px] shrink-0 text-left focus-visible:outline-none sm:w-[132px]"
    >
      <span className="relative block aspect-square w-full overflow-hidden rounded-[10px] bg-[color-mix(in_srgb,var(--ink)_6%,var(--card))] ring-1 ring-[color-mix(in_srgb,var(--ink)_8%,transparent)]">
        {cover ? (
          <AuthedImage src={cover} alt="" className="size-full" />
        ) : (
          <span className="flex size-full items-center justify-center text-dim">
            <ListMusic className="size-5" aria-hidden />
          </span>
        )}
        <span
          className={cn(
            "absolute bottom-2 right-2 flex size-8 items-center justify-center rounded-full bg-accent text-on-accent transition-opacity duration-150",
            on
              ? "opacity-100"
              : "opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100",
          )}
        >
          {playing ? (
            <Pause className="size-3.5 fill-current" aria-hidden />
          ) : (
            <Play className="ml-0.5 size-3.5 fill-current" aria-hidden />
          )}
        </span>
      </span>
      <span
        className={cn(
          "mt-2 block truncate text-[13px] font-medium",
          on ? "text-accent" : "text-ink",
        )}
      >
        {track.title}
      </span>
      <span className="mt-0.5 block truncate text-[11.5px] text-dim">
        {count(track.plays ?? 0)} {tr("plays")}
      </span>
    </button>
  );
}

const plate =
  "relative overflow-hidden rounded-full bg-line-58 after:absolute after:inset-0 after:-translate-x-full after:animate-shimmer after:bg-skeleton after:content-['']";
const glass =
  "relative overflow-hidden rounded-full bg-white/[0.12] after:absolute after:inset-0 after:-translate-x-full after:animate-shimmer after:bg-[linear-gradient(90deg,transparent,rgb(255_255_255_/_0.24),transparent)] after:content-['']";

function ArtistSkeleton({
  username,
  onBack,
}: {
  username: string;
  onBack: () => void;
}) {
  const backdrop = artistBackdrop(username || "xelvic");
  return (
    <div className="min-h-dvh w-full bg-page pb-24">
      <section className="relative isolate w-full overflow-hidden border-b border-white/10 text-white">
        <img
          src={backdrop}
          alt=""
          aria-hidden
          className="pointer-events-none absolute inset-0 -z-20 size-full object-cover object-center"
        />
        <span
          aria-hidden
          className="pointer-events-none absolute inset-0 -z-10 bg-[linear-gradient(180deg,rgb(10_10_16_/_0.36)_0%,rgb(10_10_16_/_0.26)_42%,rgb(10_10_16_/_0.58)_78%,rgb(10_10_16_/_0.84)_100%)]"
        />
        <span
          aria-hidden
          className="pointer-events-none absolute inset-0 -z-10 bg-[linear-gradient(90deg,rgb(10_10_16_/_0.55)_0%,rgb(10_10_16_/_0.22)_52%,rgb(10_10_16_/_0.08)_100%)]"
        />
        <div className="relative w-full px-4 pb-8 pt-4 sm:px-6 lg:px-8">
          <button
            type="button"
            onClick={onBack}
            aria-label={tr("Back")} title={tr("Back")}
            className="flex size-9 items-center justify-center rounded-full border border-white/20 bg-black/25 text-white backdrop-blur-md transition-colors duration-150 hover:bg-black/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
          >
            <ChevronLeft className="size-5" aria-hidden />
          </button>

          <div
            aria-hidden
            className="mt-4 flex flex-col gap-8 lg:flex-row lg:items-start lg:justify-between"
          >
            <div className="flex min-w-0 items-start gap-5 sm:gap-6">
              <span className={cn(glass, "mt-1 size-[150px]")} />
              <div className="min-w-0 pt-1">
                <span className={cn(glass, "block h-10 w-52 sm:h-12 sm:w-72")} />
                <span className={cn(glass, "mt-2 block h-3 w-28")} />
                <span
                  className={cn(
                    glass,
                    "mt-4 block h-3 w-[min(420px,62vw)] sm:w-[min(520px,48vw)]",
                  )}
                />
                <span className={cn(glass, "mt-2 block h-3 w-[min(320px,46vw)]")} />
                <span className={cn(glass, "mt-4 block h-3 w-32")} />
                <span className={cn(glass, "mt-4 block h-10 w-28")} />
              </div>
            </div>

            <div className="w-full shrink-0 lg:w-[320px] lg:pt-2">
              <span className={cn(glass, "block h-3 w-20")} />
              <div className="mt-3 space-y-1">
                {Array.from({ length: 3 }).map((_, index) => (
                  <div
                    key={index}
                    className="flex items-center gap-3 px-2 py-1.5"
                  >
                    <span className={cn(glass, "size-9 rounded-[6px]")} />
                    <span className={cn(glass, "h-3 flex-1")} />
                    <span className={cn(glass, "h-2.5 w-6")} />
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      <div className="w-full px-4 pt-6 sm:px-6 lg:px-8" aria-hidden>
        <div className="px-2 pb-2">
          <span className={cn(plate, "block h-4 w-16")} />
        </div>
        {Array.from({ length: 7 }).map((_, index) => (
          <div
            key={index}
            className="grid grid-cols-[28px_40px_minmax(0,1fr)_auto_auto_36px] items-center gap-3 px-2 py-2"
          >
            <span className={cn(plate, "ml-auto h-2.5 w-3")} />
            <span className={cn(plate, "size-10 rounded-[6px]")} />
            <div className="min-w-0 space-y-2">
              <span className={cn(plate, "block h-3 w-[46%]")} />
              <span className={cn(plate, "block h-2.5 w-[28%]")} />
            </div>
            <span className={cn(plate, "hidden h-2.5 w-12 sm:block")} />
            <span className={cn(plate, "h-2.5 w-8")} />
            <span className={cn(plate, "size-6")} />
          </div>
        ))}
      </div>
    </div>
  );
}

export function PersonPostsPage() {
  const { username = "" } = useParams();
  const [params] = useSearchParams();
  const { t } = usePreferences();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const player = usePlayer();

  const at = params.get("at") ?? "";
  const audios = params.get("tab") === "audios";

  const shelf = useInfiniteQuery<ShelfPage>({
    queryKey: ["profile-shelf", username],
    queryFn: ({ pageParam }) =>
      dropsService.userShelf(username, String(pageParam)),
    initialPageParam: `/drops/users/${encodeURIComponent(username)}/`,
    getNextPageParam: (last) => apiPathFrom(last.next),
    enabled: Boolean(username),
  });

  const feed = useQuery({
    queryKey: ["audio-feed", "similar", username],
    queryFn: () => audioService.feed({ limit: 12 }),
    enabled: audios,
    staleTime: 60_000,
    retry: false,
  });

  const profile = useQuery({
    queryKey: ["profile", username],
    queryFn: () => profileService.byUsername(username),
    enabled: audios && Boolean(username),
    staleTime: 60_000,
    retry: false,
  });

  const rows = useMemo(
    () => shelf.data?.pages.flatMap((page) => page.results) ?? [],
    [shelf.data],
  );
  const list = useMemo(
    () => rows.filter((drop) => (drop.kind === "audio") === audios),
    [rows, audios],
  );

  const landed = useRef(false);
  useEffect(() => {
    if (landed.current || !at || !list.length) return;
    const node = document.getElementById(`post-${at}`);
    if (!node) return;
    landed.current = true;
    node.scrollIntoView({ block: "start" });
  }, [at, list]);

  const foot = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const node = foot.current;
    if (!node) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        if (shelf.hasNextPage && !shelf.isFetchingNextPage) {
          void shelf.fetchNextPage();
        }
      },
      { rootMargin: "1200px 0px" },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [shelf]);

  const gate = shelf.data?.pages?.[0]?.gate;
  const locked = gate ? gate.view === false && Boolean(gate.mode) : false;

  const again = () => {
    void queryClient.invalidateQueries({
      queryKey: ["profile-shelf", username],
    });
  };

  function body() {
    if (shelf.isLoading) {
      return <PageSkeleton rows={3} />;
    }
    if (shelf.isError) {
      return (
        <div className="mx-4 rounded-control border border-line bg-card">
          <ErrorState
            error={shelf.error}
            onRetry={() => void shelf.refetch()}
          />
        </div>
      );
    }
    if (locked) {
      return (
        <div className="mx-4 rounded-control border border-line bg-card px-4 py-12 text-center">
          <p className="text-[14px] font-semibold">
            {gate?.title || t("This account is private")}
          </p>
          <p className="mx-auto mt-1 max-w-[320px] text-[12px] leading-5 text-dim">
            {gate?.text || t("Keep this account to see what they put up.")}
          </p>
        </div>
      );
    }
    if (!list.length) {
      return (
        <div className="mx-4 rounded-control border border-line bg-card">
          <EmptyState
            icon={<ImageOff className="size-6" />}
            title={audios ? t("No waves yet") : t("Nothing dropped yet")}
            body={t("What this account puts up shows here.")}
          />
        </div>
      );
    }
    return (
      <div>
        {list.map((drop) => (
          <div
            key={String(drop.id)}
            id={`post-${drop.id}`}
            className="feed-item scroll-mt-[72px]"
          >
            <DropCard
              drop={drop}
              asPost
              flat
              onRemoved={again}
              onSavedChange={again}
              onChanged={again}
              onOpen={
                dropIsClip(drop)
                  ? () =>
                      navigate(
                        `/app/drops?vibe=${encodeURIComponent(String(drop.id))}`,
                      )
                  : undefined
              }
            />
          </div>
        ))}
        {shelf.isFetchingNextPage ? (
          <div className="flex justify-center py-4">
            <span className="size-5 animate-spin rounded-full border-2 border-accent border-t-transparent" />
          </div>
        ) : null}
        <div ref={foot} className="h-px" />
      </div>
    );
  }

  if (audios) {
    if (shelf.isLoading) {
      return (
        <ArtistSkeleton username={username} onBack={() => navigate(-1)} />
      );
    }
    const sounds = list.map(trackOfDrop);
    const byPlays = [...sounds].sort(
      (one, two) => (two.plays ?? 0) - (one.plays ?? 0),
    );
    const mostPlayed = byPlays.slice(0, 8);
    const totalPlays = sounds.reduce((sum, one) => sum + (one.plays ?? 0), 0);
    const author = rows[0]?.author;
    const name = profile.data?.name || author?.name || username;
    const avatar = profile.data?.avatar ?? author?.avatar ?? null;
    const bio = profile.data?.bio?.trim() ?? "";
    const playingSome =
      sounds.some((one) => player.current?.id === one.id) && player.playing;
    const similar = (feed.data?.rows ?? [])
      .map(rowTrack)
      .filter(
        (one) => !sounds.some((mine) => String(mine.id) === String(one.id)),
      );
    const backdrop = artistBackdrop(username || name);

    return (
      <div className="min-h-dvh w-full bg-page pb-24">
        <section className="relative isolate w-full overflow-hidden border-b border-white/10 text-white">
          <img
            src={backdrop}
            alt=""
            aria-hidden
            className="pointer-events-none absolute inset-0 -z-20 size-full object-cover object-center"
          />
          <span
            aria-hidden
            className="pointer-events-none absolute inset-0 -z-10 bg-[linear-gradient(180deg,rgb(10_10_16_/_0.36)_0%,rgb(10_10_16_/_0.26)_42%,rgb(10_10_16_/_0.58)_78%,rgb(10_10_16_/_0.84)_100%)]"
          />
          <span
            aria-hidden
            className="pointer-events-none absolute inset-0 -z-10 bg-[linear-gradient(90deg,rgb(10_10_16_/_0.55)_0%,rgb(10_10_16_/_0.22)_52%,rgb(10_10_16_/_0.08)_100%)]"
          />
          <div className="relative w-full px-4 pb-8 pt-4 sm:px-6 lg:px-8">
            <button
              type="button"
              onClick={() => navigate(-1)}
              aria-label={tr("Back")} title={tr("Back")}
              className="flex size-9 items-center justify-center rounded-full border border-white/20 bg-black/25 text-white backdrop-blur-md transition-colors duration-150 hover:bg-black/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
            >
              <ChevronLeft className="size-5" aria-hidden />
            </button>

            <div className="mt-4 flex flex-col gap-8 lg:flex-row lg:items-start lg:justify-between">
              <div className="flex min-w-0 items-start gap-5 sm:gap-6">
              <Avatar
                name={name}
                src={avatar}
                size={150}
                ring
                className="mt-1"
              />
              <div className="min-w-0">
                <h1 className="truncate text-[34px] font-semibold leading-[1.02] tracking-[-0.03em] sm:text-[48px]">
                  {name}
                </h1>
                <p className="mt-1 text-[13px] text-white/65">@{username}</p>
                {bio ? (
                  <p className="mt-2 line-clamp-2 max-w-[62ch] text-[13px] leading-5 text-white/80">
                    {bio}
                  </p>
                ) : null}
                <p className="mt-1.5 text-[13px] tabular-nums text-white/65">
                  {count(sounds.length)}{" "}
                  {sounds.length === 1 ? "wave" : "waves"} ·{" "}
                  {count(totalPlays)} {tr("plays")}
                </p>
                <button
                  type="button"
                  disabled={!sounds.length}
                  onClick={() => {
                    if (playingSome) {
                      player.toggle();
                      return;
                    }
                    const first = sounds[0];
                    if (first) player.play(first, sounds);
                  }}
                  className="mt-4 flex h-10 items-center gap-2 rounded-full bg-accent px-5 text-[13px] font-semibold text-on-accent transition-transform duration-150 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 disabled:opacity-55"
                >
                  {playingSome ? (
                    <Pause className="size-4 fill-current" aria-hidden />
                  ) : (
                    <Play className="size-4 fill-current" aria-hidden />
                  )}
                  {playingSome ? "Pause" : "Play"}
                </button>
              </div>
              </div>
              {mostPlayed.length ? (
                <div className="w-full shrink-0 lg:w-[320px] lg:pt-2">
                  <p className="mb-2 text-[12px] font-medium text-white/60">
                    {tr("Top sounds")}
                  </p>
                  <div className="space-y-1">
                    {mostPlayed.slice(0, 3).map((track) => {
                      const on = player.current?.id === track.id;
                      const still = on && player.playing;
                      const cover =
                        track.cover_url ||
                        track.cover?.thumbnail_url ||
                        track.cover?.content_url;
                      return (
                        <button
                          key={String(track.id)}
                          type="button"
                          onClick={() => {
                            if (on) player.toggle();
                            else player.play(track, mostPlayed);
                          }}
                          className="group flex w-full items-center gap-3 rounded-[8px] px-2 py-1.5 text-left transition-colors duration-150 hover:bg-white/10"
                        >
                          <span className="relative size-9 shrink-0 overflow-hidden rounded-[6px] bg-white/10 ring-1 ring-white/15">
                            {cover ? (
                              <AuthedImage
                                src={cover}
                                alt=""
                                className="size-full"
                              />
                            ) : (
                              <span className="flex size-full items-center justify-center text-white/60">
                                <ListMusic className="size-4" aria-hidden />
                              </span>
                            )}
                            <span
                              className={cn(
                                "absolute inset-0 flex items-center justify-center bg-[rgb(10_10_16_/_0.45)] text-white transition-opacity duration-150",
                                on
                                  ? "opacity-100"
                                  : "opacity-0 group-hover:opacity-100",
                              )}
                            >
                              {still ? (
                                <Pause
                                  className="size-3.5 fill-current"
                                  aria-hidden
                                />
                              ) : (
                                <Play
                                  className="ml-0.5 size-3.5 fill-current"
                                  aria-hidden
                                />
                              )}
                            </span>
                          </span>
                          <span className="min-w-0 flex-1 truncate text-[13px] font-medium text-white">
                            {track.title}
                          </span>
                          <span className="shrink-0 text-[11px] tabular-nums text-white/55">
                            {count(track.plays ?? 0)}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : null}
            </div>
          </div>
        </section>

        <div className="w-full px-4 sm:px-6 lg:px-8">
          {shelf.isLoading ? (
            <div className="py-6">
              <PageSkeleton rows={3} />
            </div>
          ) : shelf.isError ? (
            <div className="py-6">
              <div className="rounded-[12px] border border-line bg-card">
                <ErrorState
                  error={shelf.error}
                  onRetry={() => void shelf.refetch()}
                />
              </div>
            </div>
          ) : locked ? (
            <div className="py-10 text-center">
              <p className="text-[14px] font-semibold">
                {gate?.title || t("This account is private")}
              </p>
              <p className="mx-auto mt-1 max-w-[320px] text-[12px] leading-5 text-dim">
                {gate?.text || t("Keep this account to see what they put up.")}
              </p>
            </div>
          ) : !sounds.length ? (
            <div className="py-10">
              <EmptyState
                icon={<ListMusic className="size-6" />}
                title={t("No waves yet")}
                body={t("What this account puts up shows here.")}
              />
            </div>
          ) : (
            <>
              <section className="pt-6">
                <h2 className="px-2 pb-2 text-[15px] font-semibold">{tr("Songs")}</h2>
                {sounds.map((track, index) => (
                  <SoundRow
                    key={String(track.id)}
                    track={track}
                    index={index}
                    queue={sounds}
                  />
                ))}
              </section>

              {mostPlayed.length > 1 ? (
                <section className="mt-10">
                  <h2 className="px-2 pb-3 text-[15px] font-semibold">
                    {tr("Most played")}
                  </h2>
                  <div className="no-scrollbar flex gap-3 overflow-x-auto pb-1">
                    {mostPlayed.map((track) => (
                      <SoundCard
                        key={String(track.id)}
                        track={track}
                        queue={mostPlayed}
                      />
                    ))}
                  </div>
                </section>
              ) : null}

              {similar.length ? (
                <section className="mt-10">
                  <h2 className="px-2 pb-3 text-[15px] font-semibold">
                    {tr("You may also like")}
                  </h2>
                  <div className="no-scrollbar flex gap-3 overflow-x-auto pb-1">
                    {similar.map((track) => (
                      <SoundCard
                        key={`${track.id}-${track.source ?? ""}`}
                        track={track}
                        queue={similar}
                      />
                    ))}
                  </div>
                </section>
              ) : null}

              {shelf.isFetchingNextPage ? (
                <div className="flex justify-center py-4">
                  <span className="size-5 animate-spin rounded-full border-2 border-accent border-t-transparent" />
                </div>
              ) : null}
              <div ref={foot} className="h-px" />
            </>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-dvh bg-page pb-24">
      <PageHeader title={`@${username}`} back />
      <div className="mx-auto w-full max-w-[680px]">{body()}</div>
    </div>
  );
}

export default PersonPostsPage;