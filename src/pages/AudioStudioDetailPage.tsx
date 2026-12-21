import type { ReactNode } from "react";
import { useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ChartLine, CloudOff, RefreshCw } from "lucide-react";
import { Blank } from "@/components/ui/Blank";
import { PageHeader } from "@/components/layout/Page";
import {
  audioService,
  type StudioAudience,
  type StudioComponent,
} from "@/services/audio.service";
import { count, duration } from "@/utils/format";
import { errorMessage } from "@/utils/errors";
import { weekSpan } from "@/features/audio/rows";
import {
  SHIMMER,
  STUDIO_RIGHTS,
  STUDIO_SUMS,
  StudioCover,
  TrendBand,
  keyWord,
  listenersText,
  noData,
  outcomeWord,
  playsText,
  rightWord,
  scoreText,
  sumText,
} from "@/features/audio/studio";
import { cn } from "@/utils/cn";
import { tr } from "@/i18n/live";

/**
 * One thing in the studio, opened — `AudioStudioItemScreen`.
 *
 * The whole feature is the honest absence, so the page is built around what it
 * refuses to draw. A row the trend engine has not scored carries no score and
 * no band — not a zero, not a dash — and says in the server's own sentence why
 * there is no number. A rate whose denominator was zero says "Not measured",
 * because "nobody listened" and "everybody who listened skipped" are opposite
 * facts and a nought per cent would state the second. Who used an uploaded
 * sound cannot be known at all: `used_by.countries` is null there rather than
 * an empty list, and null is drawn as "Not recorded", never as "None yet".
 *
 * Two asks, and the second is not allowed to take the first away: the audience
 * is fetched after the studio read succeeds, and its failure leaves every
 * number above it standing. The whole page is one's own — somebody else's id
 * is a 404 from the service — and it says so instead of pretending.
 */

const RATES = [
  { key: "completion", label: "Completion" },
  { key: "skip", label: "Skip" },
  { key: "replay", label: "Replay" },
];

export function AudioStudioDetailPage() {
  const { itemId = "" } = useParams();

  const read = useQuery({
    queryKey: ["audio-studio", itemId],
    queryFn: () => audioService.studioDetail(itemId),
    enabled: Boolean(itemId),
    staleTime: 30_000,
  });

  const audience = useQuery({
    queryKey: ["audio-studio-audience", itemId],
    queryFn: () => audioService.studioAudience(itemId),
    enabled: Boolean(itemId) && read.isSuccess,
    staleTime: 30_000,
    retry: false,
  });

  const item = read.data?.item;
  const totals = read.data?.totals ?? {};
  const rates = read.data?.rates ?? {};
  const components = read.data?.components ?? [];
  const usedBy = read.data?.used_by;
  const standing = read.data?.standing;
  const rights = read.data?.rights ?? {};
  const measured = item?.score != null;
  const restricted = STUDIO_RIGHTS.filter((name) => rights[name] === false);

  const refresh = (
    <button
      type="button"
      onClick={() => {
        void read.refetch();
        if (audience.data) void audience.refetch();
      }}
      aria-label={tr("Refresh")} title={tr("Refresh")}
      className="inline-flex size-9 items-center justify-center rounded-full text-dim transition-colors duration-150 hover:bg-ink-6 hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
    >
      <RefreshCw
        className={cn(
          "size-[17px]",
          (read.isFetching || audience.isFetching) && "animate-spin",
        )}
        aria-hidden
      />
    </button>
  );

  return (
    <div className="min-h-dvh pb-[calc(100px+env(safe-area-inset-bottom,0px))] md:pb-28">
      <PageHeader title={tr("Studio")} back actions={refresh} />

      <div className="mx-auto w-full max-w-[1240px] px-4 md:px-7">
        {read.isLoading ? (
          <DetailSkeleton />
        ) : read.isError ? (
          <Blank
            icon={<CloudOff className="size-[46px]" />}
            title={tr("No answer")}
            line={errorMessage(read.error)}
            action={
              <button
                type="button"
                className="mt-4 inline-flex h-10 items-center justify-center rounded-full border border-line bg-card px-4 text-[13px] font-semibold text-ink transition-colors duration-150 hover:bg-[color-mix(in_srgb,var(--ink)_4%,transparent)]"
                onClick={() => void read.refetch()}
              >
                {tr("Try again")}
              </button>
            }
          />
        ) : !item ? (
          <Blank
            icon={<ChartLine className="size-[46px]" />}
            title={tr("That audio is gone")}
            line="It may have been taken down."
          />
        ) : (
          <>
            <section className="mt-4 rounded-[18px] border border-line bg-card p-4 sm:p-5">
              <div className="flex items-start gap-4">
                <StudioCover item={item} size={88} radius={18} />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] text-dim">
                    <span className="rounded-full border border-line px-2 py-0.5 font-semibold">
                      {item.kind === "sound" ? "Sound" : "Track"}
                    </span>
                    {item.duration ? (
                      <span className="tabular-nums">
                        {duration(item.duration)}
                      </span>
                    ) : null}
                  </div>
                  <h1 className="mt-2 text-[22px] font-semibold leading-[1.15] tracking-[-0.02em] sm:text-[25px]">
                    {item.title}
                  </h1>
                  {item.artist ? (
                    <p className="mt-1 truncate text-[13px] text-dim">
                      {item.artist}
                    </p>
                  ) : null}
                  <p className="mt-3 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[12px] text-dim">
                    <span className="font-medium tabular-nums text-ink">
                      {playsText(item.plays)}
                    </span>
                    <span aria-hidden>·</span>
                    <span>{listenersText(item.listeners)}</span>
                  </p>
                </div>
              </div>
            </section>

            <div className="mt-4 grid items-start gap-4 lg:grid-cols-2 xl:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)]">
              <div className="space-y-4">
                {STUDIO_SUMS.some((sum) => totals[sum.key] != null) ? (
                  <Section title={tr("Lifetime")}>
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
                      {STUDIO_SUMS.filter(
                        (sum) => totals[sum.key] != null,
                      ).map((sum) => (
                        <div
                          key={sum.key}
                          className="rounded-[12px] bg-[color-mix(in_srgb,var(--ink)_4%,transparent)] px-3 py-2.5"
                        >
                          <p className="text-[16px] font-semibold leading-none tabular-nums">
                            {sumText(sum.key, totals[sum.key] ?? 0)}
                          </p>
                          <p className="mt-1.5 text-[11px] text-dim">
                            {sum.label}
                          </p>
                        </div>
                      ))}
                    </div>
                  </Section>
                ) : null}

                <Section title={tr("Trend read")}>
                  <div>
                    {measured ? (
                      <div className="flex items-end gap-2">
                        <p className="text-[32px] font-semibold leading-none tracking-[-0.03em] tabular-nums">
                          {scoreText(item.score!)}
                        </p>
                        <TrendBand stage={item.stage} className="mb-1" />
                      </div>
                    ) : (
                      <p className="text-[15px] font-semibold text-dim">
                        {outcomeWord(item.outcome)}
                      </p>
                    )}
                    <p className="mt-1.5 text-[11.5px] text-dim">{tr("Trend score")}</p>
                  </div>

                  {item.why ? (
                    <p className="mt-3 text-[12px] leading-[1.5] text-dim">
                      {item.why}
                    </p>
                  ) : null}

                  <div className="mt-4 space-y-3 border-t border-line pt-4">
                    {RATES.map((rate) => (
                      <Rate
                        key={rate.key}
                        label={rate.label}
                        value={rates[rate.key]}
                      />
                    ))}
                  </div>

                  {components.length ? (
                    <div className="mt-5 border-t border-line pt-4">
                      <p className="text-[11.5px] text-dim">{tr("What makes it up")}</p>
                      <div className="mt-1.5 divide-y divide-line">
                        {components.map((part) => (
                          <ComponentRow key={part.key} part={part} />
                        ))}
                      </div>
                    </div>
                  ) : null}
                </Section>
              </div>

              <div className="space-y-4">
                {audience.data ? <AudienceSection data={audience.data} /> : null}

                <Section title={tr("Used by")}>
                  {usedBy?.countries == null ? (
                    <p className="text-[12.5px] leading-[1.45] text-dim">
                      {usedBy?.why
                        ? `Not recorded. ${usedBy.why}`
                        : "Not recorded."}
                    </p>
                  ) : (
                    <>
                      <div className="grid grid-cols-2 gap-2">
                        <div className="rounded-[12px] bg-[color-mix(in_srgb,var(--ink)_4%,transparent)] px-3 py-2.5">
                          <p className="text-[16px] font-semibold leading-none tabular-nums">
                            {String(usedBy.creators ?? 0)}
                          </p>
                          <p className="mt-1.5 text-[11px] text-dim">{tr("Creators")}</p>
                        </div>
                        <div className="rounded-[12px] bg-[color-mix(in_srgb,var(--ink)_4%,transparent)] px-3 py-2.5">
                          <p className="text-[16px] font-semibold leading-none tabular-nums">
                            {String(usedBy.posts ?? 0)}
                          </p>
                          <p className="mt-1.5 text-[11px] text-dim">{tr("Posts")}</p>
                        </div>
                      </div>
                      <p className="mt-2.5 text-[12px] leading-[1.45] text-dim">
                        {tr("Countries:")}{" "}
                        {usedBy.countries.length
                          ? usedBy.countries.join(", ")
                          : "None yet"}
                      </p>
                    </>
                  )}
                </Section>

                {standing?.week ? (
                  <Section title={tr("This week")}>
                    <div className="flex items-baseline gap-2">
                      <p className="text-[22px] font-semibold leading-none tabular-nums">
                        {count(standing.points ?? 0)}
                      </p>
                      <span className="text-[11.5px] text-dim">{tr("points")}</span>
                    </div>
                    {weekSpan(standing.week) ? (
                      <p className="mt-1.5 text-[11.5px] text-dim">
                        {tr("Week of")} {weekSpan(standing.week)}
                      </p>
                    ) : null}
                  </Section>
                ) : null}

                {restricted.length ? (
                  <Section title={tr("Not available")}>
                    <ul className="space-y-1">
                      {restricted.map((name) => (
                        <li key={name} className="text-[12.5px] text-dim">
                          {rightWord(name)}
                        </li>
                      ))}
                    </ul>
                  </Section>
                ) : null}
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

function Section({
  title,
  meta,
  className,
  children,
}: {
  title: string;
  meta?: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section
      className={cn(
        "rounded-[18px] border border-line bg-card p-4 sm:p-5",
        className,
      )}
    >
      <div className="mb-3 flex items-baseline justify-between gap-3">
        <h2 className="min-w-0 truncate text-[15px] font-semibold">{title}</h2>
        {meta ? (
          <span className="shrink-0 text-[11.5px] text-dim">{meta}</span>
        ) : null}
      </div>
      {children}
    </section>
  );
}

function Rate({ label, value }: { label: string; value?: number | null }) {
  const percent = value == null ? null : Math.round(value * 100);
  return (
    <div>
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-[12.5px] font-medium">{label}</span>
        <span
          className={cn(
            "text-[12.5px] tabular-nums",
            percent == null ? "text-dim" : "font-semibold",
          )}
        >
          {percent == null ? "Not measured" : `${percent}%`}
        </span>
      </div>
      <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-[color-mix(in_srgb,var(--ink)_8%,transparent)]">
        {percent != null ? (
          <span
            className="block h-full rounded-full bg-accent"
            style={{ width: `${percent}%` }}
          />
        ) : null}
      </div>
    </div>
  );
}

function ComponentRow({ part }: { part: StudioComponent }) {
  const short = noData(part.outcome);
  const weight = part.weight ?? 0;
  return (
    <div className="py-2.5">
      <div className="flex items-baseline gap-2">
        <span className="min-w-0 flex-1 truncate text-[12.5px] font-medium">
          {keyWord(part.key)}
        </span>
        {!short && weight !== 0 ? (
          <span className="shrink-0 text-[11px] tabular-nums text-dim">
            {tr("weight")} {scoreText(weight)}
          </span>
        ) : null}
        <span
          className={cn(
            "shrink-0 text-[12.5px] tabular-nums",
            short ? "text-dim" : "font-semibold",
          )}
        >
          {short ? outcomeWord(part.outcome) : scoreText(part.value ?? 0)}
        </span>
      </div>
      {part.why ? (
        <p className="mt-1 text-[11.5px] leading-[1.4] text-dim">{part.why}</p>
      ) : null}
    </div>
  );
}

function AudienceSection({ data }: { data: StudioAudience }) {
  const days = data.days ?? [];
  const most = days.reduce((top, day) => Math.max(top, day.starts ?? 0), 0);
  const starts =
    typeof data.totals?.starts === "number"
      ? data.totals.starts
      : days.reduce((sum, day) => sum + (day.starts ?? 0), 0);
  const dense = days.length > 10;

  return (
    <Section title={tr("Audience")} meta={`Last ${data.window?.days ?? 0} days`}>
      {data.outcome === "measured" && days.length ? (
        <>
          <div className="flex items-baseline gap-2">
            <p className="text-[22px] font-semibold leading-none tabular-nums">
              {count(starts)}
            </p>
            <span className="text-[11.5px] text-dim">{tr("starts")}</span>
          </div>

          <div className="mt-3 border-b border-line pb-px">
            <div className="flex h-[88px] items-end gap-1">
              {days.map((day) => {
                const value = day.starts ?? 0;
                const height = most === 0 ? 2 : Math.max(2, (value / most) * 84);
                return (
                  <span
                    key={day.day}
                    title={`${day.day}: ${count(value)} starts`}
                    className={cn(
                      "min-w-0 flex-1 rounded-t-[3px]",
                      most > 0 && value === most
                        ? "bg-accent"
                        : "bg-[color-mix(in_srgb,var(--accent)_45%,transparent)]",
                    )}
                    style={{ height }}
                  />
                );
              })}
            </div>
          </div>

          <div className="mt-1.5 flex gap-1">
            {days.map((day, index) => (
              <span
                key={day.day}
                className="min-w-0 flex-1 text-center text-[9.5px] tabular-nums text-dim"
              >
                {dense && index % 2 === 1 ? "" : Number(day.day.slice(-2)) || ""}
              </span>
            ))}
          </div>
        </>
      ) : (
        <p className="text-[12.5px] text-dim">
          {tr("Nothing was heard in this window.")}
        </p>
      )}

      <div className="mt-4 border-t border-line pt-3">
        <p className="text-[11.5px] text-dim">{tr("Where they are")}</p>
        <p className="mt-1 text-[12px] leading-[1.45] text-dim">
          {data.countries?.why
            ? `Not recorded. ${data.countries.why}`
            : "Not recorded."}
        </p>
      </div>
    </Section>
  );
}

function DetailSkeleton() {
  return (
    <div aria-hidden className="pt-4">
      <div className="rounded-[18px] border border-line bg-card p-4 sm:p-5">
        <div className="flex items-start gap-4">
          <span className={cn(SHIMMER, "size-[88px] rounded-[18px]")} />
          <div className="min-w-0 flex-1 pt-1">
            <span className={cn(SHIMMER, "block h-3 w-16")} />
            <span className={cn(SHIMMER, "mt-2.5 block h-6 w-2/3")} />
            <span className={cn(SHIMMER, "mt-2 block h-3 w-1/3")} />
            <span className={cn(SHIMMER, "mt-3 block h-3 w-1/2")} />
          </div>
        </div>
      </div>

      <div className="mt-4 grid items-start gap-4 lg:grid-cols-2 xl:grid-cols-[minmax(0,1.65fr)_minmax(0,1fr)]">
        <div className="space-y-4">
          <div className="rounded-[18px] border border-line bg-card p-4 sm:p-5">
            <span className={cn(SHIMMER, "block h-4 w-24")} />
            <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
              {Array.from({ length: 10 }).map((_, index) => (
                <div
                  key={index}
                  className="rounded-[12px] bg-[color-mix(in_srgb,var(--ink)_4%,transparent)] px-3 py-2.5"
                >
                  <span className={cn(SHIMMER, "block h-4 w-10")} />
                  <span className={cn(SHIMMER, "mt-2 block h-2.5 w-14")} />
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-[18px] border border-line bg-card p-4 sm:p-5">
            <span className={cn(SHIMMER, "block h-4 w-24")} />
            <span className={cn(SHIMMER, "mt-3 block h-8 w-20")} />
            <div className="mt-4 space-y-3">
              {[0, 1, 2].map((key) => (
                <div key={key}>
                  <span className={cn(SHIMMER, "block h-3 w-1/3")} />
                  <span className={cn(SHIMMER, "mt-2 block h-1.5 w-full")} />
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="space-y-4">
          <div className="rounded-[18px] border border-line bg-card p-4 sm:p-5">
            <span className={cn(SHIMMER, "block h-4 w-24")} />
            <div className="mt-4 flex h-[88px] items-end gap-1">
              {[42, 68, 34, 88, 56, 20, 74].map((height, index) => (
                <span
                  key={index}
                  className={cn(SHIMMER, "min-w-0 flex-1 rounded-t-[3px]")}
                  style={{ height }}
                />
              ))}
            </div>
          </div>

          <div className="rounded-[18px] border border-line bg-card p-4 sm:p-5">
            <span className={cn(SHIMMER, "block h-4 w-20")} />
            <span className={cn(SHIMMER, "mt-3 block h-3 w-3/4")} />
            <span className={cn(SHIMMER, "mt-2 block h-3 w-1/2")} />
          </div>
        </div>
      </div>
    </div>
  );
}