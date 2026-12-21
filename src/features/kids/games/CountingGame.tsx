import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, EyeOff, Star } from "lucide-react";
import { KID_POPCORN, kidPackFor } from "@/features/kids/art";
import { KID, kidHeading, KidSticker, KidTimer } from "@/features/kids/style";
import type { KidGameProps } from "@/features/kids/games/types";
import { countingPlan, countingStars, type CountingPlan } from "@/features/kids/tuning";
import { tr } from "@/i18n/live";

interface Card {
  target: string;
  filler: string | null;
  count: number;
  positions: { x: number; y: number }[];
  options: number[];
  total: number;
}

type Roll = () => number;

function makeRoll(seed: number): Roll {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function shuffle<T>(items: T[], roll: Roll): T[] {
  const copy = [...items];
  for (let at = copy.length - 1; at > 0; at -= 1) {
    const pick = Math.floor(roll() * (at + 1));
    const held = copy[at];
    copy[at] = copy[pick];
    copy[pick] = held;
  }
  return copy;
}

function spotsFor(plan: CountingPlan, total: number, roll: Roll) {
  const columns = plan.faceColumns;
  const rows = Math.ceil(total / columns);
  const jitter = () => (plan.scattered ? (roll() - 0.5) * 0.52 : 0);
  return Array.from({ length: total }, (_, at) => ({
    x: ((at % columns) + 0.5 + jitter()) / columns,
    y: (Math.floor(at / columns) + 0.5 + jitter()) / rows,
  }));
}

function makeCard(plan: CountingPlan, level: number, roll: Roll): Card {
  const assets = shuffle(kidPackFor(level), roll);
  const target = assets[0];
  const count = plan.least + Math.floor(roll() * (plan.most - plan.least + 1));
  const mixed = plan.mixed && assets.length > 1;
  const filler = mixed ? assets[1] : null;
  const fillers = mixed ? Math.max(3, Math.trunc(count / 3)) : 0;
  const total = count + fillers;
  const values = new Set<number>([count]);
  let guard = 0;
  while (values.size < plan.options && guard < 200) {
    guard += 1;
    const near = count + Math.floor(roll() * 7) - 3;
    if (near >= 1 && near <= plan.most + 2) values.add(near);
  }
  for (let n = 1; values.size < plan.options; n += 1) values.add(n);
  return {
    target,
    filler,
    count,
    positions: spotsFor(plan, total, roll),
    options: shuffle(Array.from(values), roll),
    total,
  };
}

function deal(plan: CountingPlan, level: number): Card[] {
  const roll = makeRoll(Date.now() ^ level);
  return Array.from({ length: plan.rounds }, () => makeCard(plan, level, roll));
}

export function CountingGame({ level, onFinish, onTimeout }: KidGameProps) {
  const plan = useMemo(() => countingPlan(level), [level]);
  const [cards] = useState(() => deal(plan, level));
  const [round, setRound] = useState(0);
  const [score, setScore] = useState(0);
  const [choice, setChoice] = useState<number | null>(null);
  const [showing, setShowing] = useState(true);
  const [done, setDone] = useState(false);
  const [outOfTime, setOutOfTime] = useState(false);
  const finished = useRef(false);
  const boardRef = useRef<HTMLDivElement>(null);
  const [board, setBoard] = useState({ width: 0, height: 0 });

  useEffect(() => {
    if (plan.showMs === null) return;
    const timer = window.setTimeout(() => setShowing(false), plan.showMs);
    return () => window.clearTimeout(timer);
  }, [plan.showMs, round]);

  useLayoutEffect(() => {
    const node = boardRef.current;
    if (!node) return;
    const read = () => setBoard({ width: node.clientWidth, height: node.clientHeight });
    read();
    const observer = new ResizeObserver(read);
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  const card = cards[round];
  const seconds = plan.seconds;
  const revealed = choice !== null;
  const faceRows = Math.ceil(card.total / plan.faceColumns);
  const cell =
    board.width > 0 && board.height > 0
      ? Math.min(board.width / plan.faceColumns, board.height / faceRows)
      : 0;
  const side = cell * 0.78;
  const optionRows = Math.ceil(card.options.length / plan.columns);

  const finish = () => {
    if (finished.current) return;
    finished.current = true;
    setDone(true);
    onFinish({
      stars: countingStars(plan, score),
      headline: `Score: ${score} of ${plan.rounds}`,
      sticker: KID_POPCORN,
      seed: 13,
    });
  };

  const tap = (at: number) => {
    if (choice !== null || done || outOfTime) return;
    setChoice(at);
    if (card.options[at] === card.count) setScore((held) => held + 1);
  };

  const next = () => {
    if (choice === null) return;
    if (round + 1 >= plan.rounds) {
      finish();
      return;
    }
    setRound(round + 1);
    setChoice(null);
    setShowing(true);
  };

  const timeUp = () => {
    if (choice !== null || done) return;
    setOutOfTime(true);
    onTimeout();
  };

  if (done || outOfTime) return null;

  return (
    <div
      className="mx-auto flex w-full max-w-[640px] flex-1 flex-col justify-center px-2 pb-2 pt-1"
      style={{ minHeight: "calc(100dvh - 7rem)" }}
    >
      <div className="flex min-h-11 items-center justify-between gap-3">
        <span
          className="inline-flex items-center gap-1 rounded-full px-3.5 py-[7px]"
          style={{ background: KID.card }}
        >
          <Star size={20} color={KID.gold} fill={KID.gold} aria-hidden />
          <span style={kidHeading(18)}>{score}</span>
        </span>
        {seconds !== null && choice === null && (plan.showMs === null || !showing) ? (
          <KidTimer key={`count-timer-${round}`} seconds={seconds} onDone={timeUp} />
        ) : (
          <span
            className="inline-flex items-center rounded-full px-3.5 py-[7px]"
            style={{ background: KID.card, ...kidHeading(16) }}
          >
            {round + 1} / {plan.rounds}
          </span>
        )}
      </div>

      <div className="mt-2.5 flex items-center justify-center gap-2.5">
        {card.filler ? (
          <span
            className="flex size-[52px] shrink-0 items-center justify-center rounded-[16px] border-2 p-1.5"
            style={{ background: KID.card, borderColor: KID.line }}
          >
            <KidSticker src={card.target} size={40} />
          </span>
        ) : null}
        <p className="min-w-0 text-center" style={kidHeading(24)}>
          {tr("How many are there?")}
        </p>
      </div>

      <div className="relative mt-2.5 min-h-[140px] flex-[3]">
        <div
          className="h-full w-full rounded-[26px] p-2.5"
          style={{
            background: KID.card,
            border: `2px solid ${KID.line}`,
            boxShadow: "0 4px 18px rgba(0, 0, 0, 0.08)",
          }}
        >
          <div
            ref={boardRef}
            className="relative h-full w-full"
            style={{ visibility: showing ? "visible" : "hidden" }}
          >
            {board.width > 0 && board.height > 0
              ? card.positions.map((spot, at) => (
                  <span
                    key={at}
                    className="absolute block"
                    style={{
                      left: Math.min(
                        Math.max(spot.x * board.width - side / 2, 0),
                        Math.max(0, board.width - side),
                      ),
                      top: Math.min(
                        Math.max(spot.y * board.height - side / 2, 0),
                        Math.max(0, board.height - side),
                      ),
                    }}
                  >
                    <KidSticker
                      src={at < card.count ? card.target : (card.filler ?? card.target)}
                      size={side}
                    />
                  </span>
                ))
              : null}
          </div>
        </div>
        {!showing ? (
          <span className="pointer-events-none absolute inset-0 grid place-items-center">
            <EyeOff size={44} color={KID.quiet} aria-hidden />
          </span>
        ) : null}
      </div>

      <div
        className="mt-3 grid min-h-[110px] flex-[2] gap-2.5"
        style={{
          gridTemplateColumns: `repeat(${plan.columns}, minmax(0, 1fr))`,
          gridTemplateRows: `repeat(${optionRows}, minmax(0, 1fr))`,
        }}
      >
        {card.options.map((value, at) => {
          const right = value === card.count;
          const picked = choice === at;
          const thick = revealed && (right || picked);
          const edge = revealed && right ? KID.right : revealed && picked ? KID.quiet : KID.line;
          return (
            <button
              key={at}
              type="button"
              onClick={() => tap(at)}
              disabled={revealed}
              className="flex min-h-0 items-center justify-center rounded-[22px] focus-visible:outline-none focus-visible:ring-2"
              style={{
                background: KID.card,
                border: `${thick ? 4 : 2}px solid ${edge}`,
                ...kidHeading(34),
              }}
            >
              {value}
            </button>
          );
        })}
      </div>

      {revealed ? (
        <button
          type="button"
          onClick={next}
          className="mt-3 flex h-[54px] w-full shrink-0 items-center justify-center gap-2 rounded-full focus-visible:outline-none focus-visible:ring-2"
          style={{ background: KID.blue, ...kidHeading(18, "#FFFFFF") }}
        >
          <ArrowRight size={20} aria-hidden />
          {tr("Next")}
        </button>
      ) : null}
    </div>
  );
}