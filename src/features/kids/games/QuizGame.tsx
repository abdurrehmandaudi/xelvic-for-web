import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, Check, EyeOff, Star } from "lucide-react";
import { KID, KidSticker, KidTimer, kidHeading } from "@/features/kids/style";
import { quizPlan, quizStars, type QuizPlan } from "@/features/kids/tuning";
import { kidPackFor } from "@/features/kids/art";
import type { KidGameProps } from "@/features/kids/games/types";
import { tr } from "@/i18n/live";

interface Face {
  asset: string;
  mirrored: boolean;
  turns: number;
}

interface Round {
  target: Face;
  options: Face[];
}

const UNICORN = "/kids/kid_mix_unicorn.webp";

function shuffle<T>(items: T[]): T[] {
  for (let at = items.length - 1; at > 0; at -= 1) {
    const pick = Math.floor(Math.random() * (at + 1));
    const held = items[at];
    items[at] = items[pick];
    items[pick] = held;
  }
  return items;
}

function faceFor(asset: string, transform: boolean): Face {
  return {
    asset,
    mirrored: transform && Math.random() < 0.5,
    turns: transform && Math.random() < 0.5 ? 1 + Math.floor(Math.random() * 3) : 0,
  };
}

function deal(level: number, plan: QuizPlan): Round[] {
  const pack = kidPackFor(level);
  const rounds: Round[] = [];
  for (let at = 0; at < plan.rounds; at += 1) {
    const assets = shuffle([...pack]);
    const target = faceFor(assets[0], plan.transform);
    const decoys = assets
      .slice(1, plan.options)
      .map((asset) => faceFor(asset, plan.transform));
    rounds.push({ target, options: shuffle([target, ...decoys]) });
  }
  return rounds;
}

function answerOf(round: Round): number {
  return round.options.findIndex(
    (face) =>
      face.asset === round.target.asset &&
      face.mirrored === round.target.mirrored &&
      face.turns === round.target.turns,
  );
}

function FaceView({ face, size }: { face: Face; size: number | string }) {
  return (
    <span
      className="flex items-center justify-center"
      style={{
        width: size,
        height: size,
        transform: `rotate(${face.turns * 90}deg) scaleX(${face.mirrored ? -1 : 1})`,
      }}
    >
      <KidSticker src={face.asset} size="100%" />
    </span>
  );
}

export function QuizGame({ level, onFinish, onTimeout }: KidGameProps) {
  return <QuizBoard key={level} level={level} onFinish={onFinish} onTimeout={onTimeout} />;
}

function QuizBoard({ level, onFinish, onTimeout }: KidGameProps) {
  const plan = useMemo(() => quizPlan(level), [level]);
  const [rounds] = useState(() => deal(level, plan));
  const [round, setRound] = useState(0);
  const [score, setScore] = useState(0);
  const [choice, setChoice] = useState<number | null>(null);
  const [showing, setShowing] = useState(true);
  const [spent, setSpent] = useState(false);
  const ending = useRef(false);

  const current = rounds[round];
  const answer = answerOf(current);
  const revealed = choice !== null;

  useEffect(() => {
    if (spent) return;
    setShowing(true);
    if (plan.targetMs === null) return;
    const wait = window.setTimeout(() => setShowing(false), plan.targetMs);
    return () => window.clearTimeout(wait);
  }, [round, plan.targetMs, spent]);

  function tap(option: number) {
    if (choice !== null || spent || ending.current) return;
    setChoice(option);
    if (option === answer) setScore((held) => held + 1);
  }

  function next() {
    if (choice === null || ending.current) return;
    if (round + 1 >= rounds.length) {
      ending.current = true;
      const stars = quizStars(plan, score);
      onFinish({
        stars,
        headline: `Score: ${score}`,
        sticker: UNICORN,
        nextOpen: stars > 0,
        seed: 7,
      });
      return;
    }
    setRound((held) => held + 1);
    setChoice(null);
  }

  function timeUp() {
    if (choice !== null || ending.current) return;
    setSpent(true);
    onTimeout();
  }

  return (
    <div className="mx-auto flex w-full max-w-[560px] flex-1 flex-col justify-center px-2 pb-2 pt-1">
      <div className="flex min-h-11 items-center justify-between gap-3">
        <span
          className="inline-flex items-center gap-1 rounded-full px-3.5 py-2"
          style={{ background: KID.card }}
        >
          <Star size={20} strokeWidth={2.4} color={KID.gold} fill={KID.gold} aria-hidden />
          <span style={kidHeading(18)}>{score}</span>
        </span>
        {plan.seconds !== null && choice === null && !spent ? (
          <KidTimer key={round} seconds={plan.seconds} onDone={timeUp} />
        ) : (
          <span
            className="inline-flex items-center rounded-full px-3.5 py-2"
            style={{ background: KID.card, ...kidHeading(16) }}
          >
            {round + 1} / {rounds.length}
          </span>
        )}
      </div>

      <p className="mt-2.5 text-center" style={kidHeading(23)}>
        {tr("Pick the right answer")}
      </p>

      <div className="mt-2.5 flex justify-center">
        <div
          className="flex items-center justify-center rounded-[24px] border-2"
          style={{
            width: 96,
            height: 96,
            background: KID.card,
            borderColor: KID.line,
            boxShadow: "0 4px 18px rgba(0, 0, 0, 0.08)",
          }}
        >
          {showing ? (
            <FaceView face={current.target} size={66} />
          ) : (
            <EyeOff size={38} strokeWidth={2.2} color={KID.quiet} aria-hidden />
          )}
        </div>
      </div>

      <div
        className="mx-auto mt-3 grid w-full gap-3"
        style={{
          gridTemplateColumns: `repeat(${plan.columns}, minmax(0, 1fr))`,
          maxWidth: plan.columns * 140,
        }}
      >
        {Array.from({ length: current.options.length }, (_, at) => {
          const right = at === answer;
          const picked = choice === at;
          const edge = revealed && right ? KID.right : revealed && picked ? KID.quiet : KID.line;
          return (
            <button
              key={at}
              type="button"
              onClick={() => tap(at)}
              aria-label={`Answer ${at + 1}`}
              className="relative flex aspect-square items-center justify-center rounded-[24px] border-2 focus-visible:outline-none focus-visible:ring-2"
              style={{
                background: KID.card,
                borderColor: edge,
                borderWidth: revealed && (right || picked) ? 4 : 2,
              }}
            >
              <FaceView face={current.options[at]} size="60%" />
              {revealed && right ? (
                <span
                  className="absolute right-2 top-2 flex size-7 items-center justify-center rounded-full"
                  style={{ background: KID.right }}
                >
                  <Check size={19} strokeWidth={3} color="#FFFFFF" aria-hidden />
                </span>
              ) : null}
            </button>
          );
        })}
      </div>

      {choice !== null ? (
        <button
          type="button"
          onClick={next}
          className="mt-3 flex h-[54px] w-full items-center justify-center gap-2 rounded-full focus-visible:outline-none focus-visible:ring-2"
          style={{ background: KID.blue, ...kidHeading(18, "#FFFFFF") }}
        >
          <ArrowRight size={20} strokeWidth={2.4} aria-hidden />
          {tr("Next")}
        </button>
      ) : null}
    </div>
  );
}
