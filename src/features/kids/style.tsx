import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { ChevronLeft, Clock3, Star, Trophy } from "lucide-react";
import { KID_LAST_LEVEL, clampLevel } from "@/features/kids/tuning";
import { tr } from "@/i18n/live";

export const LOOK = {
  sky: "#DDF1FF",
  hero: "#9BD7FF",
  card: "#FFFFFF",
  ink: "#23314D",
  dim: "#64748B",
  line: "#E3ECF6",
  pink: "#E31B66",
  pinkWash: "#FFE4F0",
  blue: "#2F6BFF",
  yellow: "#FFD54F",
  lilac: "#EDE6FF",
  mint: "#DFF5E7",
  peach: "#FFE9D9",
  lemon: "#FFF3CC",
};

export const KID = {
  sky: "#EAF4FF",
  card: "#FFFFFF",
  ink: "#2B2A46",
  line: "#D9E4F5",
  blue: "#2F6BFF",
  pink: "#FFD9E8",
  yellow: "#FFE9A6",
  green: "#CDEFD3",
  purple: "#DFD3FF",
  mint: "#C9F0EA",
  skyBlue: "#CFE3FF",
  peach: "#FFDCC7",
  sand: "#F3E3C3",
  ice: "#D3F0FF",
  lime: "#E4F5B6",
  lilac: "#E6DEFF",
  clay: "#F6DFD2",
  right: "#2FA36B",
  quiet: "#B9B9C6",
  gold: "#FFB300",
};

export const KID_PALETTE = [
  "#FF5A5F",
  "#FF9F1C",
  "#FFD23F",
  "#4CC38A",
  "#3A86FF",
  "#8367FF",
  "#FF6FB5",
  "#8B5E3C",
];

export function kidHeading(
  size: number | string,
  color: string = KID.ink,
  extra?: CSSProperties,
): CSSProperties {
  return {
    fontFamily: "Fredoka, Manrope Variable, ui-sans-serif, sans-serif",
    fontWeight: 700,
    fontSize: size,
    lineHeight: 1.05,
    letterSpacing: 0.2,
    color,
    ...extra,
  };
}

export function lookHeading(
  size: number | string,
  color: string = LOOK.ink,
  extra?: CSSProperties,
): CSSProperties {
  return {
    fontFamily: "Fredoka, Manrope Variable, ui-sans-serif, sans-serif",
    fontWeight: 700,
    fontSize: size,
    lineHeight: 1.08,
    letterSpacing: 0.1,
    color,
    ...extra,
  };
}

export function KidSticker({
  src,
  size = 64,
  className = "",
}: {
  src: string;
  size?: number | string;
  className?: string;
}) {
  return (
    <img
      src={src}
      alt=""
      aria-hidden
      draggable={false}
      loading="lazy"
      decoding="async"
      className={className}
      style={{ width: size, height: size, objectFit: "contain" }}
    />
  );
}

export function KidsStars({
  stars,
  size = 26,
  empty = KID.line,
}: {
  stars: number;
  size?: number;
  empty?: string;
}) {
  return (
    <span className="inline-flex items-center" aria-label={`${stars} of 3 stars`}>
      {[0, 1, 2].map((at) => (
        <Star
          key={at}
          size={size}
          strokeWidth={2}
          aria-hidden
          style={{
            color: at < stars ? KID.gold : empty,
            fill: at < stars ? KID.gold : "transparent",
          }}
        />
      ))}
    </span>
  );
}

export function KidsBar({
  title,
  onBack,
  actions,
}: {
  title: string;
  onBack: () => void;
  actions?: ReactNode;
}) {
  return (
    <div className="sticky top-0 z-20 flex h-14 items-center gap-2 bg-transparent px-2">
      <button
        type="button"
        onClick={onBack}
        aria-label={tr("Back")}
        title={tr("Back")}
        className="flex size-11 shrink-0 items-center justify-center rounded-full border-2 focus-visible:outline-none focus-visible:ring-2"
        style={{ borderColor: KID.line, background: KID.card, color: KID.ink }}
      >
        <ChevronLeft size={24} strokeWidth={2.6} aria-hidden />
      </button>
      <h1 className="min-w-0 flex-1 truncate text-center" style={kidHeading(24)}>
        {title}
      </h1>
      <span className="flex shrink-0 items-center">{actions}</span>
    </div>
  );
}

export function KidsShell({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className="min-h-dvh" style={{ background: KID.sky }}>
      <div className={`mx-auto w-full max-w-[1560px] px-3 pb-10 sm:px-5 lg:px-7 ${className}`}>
        {children}
      </div>
    </div>
  );
}

export function KidsMat({ children }: { children: ReactNode }) {
  return (
    <div className="mt-1 flex min-h-[calc(100dvh-8.5rem)] flex-col rounded-[28px] bg-white p-3 sm:p-5 lg:p-6">
      {children}
    </div>
  );
}

export function KidTimer({
  seconds,
  onDone,
}: {
  seconds: number;
  onDone: () => void;
}) {
  const [left, setLeft] = useState(seconds);
  const done = useRef(onDone);
  done.current = onDone;

  useEffect(() => {
    setLeft(seconds);
    const tick = window.setInterval(() => {
      setLeft((held) => {
        if (held > 1) return held - 1;
        window.clearInterval(tick);
        done.current();
        return 0;
      });
    }, 1000);
    return () => window.clearInterval(tick);
  }, [seconds]);

  return (
    <span
      role="timer"
      aria-live="off"
      className="inline-flex items-center gap-1.5 rounded-full px-3.5 py-2"
      style={{ background: KID.card, color: KID.ink, ...kidHeading(16) }}
    >
      <Clock3 size={18} color={KID.blue} aria-hidden />
      {left}s
    </span>
  );
}

export function KidsConfetti({ seed = 11 }: { seed?: number }) {
  const bits = useMemo(() => {
    let state = seed >>> 0;
    const roll = () => {
      state = (state * 1664525 + 1013904223) >>> 0;
      return state / 4294967296;
    };
    return Array.from({ length: 44 }, () => ({
      x: roll(),
      delay: roll() * 0.35,
      drift: (roll() - 0.5) * 0.16,
      size: 0.018 + roll() * 0.022,
      spin: (roll() - 0.5) * 4,
      color: KID_PALETTE[Math.floor(roll() * KID_PALETTE.length)],
    }));
  }, [seed]);

  return (
    <span aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
      {bits.map((bit, at) => (
        <span
          key={at}
          className="kid-confetti absolute"
          style={
            {
              left: `${bit.x * 100}%`,
              width: `${bit.size * 100}%`,
              aspectRatio: "1 / 0.55",
              borderRadius: 3,
              background: bit.color,
              animationDelay: `${bit.delay * 1500}ms`,
              "--kid-drift": `${bit.drift * 100}%`,
              "--kid-spin": `${bit.spin}turn`,
            } as CSSProperties
          }
        />
      ))}
    </span>
  );
}

export function KidWinPanel({
  level,
  stars,
  headline,
  sticker,
  detail,
  nextOpen = true,
  onNext,
  onPlayAgain,
  onAllLevels,
  seed = 3,
}: {
  level: number;
  stars: number;
  headline: string;
  sticker: string;
  detail?: ReactNode;
  nextOpen?: boolean;
  onNext: () => void;
  onPlayAgain: () => void;
  onAllLevels: () => void;
  seed?: number;
}) {
  const last = clampLevel(level) >= KID_LAST_LEVEL;
  return (
    <div className="absolute inset-0 z-10 overflow-y-auto" style={{ background: KID.sky }}>
      <KidsConfetti seed={seed} />
      <div className="relative mx-auto flex min-h-full w-full max-w-md flex-col items-center justify-center px-6 py-8 text-center">
        <KidSticker src={sticker} size={132} />
        <p className="mt-2.5" style={kidHeading(32)}>
          {headline}
        </p>
        <div className="mt-2">
          <KidsStars stars={stars} size={34} />
        </div>
        <p className="mt-1" style={kidHeading(15, KID.quiet)}>
          {stars} {tr("of 3 stars")}
        </p>
        {detail ? <div className="mt-2">{detail}</div> : null}
        <div className="mt-4 flex w-full max-w-[260px] flex-col items-stretch gap-2">
          {last ? (
            <p style={kidHeading(22, KID.right)}>{tr("Every level done!")}</p>
          ) : nextOpen ? (
            <button
              type="button"
              onClick={onNext}
              className="flex min-h-[52px] items-center justify-center rounded-full px-6 focus-visible:outline-none focus-visible:ring-2"
              style={{ ...kidHeading(18, "#FFFFFF"), background: KID.blue }}
            >
              {tr("Next level")}
            </button>
          ) : null}
          <button
            type="button"
            onClick={onPlayAgain}
            className="flex min-h-[48px] items-center justify-center rounded-full border-2 px-6 focus-visible:outline-none focus-visible:ring-2"
            style={{ ...kidHeading(17), borderColor: KID.line, background: KID.card }}
          >
            {tr("Play again")}
          </button>
          <button
            type="button"
            onClick={onAllLevels}
            className="min-h-[44px] rounded-full px-6 focus-visible:outline-none focus-visible:ring-2"
            style={kidHeading(16, KID.blue)}
          >
            {tr("All levels")}
          </button>
        </div>
      </div>
    </div>
  );
}

export function KidOutOfTime({
  sticker,
  onPlayAgain,
  onAllLevels,
}: {
  sticker: string;
  onPlayAgain: () => void;
  onAllLevels: () => void;
}) {
  return (
    <div className="absolute inset-0 z-10 flex items-center justify-center" style={{ background: KID.sky }}>
      <div className="mx-auto flex w-full max-w-md flex-col items-center px-6 text-center">
        <KidSticker src={sticker} size={120} />
        <p className="mt-2.5" style={kidHeading(32)}>
          Time&apos;s up
        </p>
        <p className="mt-1.5" style={kidHeading(16, KID.quiet)}>
          {tr("Try again — nothing is lost.")}
        </p>
        <div className="mt-4 flex flex-col items-stretch gap-2">
          <button
            type="button"
            onClick={onPlayAgain}
            className="flex min-h-[52px] items-center justify-center rounded-full px-8 text-white focus-visible:outline-none focus-visible:ring-2"
            style={{ ...kidHeading(18, "#FFFFFF"), background: KID.blue }}
          >
            {tr("Play again")}
          </button>
          <button
            type="button"
            onClick={onAllLevels}
            className="min-h-[44px] rounded-full px-6 focus-visible:outline-none focus-visible:ring-2"
            style={kidHeading(16, KID.blue)}
          >
            {tr("All levels")}
          </button>
        </div>
      </div>
    </div>
  );
}

export function KidTrophy({ size = 30 }: { size?: number }) {
  return <Trophy size={size} color={KID.gold} aria-hidden />;
}

export function KidBoard({
  children,
  status,
}: {
  children: ReactNode;
  status?: ReactNode;
}) {
  return (
    <div className="mx-auto w-full max-w-2xl px-4 pb-10">
      {status ? (
        <div className="flex min-h-11 items-center justify-between gap-3 pb-2">{status}</div>
      ) : null}
      {children}
    </div>
  );
}

export function KidPill({
  children,
  color = KID.ink,
}: {
  children: ReactNode;
  color?: string;
}) {
  return (
    <span
      className="inline-flex items-center rounded-full px-3.5 py-1.5"
      style={{ ...kidHeading(15, color), background: KID.card }}
    >
      {children}
    </span>
  );
}

export function KidProgressLine({ done, total }: { done: number; total: number }) {
  return (
    <span style={kidHeading(15, KID.quiet)}>
      {done} {tr("of")} {total}
    </span>
  );
}