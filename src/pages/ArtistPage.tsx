import { useMemo } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ChevronLeft, ListMusic, Pause, Play } from "lucide-react";
import { AuthedImage } from "@/components/media/Media";
import { Avatar } from "@/components/ui/Avatar";
import { EmptyState, ErrorState, PageSkeleton } from "@/components/ui/States";
import { artistBackdrop } from "@/features/audio/backdrop";
import { LikeButton } from "@/features/audio/rows";
import { audioService } from "@/services/audio.service";
import { cn } from "@/utils/cn";
import { count, duration } from "@/utils/format";
import { usePlayer } from "@/hooks/usePlayer";
import type { CoverRef, Track } from "@/types/api";
import { tr } from "@/i18n/live";

interface ArtistTrack {
  id: string;
  title: string;
  artist: string;
  artist_slug: string;
  kind: string;
  seconds?: number;
  cover_url: string | null;
  cover?: CoverRef | null;
  stream_url: string | null;
  stream?: string | null;
  plays: number;
  liked: boolean;
  created_at: string;
}

interface PageResult<T> {
  results: T[];
  next: string | null;
  previous?: string | null;
}

interface ArtistPageData extends PageResult<ArtistTrack> {
  artist?: {
    id: string;
    name: string;
    username: string;
    avatar: string | null;
    slug: string;
    track_count: number;
  };
}

function toTrack(row: ArtistTrack): Track {
  return {
    id: row.id,
    kind: row.kind,
    title: row.title,
    artist: row.artist,
    artist_slug: row.artist_slug,
    seconds: row.seconds ?? 0,
    plays: row.plays,
    liked: row.liked,
    cover: row.cover ?? null,
    cover_url: row.cover_url,
    stream: row.stream ?? null,
    stream_url: row.stream_url,
  };
}

function SongRow({
  track,
  index,
  queue,
}: {
  track: Track;
  index: number;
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
    <div
      className={cn(
        "group flex items-center gap-3 rounded-[12px] px-2 py-1.5 transition-colors duration-150 hover:bg-[color-mix(in_srgb,var(--ink)_5%,transparent)]",
        on && "bg-[var(--accent-soft)]",
      )}
    >
      <span
        className={cn(
          "w-4 shrink-0 text-center text-[11px] tabular-nums",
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
        className="group/cover relative size-11 shrink-0 overflow-hidden rounded-[10px] bg-[color-mix(in_srgb,var(--accent)_10%,var(--card))] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
        aria-label={playing ? `Pause ${track.title}` : `Play ${track.title}`} title={playing ? `Pause ${track.title}` : `Play ${track.title}`}
      >
        {cover ? (
          <AuthedImage src={cover} alt="" className="size-full" />
        ) : (
          <span className="flex size-full items-center justify-center text-accent">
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
        className="min-w-0 flex-1 text-left"
      >
        <span
          className={cn(
            "block truncate text-[13px] font-semibold",
            on ? "text-accent" : "text-ink",
          )}
        >
          {track.title}
        </span>
        <span className="block truncate text-[11px] text-dim">
          {track.artist}
        </span>
      </button>
      <span className="hidden shrink-0 text-[11px] tabular-nums text-dim sm:block">
        {count(track.plays ?? 0)} {tr("plays")}
      </span>
      <span className="shrink-0 text-[11px] tabular-nums text-dim">
        {duration(track.seconds ?? 0)}
      </span>
      <LikeButton id={String(track.id)} liked={track.liked} />
    </div>
  );
}

function SongCard({
  track,
  queue,
  under,
}: {
  track: Track;
  queue: Track[];
  under: "plays" | "artist";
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
      className="group w-[124px] shrink-0 text-left focus-visible:outline-none sm:w-[136px]"
    >
      <span className="relative block aspect-square w-full overflow-hidden rounded-[14px] bg-[color-mix(in_srgb,var(--accent)_10%,var(--card))] shadow-[0_14px_30px_-22px_color-mix(in_srgb,var(--ink)_65%,transparent)]">
        {cover ? (
          <AuthedImage src={cover} alt="" className="size-full" />
        ) : (
          <span className="flex size-full items-center justify-center text-accent">
            <ListMusic className="size-6" aria-hidden />
          </span>
        )}
        <span
          className={cn(
            "absolute bottom-2 right-2 flex size-9 items-center justify-center rounded-full bg-accent text-on-accent shadow-md transition-opacity duration-150",
            on
              ? "opacity-100"
              : "opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100",
          )}
        >
          {playing ? (
            <Pause className="size-4 fill-current" aria-hidden />
          ) : (
            <Play className="ml-0.5 size-4 fill-current" aria-hidden />
          )}
        </span>
      </span>
      <span
        className={cn(
          "mt-2 block truncate text-[12.5px] font-semibold",
          on ? "text-accent" : "text-ink",
        )}
      >
        {track.title}
      </span>
      <span className="block truncate text-[11px] text-dim">
        {under === "plays"
          ? `${count(track.plays ?? 0)} plays`
          : track.artist}
      </span>
    </button>
  );
}

export function ArtistPage() {
  const { artistSlug = "" } = useParams<{ artistSlug: string }>();
  const navigate = useNavigate();
  const player = usePlayer();

  const { data, isLoading, isError, error, refetch } = useQuery<ArtistPageData>({
    queryKey: ["artist", artistSlug],
    queryFn: () => audioService.tracks<ArtistPageData>({ artist: artistSlug }),
    enabled: Boolean(artistSlug),
    throwOnError: true,
  });

  const tracks = useMemo(
    () => (data?.results ?? []).map(toTrack),
    [data?.results],
  );
  const byPlays = useMemo(
    () => [...tracks].sort((one, two) => (two.plays ?? 0) - (one.plays ?? 0)),
    [tracks],
  );
  const mostPlayed = byPlays.slice(0, 8);
  const top = byPlays[0];

  const related = useQuery<{ rows: Track[] }>({
    queryKey: ["artist-related", top?.id ?? ""],
    queryFn: () => audioService.related(String(top?.id ?? "")),
    enabled: Boolean(top),
    staleTime: 60_000,
    retry: false,
  });
  const alsoLike = (related.data?.rows ?? []).filter(
    (one) => !tracks.some((mine) => mine.id === one.id),
  );

  const info = data?.artist;
  const name = info?.name || tracks[0]?.artist || "Unknown artist";
  const totalPlays = tracks.reduce((sum, one) => sum + (one.plays ?? 0), 0);
  const totalTracks = info?.track_count || tracks.length;
  const playingSome =
    tracks.some((one) => player.current?.id === one.id) && player.playing;
  const backdrop = artistBackdrop(artistSlug || name);

  if (isLoading) {
    return (
      <div className="mx-auto w-full max-w-[820px] px-2 py-4">
        <PageSkeleton rows={3} />
      </div>
    );
  }

  if (isError) {
    return (
      <div className="mx-auto w-full max-w-[820px] px-4 py-6">
        <ErrorState error={error} onRetry={() => void refetch()} />
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-[820px] pb-[calc(100px+env(safe-area-inset-bottom,0px))] md:pb-16">
      <section className="relative isolate overflow-hidden text-white">
        <img
          src={backdrop}
          alt=""
          aria-hidden
          className="pointer-events-none absolute inset-0 -z-20 size-full object-cover object-center"
        />
        <span
          aria-hidden
          className="pointer-events-none absolute inset-0 -z-10 bg-[linear-gradient(180deg,rgb(10_10_16_/_0.30)_0%,rgb(10_10_16_/_0.24)_40%,rgb(10_10_16_/_0.56)_76%,rgb(10_10_16_/_0.82)_100%)]"
        />
        <span
          aria-hidden
          className="pointer-events-none absolute inset-0 -z-10 bg-[linear-gradient(90deg,rgb(10_10_16_/_0.42)_0%,rgb(10_10_16_/_0.14)_55%,rgb(10_10_16_/_0.14)_100%)]"
        />
        <button
          type="button"
          onClick={() => navigate(-1)}
          aria-label={tr("Back")} title={tr("Back")}
          className="absolute left-3 top-3 z-10 flex size-9 items-center justify-center rounded-full border border-white/20 bg-black/25 text-white backdrop-blur-md transition-colors duration-150 hover:bg-black/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
        >
          <ChevronLeft className="size-5" aria-hidden />
        </button>

        <div className="relative flex flex-col items-center gap-4 px-5 pb-4 pt-14 text-center sm:flex-row sm:items-end sm:gap-6 sm:px-6 sm:text-left">
          <Avatar
            name={name}
            src={info?.avatar ?? null}
            size={132}
            className="shadow-[0_24px_60px_-30px_color-mix(in_srgb,var(--ink)_75%,transparent)]"
          />
          <div className="min-w-0 flex-1">
            <p className="text-[11.5px] font-medium text-white/65">{tr("Artist")}</p>
            <h1 className="mt-0.5 text-[30px] font-extrabold leading-[1.06] tracking-[-0.04em] sm:text-[38px]">
              {name}
            </h1>
            <p className="mt-2 text-[12.5px] text-white/65">
              {count(totalTracks)} {totalTracks === 1 ? "track" : "tracks"} ·{" "}
              {count(totalPlays)} {tr("plays")}
            </p>
            <button
              type="button"
              disabled={!tracks.length}
              onClick={() => {
                if (playingSome) {
                  player.toggle();
                  return;
                }
                const first = tracks[0];
                if (first) player.play(first, tracks);
              }}
              className="mt-4 flex h-10 items-center gap-2 rounded-full bg-accent px-5 text-[13px] font-bold text-on-accent transition-transform duration-150 hover:scale-[1.02] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40 disabled:opacity-55"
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
      </section>

      {!tracks.length ? (
        <EmptyState
          icon={<ListMusic className="size-6" />}
          title={tr("Nothing here yet")}
          body="This artist has no tracks in the catalogue."
        />
      ) : (
        <>
          <section className="px-3 pt-4">
            <h2 className="px-2 pb-1 text-[16px] font-extrabold tracking-[-0.2px]">
              {tr("Songs")}
            </h2>
            {tracks.map((track, index) => (
              <SongRow
                key={track.id}
                track={track}
                index={index}
                queue={tracks}
              />
            ))}
          </section>

          {mostPlayed.length > 1 ? (
            <section className="mt-7">
              <h2 className="px-5 pb-2.5 text-[16px] font-extrabold tracking-[-0.2px]">
                {tr("Most played")}
              </h2>
              <div className="no-scrollbar flex gap-3 overflow-x-auto px-5 pb-1">
                {mostPlayed.map((track) => (
                  <SongCard
                    key={track.id}
                    track={track}
                    queue={mostPlayed}
                    under="plays"
                  />
                ))}
              </div>
            </section>
          ) : null}

          {alsoLike.length ? (
            <section className="mt-7">
              <h2 className="px-5 pb-2.5 text-[16px] font-extrabold tracking-[-0.2px]">
                {tr("You may also like")}
              </h2>
              <div className="no-scrollbar flex gap-3 overflow-x-auto px-5 pb-1">
                {alsoLike.map((track) => (
                  <SongCard
                    key={`${track.id}-${track.source ?? ""}`}
                    track={track}
                    queue={alsoLike}
                    under="artist"
                  />
                ))}
              </div>
            </section>
          ) : null}
        </>
      )}
    </div>
  );
}