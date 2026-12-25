import { AuthedImage } from "@/components/media/Media";
import { cn } from "@/utils/cn";
import { count } from "@/utils/format";
import { tr } from "@/i18n/live";

export interface VibeStudioRates {
  skip: number | null;
  completion: number | null;
  replay: number | null;
  keep: number | null;
  impression_keep: number | null;
}

export interface VibeStudioNumbers {
  watchers: number;
  kept: number;
  unkept: number;
  looks: number;
  plays: number;
  skips: number;
  completes: number;
  replays: number;
  rewinds: number;
  pauses: number;
  watched_ms: number;
  avg_ms: number | null;
  avg_stayed_ms: number | null;
  impressions: number;
  reached: number;
  kept_impressions: number;
  unkept_impressions: number;
  swipes: number;
  avg_swipe_ms: number | null;
  rates: VibeStudioRates;
}

export interface VibeStudioItem extends VibeStudioNumbers {
  id: string;
  caption: string;
  music: string;
  created_at: string;
  thumbnail: string | null;
  duration_ms: number | null;
  views: number;
  likes: number;
  comments: number;
  shares: number;
  outcome: "measured" | "no_data" | string;
  why: string;
}

export interface VibeStudioList {
  days: number;
  since: string;
  totals: VibeStudioNumbers;
  vibes: VibeStudioItem[];
}

export interface VibeStudioDetail {
  days: number;
  since: string;
  item: VibeStudioItem;
}

export interface VibeStudioDay {
  day: string;
  watchers: number;
  looks: number;
  completes: number;
  skips: number;
  watched_ms: number;
  avg_ms: number | null;
  impressions: number;
  reached: number;
  future: boolean;
}

export interface VibeStudioAudience {
  id: string;
  days: number;
  since: string;
  series: VibeStudioDay[];
}

export function vibeLengthText(ms: number | null | undefined, absent = "—"): string {
  if (ms === null || ms === undefined) return absent;
  const seconds = Math.max(0, Math.floor(ms / 1000));
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const tail = String(seconds % 60).padStart(2, "0");
  return hours === 0 ? `${minutes}:${tail}` : `${hours}:${String(minutes).padStart(2, "0")}:${tail}`;
}

export function vibeRateText(value: number | null | undefined, absent = "—"): string {
  return value === null || value === undefined ? absent : `${Math.round(value * 100)}%`;
}

export function vibeCountText(value: number, one: string, many: string): string {
  return value === 1 ? `1 ${one}` : `${count(value)} ${many}`;
}

export function sinceText(at: string): string {
  const when = new Date(at);
  if (Number.isNaN(when.getTime())) return "";
  const days = Math.floor((Date.now() - when.getTime()) / 86_400_000);
  if (days <= 0) return "Up today";
  if (days === 1) return "Up yesterday";
  if (days < 30) return `Up ${days} days ago`;
  return `Up on ${at.slice(0, 10)}`;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function dayText(value: string): string {
  const when = new Date(`${value}T00:00:00`);
  if (Number.isNaN(when.getTime())) return value;
  return `${when.getDate()} ${MONTHS[when.getMonth()]}`;
}

export interface StudioFigure {
  label: string;
  value: string;
  note: string;
  absent?: boolean;
}

function SectionTitle({ children, first }: { children: React.ReactNode; first?: boolean }) {
  return (
    <h2
      className={cn(
        "mb-3 text-[13px] font-semibold text-ink",
        first ? "mt-0" : "mt-7",
      )}
    >
      {children}
    </h2>
  );
}

function figureAt(value: number | null, make: (number: number) => string, note: string, label: string, absentNote: string): StudioFigure {
  const absent = value === null || value === undefined;
  return {
    label,
    value: absent ? "Not measured" : make(value),
    note: absent ? absentNote : note,
    absent,
  };
}

function FigureRow({ figure }: { figure: StudioFigure }) {
  return (
    <div className="flex items-center gap-4 px-4 py-2.5">
      <div className="min-w-0 flex-1">
        <p className="text-[13px] font-medium">{figure.label}</p>
        <p className="mt-px text-[11px] leading-[1.3] text-dim">{figure.note}</p>
      </div>
      <p
        className={cn(
          "num shrink-0 text-end tabular-nums",
          figure.absent ? "text-[12px] text-dim" : "text-[15px] font-semibold",
        )}
      >
        {figure.value}
      </p>
    </div>
  );
}

export function StudioFigures({ figures }: { figures: StudioFigure[] }) {
  if (!figures.length) return null;
  const half = Math.ceil(figures.length / 2);
  const halves = figures.length >= 6 ? [figures.slice(0, half), figures.slice(half)] : [figures];
  return (
    <div className="overflow-hidden rounded-[16px] border border-line bg-card md:grid md:grid-cols-2">
      {halves.map((run, index) => (
        <div
          key={index}
          className={cn("divide-y divide-line", index === 1 && "md:border-s md:border-line")}
        >
          {run.map((figure) => (
            <FigureRow key={figure.label} figure={figure} />
          ))}
        </div>
      ))}
    </div>
  );
}

export function StudioSplit({
  watchers,
  kept,
  unkept,
}: {
  watchers: number;
  kept: number;
  unkept: number;
}) {
  if (watchers <= 0) {
    return <p className="text-[13px] text-dim">{tr("Nobody has watched this in the window.")}</p>;
  }
  const share = kept + unkept > 0 ? Math.max(1, Math.round((kept / (kept + unkept)) * 100)) : 0;
  return (
    <div className="rounded-[16px] border border-line bg-card p-4 md:p-5">
      <div className="flex items-baseline justify-between gap-4">
        <p className="text-[12px] font-semibold text-dim">{tr("Who watched")}</p>
        <p className="num text-[12px] tabular-nums text-dim">
          {vibeCountText(watchers, "person", "people")}
        </p>
      </div>
      <div className="mt-3 grid grid-cols-2 gap-6">
        <div className="min-w-0">
          <p className="num text-[30px] font-bold leading-none tabular-nums">{count(kept)}</p>
          <p className="mt-2 truncate text-[12px]">
            <span className="font-semibold text-accent">{tr("Following you")}</span>
          </p>
          <p className="mt-px text-[11px] text-dim">{tr("people who follow you")}</p>
        </div>
        <div className="min-w-0">
          <p className="num text-[30px] font-bold leading-none tabular-nums">{count(unkept)}</p>
          <p className="mt-2 truncate text-[12px]">
            <span className="font-semibold text-dim">{tr("Not following you")}</span>
          </p>
          <p className="mt-px text-[11px] text-dim">{tr("everybody else")}</p>
        </div>
      </div>
      <div
        className="mt-4 flex h-1.5 overflow-hidden rounded-full"
        style={{ backgroundColor: "color-mix(in srgb, var(--ink) 10%, transparent)" }}
        role="img"
        aria-label={`${count(kept)} following you, ${count(unkept)} not following`}
      >
        <span className="h-full bg-accent" style={{ width: `${share}%` }} />
      </div>
    </div>
  );
}

function Head({ item }: { item: VibeStudioItem }) {
  const caption = item.caption.trim();
  return (
    <div className="flex items-start gap-4">
      <AuthedImage
        src={item.thumbnail}
        alt={caption || "Clip"}
        loading="eager"
        className="h-[132px] w-[96px] shrink-0 rounded-[16px] bg-surface-2 object-cover"
      />
      <div className="min-w-0 flex-1 pt-0.5">
        <p className="text-[19px] font-semibold leading-[1.25] tracking-[-0.01em]">
          {caption || "Untitled"}
        </p>
        {item.music.trim() ? (
          <p className="mt-1.5 truncate text-[12.5px] text-dim">{item.music.trim()}</p>
        ) : null}
        <p className="mt-2 text-[12px] text-dim">{sinceText(item.created_at)}</p>
      </div>
    </div>
  );
}

export function VibeStudioRead({
  item,
  days = 0,
  chart,
  layout = "stack",
}: {
  item: VibeStudioItem;
  days?: number;
  chart?: React.ReactNode;
  layout?: "stack" | "columns";
}) {
  const duration = item.duration_ms;
  const measured = item.outcome === "measured";
  const columns = layout === "columns";
  const rate = (label: string, value: number | null, of: string) =>
    figureAt(value === null || value === undefined ? null : value * 100, (n) => `${Math.round(n)}%`, of, label, of);

  return (
    <div className={columns ? "lg:grid lg:grid-cols-12 lg:gap-x-10" : undefined}>
      <div className={columns ? "lg:col-span-7" : undefined}>
        <Head item={item} />
        {!measured ? (
          <p className="mt-3 text-[13px] leading-[1.45] text-dim">
            {item.why || "Nothing has reached this clip yet."}
          </p>
        ) : null}

        <div className="mt-5">
          <StudioSplit watchers={item.watchers} kept={item.kept} unkept={item.unkept} />
        </div>

        {chart ? <div className="mt-7">{chart}</div> : null}

        <SectionTitle>{tr("Watching")}</SectionTitle>
        <StudioFigures
          figures={[
            { label: "Watchers", value: count(item.watchers), note: "people" },
            { label: "Looks", value: count(item.looks), note: "times watched" },
            { label: "Plays", value: count(item.plays), note: "presses" },
            { label: "Replays", value: count(item.replays), note: "second runs" },
            { label: "Completed", value: count(item.completes), note: "to the end" },
            { label: "Skips", value: count(item.skips), note: "swiped away" },
            figureAt(item.avg_ms, vibeLengthText, "per look", "Average look", "nothing watched"),
            figureAt(item.avg_stayed_ms, vibeLengthText, "past the swipe", "Average kept look", "nothing stayed"),
            figureAt(item.watched_ms, vibeLengthText, "all looks added up", "Watched for", "nothing watched"),
            { label: "Rewinds", value: count(item.rewinds), note: "went back" },
            { label: "Pauses", value: count(item.pauses), note: "stopped" },
            { label: "Swipes", value: count(item.swipes), note: "left early" },
            figureAt(item.avg_swipe_ms, vibeLengthText, "before leaving", "Average swipe", "nobody swiped"),
            ...(duration && duration > 0
              ? [{ label: "Clip length", value: vibeLengthText(duration), note: "as uploaded" }]
              : []),
          ]}
        />

        <SectionTitle>{tr("Shown")}</SectionTitle>
        <StudioFigures
          figures={[
            { label: "Impressions", value: count(item.impressions), note: "times drawn" },
            { label: "Reached", value: count(item.reached), note: "people" },
            { label: "By followers", value: count(item.kept_impressions), note: "drawn for people who follow you" },
            { label: "By others", value: count(item.unkept_impressions), note: "drawn for everybody else" },
          ]}
        />
      </div>

      <div className={columns ? "lg:col-span-5" : undefined}>
        <SectionTitle first={columns}>{tr("Rates")}</SectionTitle>
        <StudioFigures
          figures={[
            rate("Followed you", item.rates.keep, "of the people who watched"),
            rate("Skip", item.rates.skip, "of the plays"),
            rate("Completion", item.rates.completion, "of the looks"),
            rate("Replay", item.rates.replay, "of the looks"),
            rate("Followed per impression", item.rates.impression_keep, "of the times it was drawn"),
          ]}
        />

        <SectionTitle>{tr("On the clip")}</SectionTitle>
        <StudioFigures
          figures={[
            { label: "Views", value: count(item.views), note: "lifetime" },
            { label: "Felt", value: count(item.likes), note: "lifetime" },
            { label: "Comments", value: count(item.comments), note: "lifetime" },
            { label: "Shares", value: count(item.shares), note: "lifetime" },
          ]}
        />

        {days > 0 ? (
          <p className="mt-4 text-[11.5px] leading-[1.45] text-dim">
            {`Every number above except the four on the clip is the last ${days} days — as far back as the app keeps a look.`}
          </p>
        ) : null}
      </div>
    </div>
  );
}

export function VibeStudioAudienceChart({ audience }: { audience: VibeStudioAudience }) {
  const measured = audience.series.some((day) => day.looks > 0 || day.watchers > 0);
  const most = audience.series.reduce((top, day) => Math.max(top, day.looks), 0);
  const busiest = audience.series.find((day) => day.looks === most && most > 0);
  const first = audience.series[0];
  const last = audience.series[audience.series.length - 1];
  const total = audience.series.reduce((sum, day) => sum + day.looks, 0);

  return (
    <div>
      <SectionTitle first>{`Looks · last ${audience.days} days`}</SectionTitle>
      {measured ? (
        <>
          <div className="relative h-[124px]">
            <div className="absolute inset-x-0 bottom-0 h-px bg-line" aria-hidden />
            <div
              className="flex h-full items-end gap-[2px]"
              role="img"
              aria-label={tr("Looks on each day of the window")}
            >
              {audience.series.map((day) => (
                <div
                  key={day.day}
                  className="flex h-full flex-1 items-end"
                  title={
                    day.future
                      ? `${dayText(day.day)}: not yet`
                      : `${dayText(day.day)}: ${vibeCountText(day.looks, "look", "looks")} · ${vibeCountText(day.watchers, "watcher", "watchers")}`
                  }
                >
                  <div
                    className="w-full rounded-t-[2px]"
                    style={{
                      height: day.future || most === 0 ? 2 : 3 + (day.looks / most) * 108,
                      backgroundColor:
                        day.future || most === 0
                          ? "color-mix(in srgb, var(--ink) 8%, transparent)"
                          : day === busiest
                            ? "var(--accent)"
                            : "color-mix(in srgb, var(--ink) 16%, transparent)",
                    }}
                  />
                </div>
              ))}
            </div>
          </div>
          <div className="mt-2 flex justify-between text-[11px] text-dim">
            <span>{first ? dayText(first.day) : ""}</span>
            <span>{last ? dayText(last.day) : ""}</span>
          </div>
          <p className="mt-3 text-[12px] leading-[1.45] text-dim">
            {busiest
              ? `${vibeCountText(total, "look", "looks")} across ${audience.days} days · busiest ${dayText(busiest.day)} with ${count(busiest.looks)}`
              : `${vibeCountText(total, "look", "looks")} across ${audience.days} days`}
          </p>
        </>
      ) : (
        <p className="text-[13px] text-dim">{tr("Nothing was watched in this window.")}</p>
      )}
    </div>
  );
}