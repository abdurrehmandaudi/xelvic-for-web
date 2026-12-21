import { useMemo, useRef, useState } from "react";
import { ArrowRight, Delete, Star } from "lucide-react";
import { KID, KidTimer, kidHeading } from "@/features/kids/style";
import { mathPlan, mathStars, type MathPlan } from "@/features/kids/tuning";
import type { KidGameProps } from "@/features/kids/games/types";
import { tr } from "@/i18n/live";

interface MathQuestion {
  text: string;
  answer: number;
  options: number[];
}

type Roll = () => number;

const STAR = "/kids/kid_star.png";

const KEYPAD_ROWS = [
  ["1", "2", "3"],
  ["4", "5", "6"],
  ["7", "8", "9"],
  ["-", "0", "erase"],
];

const OFFSETS = [1, -1, 2, -2, 5, -5, 10, -10, 3, -3];
const PERCENTS = [10, 20, 25, 50];
const DENOMINATORS = [2, 3, 4, 5, 8];

function makeRoll(seed: number): Roll {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function between(roll: Roll, low: number, high: number): number {
  return low + Math.floor(roll() * (high - low + 1));
}

function root(value: number, ceiling: number): number {
  return Math.max(2, Math.min(ceiling, Math.floor(Math.sqrt(value))));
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

function tiles(count: number, answer: number, roll: Roll): number[] {
  if (count === 0) return [];
  if (count === 1) return [answer];
  const values = new Set<number>([answer]);
  let guard = 0;
  while (values.size < count && guard < 200) {
    guard += 1;
    const candidate = answer + OFFSETS[Math.floor(roll() * OFFSETS.length)];
    if (candidate < 0 && answer >= 0) continue;
    values.add(candidate);
  }
  let step = 1;
  while (values.size < count) {
    values.add(answer + step);
    step += 1;
  }
  return shuffle([...values], roll);
}

function ask(text: string, answer: number, plan: MathPlan, roll: Roll): MathQuestion {
  return { text, answer, options: tiles(plan.options, answer, roll) };
}

function nextQuestion(plan: MathPlan, roll: Roll): MathQuestion {
  const op = plan.ops[Math.floor(roll() * plan.ops.length)];
  const maxValue = plan.maxValue;

  switch (op) {
    case "add": {
      const first = between(roll, 1, Math.max(1, maxValue - 1));
      const second = between(roll, 1, Math.max(1, maxValue - first));
      return ask(`${first} + ${second}`, first + second, plan, roll);
    }
    case "sub": {
      if (plan.ops.includes("negative") && roll() < 0.5) {
        const first = between(roll, 1, Math.max(1, Math.trunc(maxValue / 2)));
        const second = first + between(roll, 1, 20);
        return ask(`${first} - ${second}`, first - second, plan, roll);
      }
      const first = between(roll, 2, Math.max(2, maxValue));
      const second = between(roll, 1, first);
      return ask(`${first} - ${second}`, first - second, plan, roll);
    }
    case "times": {
      const limit = root(maxValue, 12);
      const first = between(roll, 2, limit);
      const second = between(roll, 2, limit);
      return ask(`${first} × ${second}`, first * second, plan, roll);
    }
    case "divide": {
      const limit = root(maxValue, 12);
      const quotient = between(roll, 2, limit);
      const divisor = between(roll, 2, limit);
      return ask(`${quotient * divisor} ÷ ${divisor}`, quotient, plan, roll);
    }
    case "parens": {
      const factor = between(roll, 2, Math.max(2, root(maxValue, 6)));
      const inner = between(roll, 2, Math.max(2, Math.trunc(maxValue / factor)));
      const first = between(roll, 1, Math.max(1, inner - 1));
      const second = inner - first;
      const text =
        roll() < 0.5
          ? `(${first} + ${second}) × ${factor}`
          : `${factor} × (${first} + ${second})`;
      return ask(text, inner * factor, plan, roll);
    }
    case "negative": {
      const first = between(roll, 1, Math.max(1, Math.trunc(maxValue / 2)));
      const second = first + between(roll, 1, 20);
      const text = roll() < 0.5 ? `${first} - ${second}` : `-${second} + ${first}`;
      return ask(text, first - second, plan, roll);
    }
    case "threeTerm": {
      const first = between(roll, 5, Math.max(5, Math.trunc(maxValue / 2)));
      const second = between(roll, 1, Math.max(1, Math.trunc(maxValue / 2)));
      const third = between(roll, 1, Math.max(1, first + second - 1));
      return ask(`${first} + ${second} - ${third}`, first + second - third, plan, roll);
    }
    case "percent": {
      const percent = PERCENTS[Math.floor(roll() * PERCENTS.length)];
      const step = Math.trunc(100 / percent);
      const base = step * between(roll, 1, Math.max(1, Math.trunc(maxValue / step)));
      return ask(`${percent}% of ${base}`, Math.trunc((base * percent) / 100), plan, roll);
    }
    case "fraction": {
      const denominator = DENOMINATORS[Math.floor(roll() * DENOMINATORS.length)];
      const whole =
        denominator * between(roll, 1, Math.max(1, Math.trunc(maxValue / denominator)));
      return ask(`1/${denominator} of ${whole}`, Math.trunc(whole / denominator), plan, roll);
    }
    case "equation": {
      const coefficient = between(roll, 2, Math.max(2, root(maxValue, 9)));
      const add = between(roll, 0, 20);
      const room = Math.max(1, Math.trunc((maxValue - add) / coefficient));
      const answer = between(roll, 1, room);
      const total = coefficient * answer + add;
      const text =
        add === 0 ? `${coefficient}x = ${total}` : `${coefficient}x + ${add} = ${total}`;
      return ask(text, answer, plan, roll);
    }
    case "square": {
      const limit = Math.max(2, root(maxValue, 12));
      const number = between(roll, 2, limit);
      return roll() < 0.5
        ? ask(`${number}²`, number * number, plan, roll)
        : ask(`√${number * number}`, number, plan, roll);
    }
  }
}

function makeMathRound(plan: MathPlan, seed: number): MathQuestion[] {
  const roll = makeRoll(seed);
  return Array.from({ length: plan.rounds }, () => nextQuestion(plan, roll));
}

export function MathGame({ level, onFinish, onTimeout }: KidGameProps) {
  return <MathBoard key={level} level={level} onFinish={onFinish} onTimeout={onTimeout} />;
}

function MathBoard({ level, onFinish, onTimeout }: KidGameProps) {
  const plan = useMemo(() => mathPlan(level), [level]);
  const [questions] = useState(() => makeMathRound(plan, Date.now() ^ level));
  const [round, setRound] = useState(0);
  const [score, setScore] = useState(0);
  const [choice, setChoice] = useState<number | null>(null);
  const [typed, setTyped] = useState("");
  const [done, setDone] = useState(false);
  const [outOfTime, setOutOfTime] = useState(false);
  const ending = useRef(false);

  const current = questions[round];
  const revealed = choice !== null;
  const columns = plan.options <= 4 ? 2 : plan.options <= 6 ? 3 : 4;
  const rows = Math.ceil(plan.options / columns);

  const answer = (at: number) => {
    if (choice !== null || done || outOfTime || ending.current) return;
    setChoice(at);
    if (current.options[at] === current.answer) setScore((held) => held + 1);
  };

  const press = (label: string) => {
    if (choice !== null || done || outOfTime || ending.current) return;
    if (label === "-") {
      if (typed.length > 0) return;
      setTyped("-");
      return;
    }
    if (typed.length >= 5) return;
    setTyped((held) => held + label);
  };

  const erase = () => {
    if (choice !== null || done || outOfTime || ending.current || typed.length === 0) return;
    setTyped((held) => held.slice(0, -1));
  };

  const enter = () => {
    if (choice !== null || done || outOfTime || ending.current) return;
    const written = Number.parseInt(typed, 10);
    if (Number.isNaN(written)) return;
    setChoice(-1);
    if (written === current.answer) setScore((held) => held + 1);
  };

  const finish = () => {
    if (ending.current) return;
    ending.current = true;
    setDone(true);
    const stars = mathStars(plan, score);
    onFinish({
      stars,
      headline: "Sprint finished!",
      sticker: STAR,
      seed: 37,
      nextOpen: stars > 0,
      detail: (
        <span
          className="inline-flex items-center rounded-full px-4 py-2"
          style={{ background: KID.card, ...kidHeading(16) }}
        >
          {score} {tr("of")} {questions.length} {tr("right")}
        </span>
      ),
    });
  };

  const next = () => {
    if (choice === null || ending.current) return;
    if (round + 1 >= questions.length) {
      finish();
      return;
    }
    setRound(round + 1);
    setChoice(null);
    setTyped("");
  };

  const timeUp = () => {
    if (done || outOfTime || ending.current) return;
    setOutOfTime(true);
    onTimeout();
  };

  if (done || outOfTime) return null;

  return (
    <div
      className="mx-auto flex w-full max-w-[560px] flex-1 flex-col justify-center px-2 pb-2 pt-1"
      style={{ minHeight: "calc(100dvh - 7rem)" }}
    >
      <div className="flex min-h-11 items-center justify-between gap-3">
        <span
          className="inline-flex items-center gap-1 rounded-full px-3.5 py-[7px]"
          style={{ background: KID.card }}
        >
          <Star size={20} strokeWidth={2.4} color={KID.gold} fill={KID.gold} aria-hidden />
          <span style={kidHeading(18)}>{score}</span>
        </span>
        {plan.seconds !== null ? (
          <KidTimer seconds={plan.seconds} onDone={timeUp} />
        ) : (
          <span
            className="inline-flex items-center rounded-full px-3.5 py-[7px]"
            style={{ background: KID.card, ...kidHeading(16) }}
          >
            {round + 1} / {questions.length}
          </span>
        )}
      </div>

      <p className="mt-3 text-center" style={kidHeading(15, KID.quiet)}>
        {tr("Find the answer")}
      </p>

      <div
        dir="ltr"
        className="mt-2 w-full rounded-[24px] border-2 px-4 py-[22px] text-center"
        style={{
          background: KID.card,
          borderColor: KID.line,
          boxShadow: "0 4px 18px rgba(0, 0, 0, 0.08)",
        }}
      >
        <span
          style={kidHeading(44, KID.ink, {
            fontSize: "clamp(34px, 10vw, 44px)",
            whiteSpace: "nowrap",
          })}
        >
          {current.text}
        </span>
      </div>

      {plan.typed ? (
        <div className="mt-3.5 flex min-h-0 flex-1 flex-col gap-2">
          {KEYPAD_ROWS.map((row) => (
            <div key={row[0]} className="flex min-h-[44px] flex-1 gap-2">
              {row.map((label) => (
                <button
                  key={label}
                  type="button"
                  aria-label={label === "erase" ? "Erase" : label}
                  onClick={() => (label === "erase" ? erase() : press(label))}
                  className="flex min-w-0 flex-1 items-center justify-center rounded-[16px] border-2 focus-visible:outline-none focus-visible:ring-2"
                  style={{ background: KID.card, borderColor: KID.line }}
                >
                  {label === "erase" ? (
                    <Delete size={22} color={KID.ink} aria-hidden />
                  ) : (
                    <span style={kidHeading(24)}>{label}</span>
                  )}
                </button>
              ))}
            </div>
          ))}
          <div dir="ltr" className="flex h-[42px] w-full items-center justify-center">
            <span style={kidHeading(26, revealed ? KID.right : KID.blue)}>
              {revealed ? current.answer : typed.length === 0 ? "–" : typed}
            </span>
          </div>
          <button
            type="button"
            onClick={enter}
            className="flex h-[52px] w-full shrink-0 items-center justify-center rounded-full focus-visible:outline-none focus-visible:ring-2"
            style={{ background: KID.blue, ...kidHeading(18, "#FFFFFF") }}
          >
            {tr("Done")}
          </button>
        </div>
      ) : (
        <div
          className="mt-3.5 grid min-h-[150px] flex-1 gap-2.5"
          style={{
            gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`,
            gridTemplateRows: `repeat(${rows}, minmax(0, 1fr))`,
          }}
        >
          {current.options.map((value, at) => {
            const right = value === current.answer;
            const picked = choice === at;
            const thick = revealed && (right || picked);
            const edge = revealed && right ? KID.right : revealed && picked ? KID.quiet : KID.line;
            return (
              <button
                key={at}
                type="button"
                onClick={() => answer(at)}
                disabled={revealed}
                className="flex min-h-[64px] items-center justify-center rounded-[22px] focus-visible:outline-none focus-visible:ring-2"
                style={{
                  background: KID.card,
                  border: `${thick ? 4 : 2}px solid ${edge}`,
                  ...kidHeading(34, revealed && picked && !right ? KID.quiet : KID.ink),
                }}
              >
                {value}
              </button>
            );
          })}
        </div>
      )}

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