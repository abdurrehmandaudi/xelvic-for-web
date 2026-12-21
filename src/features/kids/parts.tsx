import { Link } from "react-router-dom";
import {
  BookOpen,
  ChevronRight,
  Grid2x2,
  LayoutGrid,
  Music,
  Palette,
  Play,
  PlayCircle,
  Plus,
  Puzzle,
  StickyNote,
  Tv,
  Zap,
} from "lucide-react";
import { AuthedImage } from "@/components/media/Media";
import { cn } from "@/utils/cn";
import type { Drop } from "@/types/api";
import {
  KIDS_SHELVES,
  kidsDoor,
  kidsIsClip,
  kidsLength,
  kidsName,
  kidsPoster,
  type KidsShelfKey,
} from "./model";
import { LOOK, lookHeading } from "@/features/kids/style";
import { KID_ACTIVITIES } from "@/features/kids/activity";
import { tr } from "@/i18n/live";

const MARKS = {
  all: LayoutGrid,
  shorts: Zap,
  long: Tv,
  cartoons: Palette,
  stories: BookOpen,
  games: Puzzle,
} as const;

function authorOf(drop: Drop): string {
  return drop.author?.name || drop.author?.username || "";
}

export function KidsWordmark() {
  return (
    <span className="flex min-w-0 items-baseline gap-1.5" aria-label={tr("Kids World")}>
      <span aria-hidden className="text-[11px]" style={{ color: LOOK.yellow }}>
        ✦
      </span>
      <span className="truncate" style={lookHeading(24, LOOK.blue)}>
        {tr("Kids")}
      </span>
      <span className="truncate" style={lookHeading(24, LOOK.pink)}>
        {tr("World")}
      </span>
      <span aria-hidden className="text-[9px]" style={{ color: LOOK.pink }}>
        ✦
      </span>
    </span>
  );
}

export function KidsRoundMark({
  mark: Mark,
  label,
  onClick,
  onLongPress,
  size = 44,
  dot = false,
}: {
  mark: typeof LayoutGrid;
  label: string;
  onClick: () => void;
  onLongPress?: () => void;
  size?: number;
  dot?: boolean;
}) {
  return (
    <span className="relative inline-flex shrink-0">
      <button
        type="button"
        aria-label={label}
        title={label}
        onClick={onClick}
        onContextMenu={
          onLongPress
            ? (event) => {
                event.preventDefault();
                onLongPress();
              }
            : undefined
        }
        className="flex items-center justify-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E31B66]"
        style={{ width: size, height: size, background: LOOK.card, color: LOOK.ink }}
      >
        <Mark size={Math.round(size * 0.45)} aria-hidden />
      </button>
      {dot ? (
        <span
          aria-hidden
          className="absolute rounded-full"
          style={{
            width: 10,
            height: 10,
            top: 7,
            right: 7,
            background: LOOK.pink,
            boxShadow: `0 0 0 1.5px ${LOOK.card}`,
          }}
        />
      ) : null}
    </span>
  );
}

export function KidsStill({ drop, className }: { drop: Drop; className?: string }) {
  const poster = kidsPoster(drop);
  const clip = kidsIsClip(drop);
  const length = kidsLength(drop);
  return (
    <span className={cn("relative block size-full overflow-hidden", className)}>
      {poster ? (
        <AuthedImage src={poster} alt="" className="size-full" imgClassName="size-full object-cover" />
      ) : (
        <span className="flex size-full items-center justify-center" style={{ background: LOOK.sky }}>
          {clip ? (
            <PlayCircle size={30} color="rgba(35,49,77,0.3)" aria-hidden />
          ) : drop.kind === "image" ? (
            <Palette size={30} color="rgba(35,49,77,0.3)" aria-hidden />
          ) : drop.kind === "poll" ? (
            <Grid2x2 size={30} color="rgba(35,49,77,0.3)" aria-hidden />
          ) : drop.kind === "audio" || drop.kind === "sound" ? (
            <Music size={30} color="rgba(35,49,77,0.3)" aria-hidden />
          ) : (
            <StickyNote size={30} color="rgba(35,49,77,0.3)" aria-hidden />
          )}
        </span>
      )}
      {clip ? (
        <span className="absolute inset-0 grid place-items-center">
          <span className="grid size-9 place-items-center rounded-full" style={{ background: "rgba(0,0,0,0.38)" }}>
            <Play size={20} fill="#FFFFFF" color="#FFFFFF" aria-hidden />
          </span>
        </span>
      ) : null}
      {clip && length ? (
        <span
          className="absolute bottom-1.5 right-1.5 rounded-md px-1.5 py-0.5 text-[10px] font-bold text-white"
          style={{ background: "rgba(0,0,0,0.58)" }}
        >
          {length}
        </span>
      ) : null}
    </span>
  );
}

export function KidsWideCard({
  drop,
  onOpen,
}: {
  drop: Drop;
  onOpen?: (drop: Drop) => void;
}) {
  const name = kidsName(drop);
  const who = authorOf(drop);
  const label = [name, who].filter(Boolean).join(", ") || "A kids post";
  return (
    <Link
      to={kidsDoor(drop)}
      aria-label={label}
      title={label}
      className="group block min-w-0"
      onClick={
        onOpen
          ? (event) => {
              event.preventDefault();
              onOpen(drop);
            }
          : undefined
      }
    >
      <span className="block aspect-video overflow-hidden rounded-[14px]">
        <KidsStill drop={drop} />
      </span>
      {name ? (
        <span className="mt-1.5 line-clamp-2 block text-[12.5px] font-semibold" style={{ color: LOOK.ink }}>
          {name}
        </span>
      ) : null}
      {who ? (
        <span className="mt-0.5 block truncate text-[11px]" style={{ color: LOOK.dim }}>
          {who}
        </span>
      ) : null}
    </Link>
  );
}

export function KidsShortCard({
  drop,
  width = 138,
  fill = false,
  onOpen,
}: {
  drop: Drop;
  width?: number;
  fill?: boolean;
  onOpen?: (drop: Drop) => void;
}) {
  const name = kidsName(drop);
  const who = authorOf(drop);
  const label = [name, who].filter(Boolean).join(", ") || "A kids clip";
  return (
    <Link
      to={kidsDoor(drop)}
      aria-label={label}
      title={label}
      className={fill ? "group block w-full" : "group block shrink-0"}
      style={fill ? undefined : { width }}
      onClick={
        onOpen
          ? (event) => {
              event.preventDefault();
              onOpen(drop);
            }
          : undefined
      }
    >
      <span className="block aspect-[9/16] overflow-hidden rounded-[14px]">
        <KidsStill drop={drop} />
      </span>
      {name ? (
        <span className="mt-1.5 line-clamp-2 block text-[12.5px] font-semibold" style={{ color: LOOK.ink }}>
          {name}
        </span>
      ) : null}
      {who ? (
        <span className="mt-0.5 block truncate text-[11px]" style={{ color: LOOK.dim }}>
          {who}
        </span>
      ) : null}
    </Link>
  );
}

export function KidsChips({
  value,
  onChange,
  onGames,
}: {
  value: KidsShelfKey;
  onChange: (key: KidsShelfKey) => void;
  onGames: () => void;
}) {
  return (
    <div
      className="no-scrollbar flex gap-2 overflow-x-auto py-1 sm:grid sm:grid-cols-6 sm:gap-2.5 sm:overflow-visible"
      role="group"
      aria-label={tr("Kids shelves")}
    >
      {KIDS_SHELVES.map((shelf) => {
        const Mark = MARKS[shelf.key];
        const picked = shelf.key === value;
        return (
          <button
            key={shelf.key}
            type="button"
            aria-pressed={picked}
            onClick={() => (shelf.key === "games" ? onGames() : onChange(shelf.key))}
            className="flex h-[62px] w-[78px] shrink-0 flex-col items-center justify-center gap-1 rounded-2xl transition-colors focus-visible:outline-none focus-visible:ring-2 sm:h-[78px] sm:w-auto sm:gap-1.5 sm:rounded-[20px]"
            style={{
              background: picked ? LOOK.pink : LOOK.card,
              color: picked ? LOOK.card : LOOK.ink,
            }}
          >
            <Mark size={22} color={picked ? LOOK.card : LOOK.blue} aria-hidden />
            <span
              className="w-full px-1 text-center leading-[1.1]"
              style={{
                fontSize: 11,
                fontWeight: 700,
                display: "-webkit-box",
                WebkitLineClamp: 2,
                WebkitBoxOrient: "vertical",
                overflow: "hidden",
              }}
            >
              {shelf.label}
            </span>
          </button>
        );
      })}
    </div>
  );
}

export function KidsSectionHead({
  title,
  wash,
  mark,
  onSeeAll,
}: {
  title: string;
  wash: string;
  mark: typeof LayoutGrid;
  onSeeAll?: () => void;
}) {
  const Mark = mark;
  return (
    <div className="flex items-center gap-2">
      <span className="grid size-8 place-items-center rounded-[10px]" style={{ background: wash }}>
        <Mark size={18} color={LOOK.ink} aria-hidden />
      </span>
      <h2 className="min-w-0 flex-1 truncate" style={lookHeading("clamp(17px, 1.4vw, 21px)")}>
        {title}
      </h2>
      {onSeeAll ? (
        <button
          type="button"
          onClick={onSeeAll}
          className="flex shrink-0 items-center gap-0.5 rounded-lg px-1 py-1 text-[12px] font-extrabold focus-visible:outline-none focus-visible:ring-2"
          style={{ color: LOOK.pink }}
        >
          {tr("See all")}
          <ChevronRight size={15} aria-hidden />
        </button>
      ) : null}
    </div>
  );
}

export function KidsActivityStrip() {
  return (
    <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 sm:gap-2.5 md:grid-cols-6">
      {KID_ACTIVITIES.map((activity) => {
        const Mark = activity.icon;
        return (
          <Link
            key={activity.game}
            to={`/app/kids/play/${activity.game}`}
            aria-label={activity.label}
            title={activity.label}
            className="flex h-[92px] flex-col items-center justify-center gap-1.5 rounded-2xl transition-colors hover:brightness-[0.97] focus-visible:outline-none focus-visible:ring-2 sm:h-[104px]"
            style={{ background: activity.wash }}
          >
            <Mark size={26} color={LOOK.ink} aria-hidden />
            <span
              className="w-full px-1 text-center leading-[1.15]"
              style={{
                color: LOOK.ink,
                fontSize: 10.5,
                fontWeight: 700,
                display: "-webkit-box",
                WebkitLineClamp: 2,
                WebkitBoxOrient: "vertical",
                overflow: "hidden",
              }}
            >
              {activity.label}
            </span>
          </Link>
        );
      })}
    </div>
  );
}

export function KidsPillButton({
  children,
  onClick,
  background,
  foreground,
  icon,
}: {
  children: string;
  onClick: () => void;
  background: string;
  foreground: string;
  icon?: typeof Play;
}) {
  const Mark = icon;
  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex items-center gap-1 rounded-full px-3.5 py-2 text-[12.5px] font-extrabold focus-visible:outline-none focus-visible:ring-2"
      style={{ background, color: foreground }}
    >
      {children}
      {Mark ? <Mark size={17} aria-hidden /> : null}
    </button>
  );
}

export function KidsHero({ onStart, start }: { onStart: () => void; start: boolean }) {
  return (
    <div className="relative mt-2">
      <h1 className="sr-only">{tr("Kids Zone — Let’s Explore Kids World!")}</h1>
      <img
        src="/kids/kids-world-banner.png"
        alt="Watch, Learn, Play, Enjoy"
        width={2172}
        height={724}
        fetchPriority="high"
        draggable={false}
        className="block h-auto w-full select-none"
      />
      {/* The yellow button is part of the artwork. Scale its hit area with the image. */}
      <button
        type="button"
        disabled={!start}
        onClick={onStart}
        className={cn(
          "absolute left-[5.89%] top-[65.19%] h-[16.85%] w-[24.36%] rounded-full",
          "after:absolute after:inset-x-0 after:top-1/2 after:h-full after:min-h-11 after:-translate-y-1/2",
          "transition-colors enabled:hover:bg-white/15 enabled:active:bg-black/10 disabled:cursor-not-allowed",
          "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-800",
        )}
      >
        <span className="sr-only">{tr("Start Watching")}</span>
      </button>
    </div>
  );
}

export function KidsGrid({
  rows,
  portrait = false,
  onOpen,
}: {
  rows: Drop[];
  portrait?: boolean;
  onOpen?: (drop: Drop) => void;
}) {
  return (
    <div
      className={
        portrait
          ? "grid grid-cols-2 gap-x-2.5 gap-y-4 sm:grid-cols-3 md:grid-cols-5 lg:grid-cols-6"
          : "grid grid-cols-2 gap-x-2.5 gap-y-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5"
      }
    >
      {rows.map((drop) =>
        portrait ? (
          <KidsShortCard key={String(drop.id)} drop={drop} fill onOpen={onOpen} />
        ) : (
          <KidsWideCard key={String(drop.id)} drop={drop} onOpen={onOpen} />
        ),
      )}
    </div>
  );
}

export function KidsSkeleton() {
  return (
    <div className="grid animate-pulse grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5" aria-hidden>
      {Array.from({ length: 6 }).map((_, index) => (
        <div key={index} className="space-y-2">
          <div className="aspect-video rounded-[14px]" style={{ background: "rgba(255,255,255,0.7)" }} />
          <div className="h-3 w-4/5 rounded-full" style={{ background: "rgba(255,255,255,0.85)" }} />
          <div className="h-2.5 w-2/5 rounded-full" style={{ background: "rgba(255,255,255,0.85)" }} />
        </div>
      ))}
    </div>
  );
}

export function KidsNote({
  icon: Mark,
  title,
  line,
  action,
}: {
  icon: typeof LayoutGrid;
  title: string;
  line?: string;
  action?: { label: string; onClick: () => void };
}) {
  return (
    <div className="mt-4.5 rounded-[20px] border px-5 py-5 text-center" style={{ background: LOOK.card, borderColor: LOOK.line }}>
      <Mark size={40} color="rgba(35,49,77,0.3)" className="mx-auto" aria-hidden />
      <p className="mt-2.5 text-[15px] font-bold" style={{ color: LOOK.ink }}>
        {title}
      </p>
      {line ? (
        <p className="mt-1.5 text-[12.5px]" style={{ color: LOOK.dim }}>
          {line}
        </p>
      ) : null}
      {action ? (
        <button
          type="button"
          onClick={action.onClick}
          className="mt-3 inline-flex items-center gap-1 rounded-full px-4 py-2 text-[12.5px] font-extrabold text-white"
          style={{ background: LOOK.pink }}
        >
          <Plus size={15} aria-hidden />
          {action.label}
        </button>
      ) : null}
    </div>
  );
}
