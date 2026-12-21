import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowDown, ArrowRight, EyeOff } from "lucide-react";
import { kidPackFor } from "@/features/kids/art";
import { patternPlan, patternStars, type PatternPlan } from "@/features/kids/tuning";
import type { KidGameProps } from "@/features/kids/games/types";
import { KID, KidSticker, KidTimer, kidHeading } from "@/features/kids/style";

interface PatternRound {
  target: string[];
  pool: string[];
}

const WIN_HEADLINE = "You copied it!";
const WIN_STICKER = "/kids/kid_star.png";
const WIN_SEED = 17;
const ASK = "Copy the top row, in order";
const NEXT = "Next";
const POOL_SIDE = 48;
const POOL_FACE = POOL_SIDE * 0.76;
const TARGET_MAX = 54;

function shuffled<T>(items: readonly T[]): T[] {
  const out = items.slice();
  for (let at = out.length - 1; at > 0; at -= 1) {
    const pick = Math.floor(Math.random() * (at + 1));
    const held = out[at];
    out[at] = out[pick];
    out[pick] = held;
  }
  return out;
}

function buildRound(level: number, plan: PatternPlan): PatternRound {
  const assets = shuffled(kidPackFor(level));
  const kinds = assets.slice(0, Math.min(plan.pool, assets.length));
  const target: string[] = [];
  while (target.length < plan.length) {
    target.push(kinds[Math.floor(Math.random() * kinds.length)]);
    if (plan.runs && target.length < plan.length && Math.random() < 0.5) {
      target.push(target[target.length - 1]);
    }
  }
  const pool = Array.from(new Set(target));
  for (const asset of assets) {
    if (pool.length >= plan.pool) break;
    if (!pool.includes(asset)) pool.push(asset);
  }
  return { target, pool: shuffled(pool) };
}

export function PatternGame({ level, onFinish, onTimeout }: KidGameProps) {
  const plan = useMemo(() => patternPlan(level), [level]);
  const [patterns] = useState<PatternRound[]>(() =>
    Array.from({ length: plan.rounds }, () => buildRound(level, plan)),
  );
  const [round, setRound] = useState(0);
  const [filled, setFilled] = useState(0);
  const [wrong, setWrong] = useState<number | null>(null);
  const [wrongs, setWrongs] = useState(0);
  const [solved, setSolved] = useState(false);
  const [showing, setShowing] = useState(true);
  const finished = useRef(false);
  const over = useRef(false);

  const held = patterns[round] ?? patterns[0];
  const targetMs = plan.targetMs;
  const cell = `min(${TARGET_MAX}px, calc((100% - ${4 + 8 * (plan.length - 1)}px) / ${plan.length}))`;

  useEffect(() => {
    setShowing(true);
    if (targetMs === null) return;
    const id = window.setTimeout(() => setShowing(false), targetMs);
    return () => window.clearTimeout(id);
  }, [targetMs, round]);

  function tap(at: number) {
    if (solved || finished.current || over.current) return;
    const asset = held.pool[at];
    if (asset === held.target[filled]) {
      const step = filled + 1;
      setFilled(step);
      setWrong(null);
      if (step === plan.length) setSolved(true);
      return;
    }
    setWrong(at);
    setWrongs((heldWrongs) => heldWrongs + 1);
  }

  function next() {
    if (!solved || finished.current) return;
    if (round + 1 >= plan.rounds) {
      finished.current = true;
      onFinish({
        stars: patternStars(plan, wrongs),
        headline: WIN_HEADLINE,
        sticker: WIN_STICKER,
        seed: WIN_SEED,
      });
      return;
    }
    setRound((at) => at + 1);
    setFilled(0);
    setWrong(null);
    setSolved(false);
  }

  function timeUp() {
    if (solved || finished.current || over.current) return;
    over.current = true;
    onTimeout();
  }

  return (
    <div className="mx-auto flex w-full max-w-[560px] flex-1 flex-col justify-center px-2 pb-2 pt-1">
      <div className="flex min-h-11 items-center justify-between gap-3">
        <span
          className="rounded-full px-3.5 py-[7px]"
          style={{ ...kidHeading(16), background: KID.card }}
        >
          {round + 1} / {plan.rounds}
        </span>
        {plan.seconds !== null && !solved ? (
          <KidTimer
            key={`pattern-timer-${round}`}
            seconds={plan.seconds}
            onDone={timeUp}
          />
        ) : null}
      </div>

      <p className="mt-2.5 text-center" style={kidHeading(23)}>
        {ASK}
      </p>

      <div className="mt-2.5 flex flex-col items-center">
        <div
          className="flex w-full items-center justify-center gap-2 rounded-[20px] px-2 py-[7px]"
          style={{ background: KID.yellow }}
        >
          {held.target.map((asset, at) => (
            <span
              key={at}
              className="grid aspect-square shrink-0 place-items-center"
              style={{ width: cell }}
            >
              {showing ? (
                <KidSticker src={asset} size="100%" />
              ) : (
                <EyeOff size={18} color={KID.quiet} aria-hidden />
              )}
            </span>
          ))}
        </div>

        <ArrowDown size={24} color={KID.ink} className="my-2" aria-hidden />

        <div
          className="flex w-full items-center justify-center gap-2 rounded-[20px] px-2 py-[7px]"
          style={{ background: KID.card }}
        >
          {held.target.map((asset, at) => (
            <span
              key={at}
              className="grid aspect-square shrink-0 place-items-center rounded-[14px] border-2"
              style={{
                width: cell,
                background: at < filled ? KID.card : KID.sky,
                borderColor: at < filled ? KID.right : KID.line,
              }}
            >
              {at < filled ? <KidSticker src={asset} size="100%" /> : null}
            </span>
          ))}
        </div>

        <div className="mt-3 flex flex-wrap justify-center gap-2">
          {held.pool.map((asset, at) => (
            <button
              key={at}
              type="button"
              onClick={() => tap(at)}
              className="grid shrink-0 place-items-center rounded-[16px] focus-visible:outline-none focus-visible:ring-2"
              style={{
                width: POOL_SIDE,
                height: POOL_SIDE,
                background: KID.card,
                borderStyle: "solid",
                borderColor: wrong === at ? KID.quiet : KID.line,
                borderWidth: wrong === at ? 4 : 2,
              }}
            >
              <KidSticker src={asset} size={POOL_FACE} />
            </button>
          ))}
        </div>

        {solved ? (
          <button
            type="button"
            onClick={next}
            className="mt-2 flex h-[54px] w-full items-center justify-center gap-2 rounded-full focus-visible:outline-none focus-visible:ring-2"
            style={{ ...kidHeading(18, "#FFFFFF"), background: KID.blue }}
          >
            <ArrowRight size={20} aria-hidden />
            {NEXT}
          </button>
        ) : null}
      </div>
    </div>
  );
}
