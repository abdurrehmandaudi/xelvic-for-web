import { AuthedImage } from "@/components/media/Media";
import { CoverArt, seedOf } from "@/features/audio/parts";
import { count, duration } from "@/utils/format";
import { cn } from "@/utils/cn";

export const STUDIO_SUMS = [
  { key: "impressions", label: "Impressions" },
  { key: "starts", label: "Starts" },
  { key: "qualified", label: "Qualified" },
  { key: "completes", label: "Completes" },
  { key: "skips", label: "Skips" },
  { key: "replays", label: "Replays" },
  { key: "saves", label: "Saves" },
  { key: "shares", label: "Shares" },
  { key: "uses", label: "Uses" },
  { key: "listen_ms", label: "Listened" },
] as const;

export const STUDIO_RIGHTS = [
  "playable",
  "promotable",
  "savable",
  "shareable",
] as const;

const RIGHT_WORDS: Record<string, string> = {
  playable: "Not playable",
  promotable: "Not promotable",
  savable: "Not savable",
  shareable: "Not shareable",
};

export const SHIMMER =
  "relative overflow-hidden rounded-md bg-line-58 after:absolute after:inset-0 after:-translate-x-full after:animate-shimmer after:bg-skeleton after:content-['']";

export function scoreText(value: number) {
  return Number.isInteger(value) ? String(Math.round(value)) : value.toFixed(2);
}

export function outcomeWord(outcome: string | undefined) {
  const low = (outcome ?? "").trim().toLowerCase();
  if (low === "insufficient") return "Insufficient";
  if (low === "no_data" || low === "nodata") return "No data yet";
  if (low === "measured") return "Measured";
  return low || "Not measured";
}

export function bandWord(stage: string | undefined) {
  const low = (stage ?? "").trim().toLowerCase();
  if (low === "no_data" || low === "nodata") return "No data";
  if (low === "insufficient") return "Insufficient";
  if (!low) return "No data";
  return low[0].toUpperCase() + low.slice(1);
}

export function keyWord(key: string) {
  const words = key.replaceAll("_", " ").trim();
  if (!words) return "Trend";
  return words[0].toUpperCase() + words.slice(1);
}

export function noData(outcome: string | undefined) {
  const low = (outcome ?? "").trim().toLowerCase();
  return (
    low.includes("insufficient") ||
    low.includes("no_data") ||
    low.includes("nodata")
  );
}

export function rightWord(name: string) {
  return RIGHT_WORDS[name] ?? `Not ${name}`;
}

export function sumText(key: string, value: number) {
  return key === "listen_ms" ? duration(Math.round(value / 1000)) : count(value);
}

export function playsText(value: number | null | undefined) {
  const plays = value ?? 0;
  return `${count(plays)} ${plays === 1 ? "play" : "plays"}`;
}

export function listenersText(value: number | null | undefined) {
  if (value == null) return "Listeners not recorded";
  return `${count(value)} ${value === 1 ? "listener" : "listeners"}`;
}

export function TrendBand({
  stage,
  className,
}: {
  stage?: string;
  className?: string;
}) {
  if (!stage) return null;
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center rounded-full bg-[var(--accent-soft)] px-2 py-0.5 text-[10.5px] font-semibold text-accent",
        className,
      )}
    >
      {bandWord(stage)}
    </span>
  );
}

export function StudioCover({
  item,
  size,
  radius,
}: {
  item: {
    id: string;
    kind: string;
    seed?: number | null;
    cover?: {
      content_url?: string | null;
      thumbnail_url?: string | null;
    } | null;
  };
  size: number;
  radius?: number;
}) {
  const seed = seedOf(item.seed);
  if (item.kind !== "sound") {
    return <CoverArt seed={seed} size={size} radius={radius} />;
  }
  const src = item.cover?.thumbnail_url || item.cover?.content_url || null;
  return (
    <span
      className="relative block shrink-0 overflow-hidden"
      style={{ width: size, height: size, borderRadius: radius ?? size * 0.3 }}
    >
      <CoverArt seed={seed} size={size} radius={radius} />
      {src ? (
        <AuthedImage
          src={src}
          alt=""
          quiet
          className="absolute inset-0 size-full"
          imgClassName="size-full"
        />
      ) : null}
    </span>
  );
}