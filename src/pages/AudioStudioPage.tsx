import { useMemo } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ChartLine, ChevronRight, CloudOff, RefreshCw } from "lucide-react";
import { Blank } from "@/components/ui/Blank";
import { PageHeader } from "@/components/layout/Page";
import { audioService, type StudioItem } from "@/services/audio.service";
import { errorMessage } from "@/utils/errors";
import {
  SHIMMER,
  StudioCover,
  TrendBand,
  outcomeWord,
  playsText,
  scoreText,
} from "@/features/audio/studio";
import { cn } from "@/utils/cn";
import { tr } from "@/i18n/live";

/**
 * The creator's own numbers — the app's `AudioStudioScreen`.
 *
 * One's own only: `GET /audio/studio/` answers an empty list for anybody else,
 * so there is nothing here to filter and nothing to hide. Every figure is the
 * server's own `Item`, and a number it has not measured is drawn as "Not
 * measured" rather than as a zero — `listeners`, `completion` and `score` are
 * nullable precisely so a screen cannot turn "nobody counted" into "nobody".
 *
 * A row opens its whole read. The empty state is the app's own two lines, not a
 * friendlier substitute for them.
 */
export function AudioStudioPage() {
  const studio = useQuery({
    queryKey: ["audio-studio"],
    queryFn: () => audioService.studio(),
    staleTime: 30_000,
  });
  const items = useMemo(() => studio.data?.items ?? [], [studio.data]);

  const refresh = (
    <button
      type="button"
      onClick={() => void studio.refetch()}
      aria-label={tr("Refresh")} title={tr("Refresh")}
      className="inline-flex size-9 items-center justify-center rounded-full text-dim transition-colors duration-150 hover:bg-ink-6 hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
    >
      <RefreshCw
        className={cn("size-[17px]", studio.isFetching && "animate-spin")}
        aria-hidden
      />
    </button>
  );

  return (
    <div className="min-h-dvh pb-[calc(100px+env(safe-area-inset-bottom,0px))] md:pb-28">
      <PageHeader
        title={tr("Studio")}
        subtitle="The numbers on the Wave you made"
        back
        actions={refresh}
      />

      <div className="mx-auto w-full max-w-[1240px] px-4 md:px-7">
        {studio.isLoading ? (
          <StudioSkeleton />
        ) : studio.isError ? (
          <Blank
            icon={<CloudOff className="size-[46px]" />}
            title={tr("No answer")}
            line={errorMessage(studio.error)}
            action={
              <button
                type="button"
                className="mt-4 inline-flex h-10 items-center justify-center rounded-full border border-line bg-card px-4 text-[13px] font-semibold text-ink transition-colors duration-150 hover:bg-[color-mix(in_srgb,var(--ink)_4%,transparent)]"
                onClick={() => void studio.refetch()}
              >
                {tr("Try again")}
              </button>
            }
          />
        ) : !items.length ? (
          <Blank
            icon={<ChartLine className="size-[46px]" />}
            title={tr("Nothing of yours yet")}
            line="Put a sound up, or have a track of yours released, and its numbers are read here."
            action={
              <Link
                to="/app/audio"
                className="mt-4 inline-flex h-10 items-center justify-center rounded-full bg-accent px-4 text-[13px] font-semibold text-on-accent transition-transform duration-150 hover:scale-[1.02] active:scale-[0.98]"
              >
                {tr("Open Wave")}
              </Link>
            }
          />
        ) : (
          <>
            <div className="mt-3 flex items-baseline justify-between px-1">
              <h2 className="text-[18px] font-semibold">{tr("Your Wave")}</h2>
              <span className="text-[12px] tabular-nums text-dim">
                {items.length} {items.length === 1 ? "item" : "items"}
              </span>
            </div>

            <div className="mt-2 overflow-hidden rounded-[10px] border border-line bg-card">
              {items.map((item) => (
                <StudioRow key={item.subject || item.id} item={item} />
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

function StudioRow({ item }: { item: StudioItem }) {
  const measured = item.score != null;
  const plays = item.plays ?? 0;

  return (
    <Link
      to={`/app/audio/studio/${encodeURIComponent(item.id)}`}
      className="flex items-center gap-3 border-t border-line px-2 py-1.5 transition-colors duration-150 first:border-t-0 hover:bg-[color-mix(in_srgb,var(--ink)_4%,transparent)] sm:px-4"
    >
      <StudioCover item={item} size={46} radius={10} />
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-2">
          <span className="min-w-0 flex-1 truncate text-[13.5px] font-semibold">
            {item.title}
          </span>
          {measured ? (
            <span className="flex shrink-0 items-center gap-1.5">
              <TrendBand stage={item.stage} />
              <span className="text-[12px] font-semibold tabular-nums text-dim">
                {scoreText(item.score!)}
              </span>
            </span>
          ) : (
            <span className="shrink-0 text-[11.5px] font-medium text-dim">
              {outcomeWord(item.outcome)}
            </span>
          )}
        </span>
        <span className="mt-0.5 block truncate text-[11.5px] text-dim">
          {item.kind === "sound" ? "Sound" : "Track"}
          {item.artist ? ` · ${item.artist}` : ""}
          {` · ${playsText(plays)}`}
        </span>
        {!measured && item.why ? (
          <span className="mt-1 line-clamp-2 block text-[11.5px] leading-[1.4] text-dim">
            {item.why}
          </span>
        ) : null}
      </span>
      <ChevronRight className="size-4 shrink-0 text-dim" aria-hidden />
    </Link>
  );
}

function StudioSkeleton() {
  return (
    <div aria-hidden className="pt-4">
      <div className="mt-3 flex items-baseline justify-between px-1">
        <span className={cn(SHIMMER, "block h-[18px] w-24")} />
        <span className={cn(SHIMMER, "block h-3 w-12")} />
      </div>
      <div className="mt-2 overflow-hidden rounded-[10px] border border-line bg-card">
        {Array.from({ length: 5 }).map((_, index) => (
          <div
            key={index}
            className="flex items-center gap-3 border-t border-line px-2 py-1.5 first:border-t-0 sm:px-4"
          >
            <span className={cn(SHIMMER, "size-[46px] rounded-[10px]")} />
            <div className="min-w-0 flex-1 space-y-2">
              <span className={cn(SHIMMER, "block h-3 w-[42%]")} />
              <span className={cn(SHIMMER, "block h-2.5 w-[64%]")} />
            </div>
            <span className={cn(SHIMMER, "h-2.5 w-8")} />
          </div>
        ))}
      </div>
    </div>
  );
}