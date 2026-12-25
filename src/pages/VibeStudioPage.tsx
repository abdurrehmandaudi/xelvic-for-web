import { useQuery } from "@tanstack/react-query";
import { Link, useParams } from "react-router-dom";
import { CloudOff, ChartColumn } from "lucide-react";
import { Blank } from "@/components/ui/Blank";
import { AuthedImage } from "@/components/media/Media";
import { PageHeader } from "@/components/layout/Page";
import { dropsService } from "@/services/drops.service";
import { ApiError, errorMessage } from "@/utils/errors";
import { count } from "@/utils/format";
import {
  StudioFigures,
  StudioSplit,
  VibeStudioAudienceChart,
  VibeStudioRead,
  vibeCountText,
  vibeLengthText,
  type VibeStudioItem,
  type VibeStudioNumbers,
} from "@/features/drops/VibeStudio";
import { tr } from "@/i18n/live";

export function VibeStudioPage() {
  const { vibeId } = useParams();
  return vibeId ? <StudioItem id={vibeId} /> : <StudioList />;
}

function StudioFrame({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-dvh pb-[calc(92px+env(safe-area-inset-bottom,0px))] md:pb-16">
      <PageHeader title={title} subtitle={subtitle} back />
      <div className="mx-auto w-full max-w-[1240px] px-4 pb-8 pt-5 md:px-7">{children}</div>
    </div>
  );
}

function StudioList() {
  const studio = useQuery({
    queryKey: ["vibe-studio"],
    queryFn: () => dropsService.studio(),
  });

  if (studio.isLoading) {
    return (
      <StudioFrame title={tr("Vibe studio")}>
        <div className="flex justify-center py-20">
          <span className="size-5 animate-spin rounded-full border-2 border-accent border-t-transparent" />
        </div>
      </StudioFrame>
    );
  }

  if (studio.isError) {
    return (
      <StudioFrame title={tr("Vibe studio")}>
        <Blank
          top=""
          icon={<CloudOff className="size-[46px]" />}
          title={tr("No answer from the server")}
          line={errorMessage(studio.error)}
          action={
            <button type="button" className="inline-flex min-h-11 select-none items-center justify-center gap-2 rounded-control px-[1.1rem] font-bold tracking-[-0.01em] transition-[transform,background-color,color,border-color,opacity] duration-[160ms] ease-out-soft active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-55 border border-line bg-card text-ink hover:[&:not(:disabled)]:border-accent-30 hover:[&:not(:disabled)]:bg-accent-5 mt-4" onClick={() => void studio.refetch()}>
              {tr("Try again")}
            </button>
          }
        />
      </StudioFrame>
    );
  }

  const data = studio.data;
  if (!data || data.vibes.length === 0) {
    return (
      <StudioFrame title={tr("Vibe studio")}>
        <Blank
          top=""
          icon={<ChartColumn className="size-[46px]" />}
          title={tr("Nothing of yours yet")}
          line="Put a Vibe up and its numbers are read here — who watched, who followed you, who skipped, and how long they stayed."
        />
      </StudioFrame>
    );
  }

  const { totals, days } = data;
  const mostSeen = data.vibes.reduce((top, item) => Math.max(top, item.looks), 0);

  return (
    <StudioFrame title={tr("Vibe studio")} subtitle={`The last ${days} days`}>
      <div className="lg:grid lg:grid-cols-12 lg:gap-x-10">
        <section className="lg:col-span-7">
          <StudioSplit watchers={totals.watchers} kept={totals.kept} unkept={totals.unkept} />
          <div className="mt-3">
            <Totals totals={totals} />
          </div>
        </section>

        <section className="lg:col-span-5">
          <div className="mb-3 mt-7 flex items-baseline justify-between gap-4 lg:mt-0">
            <h2 className="text-[13px] font-semibold text-ink">{tr("Your clips")}</h2>
            <p className="num text-[12px] tabular-nums text-dim">{count(data.vibes.length)}</p>
          </div>
          <div className="border-y border-line">
            {data.vibes.map((item) => (
              <ItemRow key={item.id} item={item} most={mostSeen} />
            ))}
          </div>
        </section>
      </div>
    </StudioFrame>
  );
}

function Totals({ totals }: { totals: VibeStudioNumbers }) {
  const nothing = totals.looks === 0 && totals.impressions === 0 && totals.watchers === 0;
  if (nothing) {
    return <p className="mt-4 text-[13px] text-dim">{tr("Nothing has reached your clips in this window.")}</p>;
  }
  return (
    <StudioFigures
      figures={[
        { label: "Looks", value: count(totals.looks), note: "times watched" },
        { label: "Plays", value: count(totals.plays), note: "presses" },
        { label: "Skips", value: count(totals.skips), note: "swiped away" },
        {
          label: "Average look",
          value: totals.avg_ms === null ? "Not measured" : vibeLengthText(totals.avg_ms),
          note: totals.avg_ms === null ? "nothing watched" : "per look",
          absent: totals.avg_ms === null,
        },
        { label: "Completed", value: count(totals.completes), note: "to the end" },
        { label: "Replays", value: count(totals.replays), note: "second runs" },
        { label: "Impressions", value: count(totals.impressions), note: "times drawn" },
        { label: "Reached", value: count(totals.reached), note: "people" },
      ]}
    />
  );
}

function ItemRow({ item, most }: { item: VibeStudioItem; most: number }) {
  const caption = item.caption.trim();
  const measured = item.outcome === "measured";
  const share = most > 0 ? Math.max(2, Math.round((item.looks / most) * 100)) : 0;
  return (
    <Link
      to={`/drops/vibes/studio/${item.id}`}
      className="flex items-center gap-3 border-b border-line py-3 last:border-b-0 transition-colors hover:bg-[color-mix(in_srgb,var(--ink)_3%,transparent)]"
    >
      <AuthedImage
        src={item.thumbnail}
        alt={caption || "Clip"}
        className="h-16 w-12 shrink-0 rounded-[10px] bg-surface-2 object-cover"
      />
      <div className="min-w-0 flex-1">
        <p className="truncate text-[13.5px] font-medium">{caption || "Untitled"}</p>
        {measured ? (
          <p className="mt-0.5 truncate text-[11.5px] text-dim">
            {`${vibeCountText(item.watchers, "watcher", "watchers")} · ${vibeCountText(
              item.kept,
              "followed you",
              "followed you",
            )} · ${vibeLengthText(item.avg_ms)} a look`}
          </p>
        ) : (
          <p className="mt-0.5 line-clamp-2 text-[11.5px] leading-[1.35] text-dim">
            {item.why || "No data yet"}
          </p>
        )}
      </div>
      {measured ? (
        <div className="w-[84px] shrink-0">
          <div
            className="h-1 overflow-hidden rounded-full"
            style={{ backgroundColor: "color-mix(in srgb, var(--ink) 10%, transparent)" }}
            aria-hidden
          >
            <span
              className="block h-full rounded-full"
              style={{
                width: `${share}%`,
                backgroundColor: "color-mix(in srgb, var(--accent) 60%, transparent)",
              }}
            />
          </div>
          <p className="num mt-1.5 text-end text-[11.5px] tabular-nums text-dim">{count(item.looks)}</p>
        </div>
      ) : (
        <p className="shrink-0 text-[11.5px] text-dim">{tr("No data")}</p>
      )}
    </Link>
  );
}

function StudioItem({ id }: { id: string }) {
  const studio = useQuery({
    queryKey: ["vibe-studio-item", id],
    queryFn: () => dropsService.studioItem(id),
  });

  const audience = useQuery({
    queryKey: ["vibe-studio-audience", id],
    queryFn: () => dropsService.studioAudience(id),
    retry: false,
  });

  const caption = studio.data?.item.caption.trim();
  const title = caption || "Clip";

  if (studio.isLoading) {
    return (
      <StudioFrame title={title}>
        <div className="flex justify-center py-20">
          <span className="size-5 animate-spin rounded-full border-2 border-accent border-t-transparent" />
        </div>
      </StudioFrame>
    );
  }

  if (studio.isError) {
    const gone = studio.error instanceof ApiError && studio.error.status === 404;
    return (
      <StudioFrame title={title}>
        <Blank
          top=""
          icon={<CloudOff className="size-[46px]" />}
          title={gone ? "That clip is gone" : "No answer from the server"}
          line={gone ? "It may have been taken down." : errorMessage(studio.error)}
          action={
            <button type="button" className="inline-flex min-h-11 select-none items-center justify-center gap-2 rounded-control px-[1.1rem] font-bold tracking-[-0.01em] transition-[transform,background-color,color,border-color,opacity] duration-[160ms] ease-out-soft active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-55 border border-line bg-card text-ink hover:[&:not(:disabled)]:border-accent-30 hover:[&:not(:disabled)]:bg-accent-5 mt-4" onClick={() => void studio.refetch()}>
              {tr("Try again")}
            </button>
          }
        />
      </StudioFrame>
    );
  }

  if (!studio.data) return null;

  return (
    <StudioFrame title={title}>
      <VibeStudioRead
        item={studio.data.item}
        days={studio.data.days}
        layout="columns"
        chart={audience.data ? <VibeStudioAudienceChart audience={audience.data} /> : null}
      />
    </StudioFrame>
  );
}