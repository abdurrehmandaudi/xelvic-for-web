import { useMemo, useRef, useState } from "react";
import { ArrowRight, Check, Star } from "lucide-react";
import { KID, KidSticker, KidTimer, kidHeading } from "@/features/kids/style";
import { oddPlan, oddStars, type OddPlan } from "@/features/kids/tuning";
import { KID_DUCK, kidPackAt, kidPackFor, kidPackIndex } from "@/features/kids/art";
import type { KidGameProps } from "@/features/kids/games/types";
import { tr } from "@/i18n/live";

interface OddBoard {
  common: string;
  odd: string;
  oddAt: number;
  mirrored: boolean;
  turns: number;
}

function pick(list: string[]): string {
  return list[Math.floor(Math.random() * list.length)];
}

function dealBoard(level: number, plan: OddPlan): OddBoard {
  const pack = kidPackFor(level);
  const common = pick(pack);
  let odd = common;
  if (!plan.mirror) {
    const other = plan.similar ? pack : kidPackAt(kidPackIndex(level) + 1);
    if (!other.every((asset) => asset === common)) {
      while (odd === common) odd = pick(other);
    }
  }
  return {
    common,
    odd,
    oddAt: Math.floor(Math.random() * plan.cells),
    mirrored: plan.mirror,
    turns: plan.rotate ? 1 + Math.floor(Math.random() * 3) : 0,
  };
}

export function OddOneGame({ level, onFinish, onTimeout }: KidGameProps) {
  return <OddOneBoard key={level} level={level} onFinish={onFinish} onTimeout={onTimeout} />;
}

function OddOneBoard({ level, onFinish, onTimeout }: KidGameProps) {
  const plan = useMemo(() => oddPlan(level), [level]);
  const [boards] = useState<OddBoard[]>(() =>
    Array.from({ length: plan.rounds }, () => dealBoard(level, plan)),
  );
  const [round, setRound] = useState(0);
  const [score, setScore] = useState(0);
  const [choice, setChoice] = useState<number | null>(null);
  const [outOfTime, setOutOfTime] = useState(false);
  const finished = useRef(false);
  const timedOut = useRef(false);

  const board = boards[round];
  const seconds = plan.seconds;
  const revealed = choice !== null;

  function tap(at: number) {
    if (choice !== null || outOfTime || finished.current) return;
    setChoice(at);
    if (at === board.oddAt) setScore((held) => held + 1);
  }

  function next() {
    if (choice === null || finished.current) return;
    if (round + 1 >= plan.rounds) {
      finished.current = true;
      onFinish({
        stars: oddStars(plan, score),
        headline: `Score: ${score} of ${plan.rounds}`,
        sticker: KID_DUCK,
        seed: 9,
      });
      return;
    }
    setRound((held) => held + 1);
    setChoice(null);
  }

  function timeUp() {
    if (choice !== null || timedOut.current) return;
    timedOut.current = true;
    setOutOfTime(true);
    onTimeout();
  }

  return (
    <div className="mx-auto flex w-full max-w-[640px] flex-1 flex-col justify-center px-2 pb-2">
      <div className="flex min-h-11 items-center justify-between gap-3">
        <span
          className="inline-flex items-center gap-1 rounded-full px-3.5 py-1.5"
          style={{ background: KID.card }}
        >
          <Star size={20} color={KID.gold} fill={KID.gold} aria-hidden />
          <span style={kidHeading(18)}>{score}</span>
        </span>
        {seconds !== null && choice === null && !outOfTime ? (
          <KidTimer key={round} seconds={seconds} onDone={timeUp} />
        ) : (
          <span
            className="inline-flex items-center rounded-full px-3.5 py-1.5"
            style={{ background: KID.card, ...kidHeading(16) }}
          >
            {round + 1} / {plan.rounds}
          </span>
        )}
      </div>

      <p className="mt-3 text-center" style={kidHeading(25)}>
        {tr("Tap the one that is different")}
      </p>

      <div
        className="mx-auto mt-3.5 grid w-full gap-2"
        style={{
          maxWidth: plan.columns * 120 + (plan.columns - 1) * 8,
          gridTemplateColumns: `repeat(${plan.columns}, minmax(0, 1fr))`,
        }}
      >
        {Array.from({ length: plan.cells }, (_, at) => {
          const right = at === board.oddAt;
          const picked = choice === at;
          const edge = revealed && right ? KID.right : revealed && picked ? KID.quiet : KID.line;
          const thick = revealed && (right || picked);
          const asset = right ? board.odd : board.common;
          const transform = right
            ? `rotate(${board.turns * 90}deg) scaleX(${board.mirrored ? -1 : 1})`
            : undefined;
          return (
            <button
              key={at}
              type="button"
              onClick={() => tap(at)}
              disabled={choice !== null || outOfTime || finished.current}
              aria-label={`Picture ${at + 1}`}
              className="relative flex aspect-square items-center justify-center focus-visible:outline-none focus-visible:ring-2"
              style={{
                background: KID.card,
                borderStyle: "solid",
                borderColor: edge,
                borderWidth: thick ? 4 : 2,
                borderRadius: "20%",
              }}
            >
              <span
                className="flex items-center justify-center"
                style={{ width: "62%", height: "62%", transform }}
              >
                <KidSticker src={asset} size="100%" />
              </span>
              {revealed && right ? (
                <span
                  className="absolute right-1.5 top-1.5 flex size-[26px] items-center justify-center rounded-full"
                  style={{ background: KID.right }}
                >
                  <Check size={18} color="#FFFFFF" strokeWidth={3} aria-hidden />
                </span>
              ) : null}
            </button>
          );
        })}
      </div>

      {choice !== null && !outOfTime && !finished.current ? (
        <button
          type="button"
          onClick={next}
          className="mt-3 flex min-h-[54px] w-full items-center justify-center gap-2 rounded-full focus-visible:outline-none focus-visible:ring-2"
          style={{ ...kidHeading(18, "#FFFFFF"), background: KID.blue }}
        >
          <ArrowRight size={20} aria-hidden />
          {tr("Next")}
        </button>
      ) : null}
    </div>
  );
}
