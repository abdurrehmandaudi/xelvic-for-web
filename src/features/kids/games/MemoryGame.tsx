import { useEffect, useMemo, useRef, useState } from "react";
import { CircleHelp, Heart } from "lucide-react";
import { KID, kidHeading, KidSticker } from "@/features/kids/style";
import { KID_HEART, kidPackFor } from "@/features/kids/art";
import { memoryPlan, memoryStars, type MemoryPlan } from "@/features/kids/tuning";
import type { KidGameProps } from "@/features/kids/games/types";

const CARD_GAP = 12;
const CARD_TARGET = 152;

interface Face {
  asset: string;
  mirrored: boolean;
}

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

function deal(plan: MemoryPlan, level: number): Face[] {
  const pack = kidPackFor(level);
  const assets = shuffled(pack);
  const kinds: Face[] = [];
  for (let at = 0; at < plan.pairs; at += 1) {
    kinds.push({ asset: assets[at % assets.length], mirrored: false });
  }
  if (plan.lookalikes && plan.pairs >= 3) {
    const beside = Math.floor(Math.random() * (pack.length - 1));
    kinds[kinds.length - 2] = { asset: pack[beside], mirrored: false };
    kinds[kinds.length - 1] = { asset: pack[beside + 1], mirrored: false };
  }
  if (plan.twins) {
    kinds[kinds.length - 1] = { asset: kinds[0].asset, mirrored: true };
  }
  return shuffled([...kinds, ...kinds]);
}

function ScorePill({ found, pairs }: { found: number; pairs: number }) {
  return (
    <span
      className="inline-flex items-center gap-1.5 rounded-full px-4 py-2"
      style={{ background: KID.card, ...kidHeading(20) }}
    >
      <Heart size={20} aria-hidden style={{ color: KID.pink, fill: KID.pink }} />
      {found} / {pairs}
    </span>
  );
}

export function MemoryGame({ level, onFinish, onTimeout }: KidGameProps) {
  void onTimeout;
  const plan = useMemo(() => memoryPlan(level), [level]);
  const [board, setBoard] = useState<Face[]>(() => deal(plan, level));
  const [shown, setShown] = useState<Set<number>>(() => new Set());
  const [matched, setMatched] = useState<Set<number>>(() => new Set());
  const [first, setFirst] = useState<number | null>(null);
  const [locked, setLocked] = useState(false);
  const [misses, setMisses] = useState(0);
  const [won, setWon] = useState(false);
  const hide = useRef<number | null>(null);
  const told = useRef(false);
  const mounted = useRef(false);

  useEffect(
    () => () => {
      if (hide.current !== null) window.clearTimeout(hide.current);
    },
    [],
  );

  useEffect(() => {
    if (!mounted.current) {
      mounted.current = true;
      return;
    }
    if (hide.current !== null) {
      window.clearTimeout(hide.current);
      hide.current = null;
    }
    setBoard(deal(plan, level));
    setShown(new Set());
    setMatched(new Set());
    setFirst(null);
    setLocked(false);
    setMisses(0);
    setWon(false);
    told.current = false;
  }, [level, plan]);

  const tap = (at: number) => {
    if (won || locked || matched.has(at) || shown.has(at)) return;
    const opened = new Set(shown);
    opened.add(at);
    setShown(opened);
    if (first === null) {
      setFirst(at);
      return;
    }
    const held = board[first];
    const face = board[at];
    if (held.asset === face.asset && held.mirrored === face.mirrored) {
      const done = new Set(matched);
      done.add(first);
      done.add(at);
      const rest = new Set(opened);
      rest.delete(first);
      rest.delete(at);
      setShown(rest);
      setMatched(done);
      setFirst(null);
      if (done.size === plan.cards) {
        setWon(true);
        if (!told.current) {
          told.current = true;
          onFinish({
            stars: memoryStars(plan, misses),
            headline: "All pairs found!",
            sticker: KID_HEART,
            detail: <ScorePill found={plan.pairs} pairs={plan.pairs} />,
          });
        }
      }
      return;
    }
    setMisses(misses + 1);
    setLocked(true);
    hide.current = window.setTimeout(() => {
      hide.current = null;
      setShown((held) => {
        const back = new Set(held);
        back.delete(first);
        back.delete(at);
        return back;
      });
      setFirst(null);
      setLocked(false);
    }, plan.missMs);
  };

  const boardWidth = plan.columns * CARD_TARGET + (plan.columns - 1) * CARD_GAP;

  return (
    <div className="mx-auto flex w-full max-w-[880px] flex-1 flex-col justify-center px-2 pb-2">
      <div className="flex justify-center pb-3">
        <ScorePill found={Math.trunc(matched.size / 2)} pairs={plan.pairs} />
      </div>
      <div
        className="mx-auto grid w-full"
        style={{
          gap: CARD_GAP,
          gridTemplateColumns: `repeat(${plan.columns}, minmax(0, 1fr))`,
          maxWidth: boardWidth,
        }}
      >
        {board.map((face, at) => {
          const up = shown.has(at) || matched.has(at);
          const done = matched.has(at);
          return (
            <button
              key={at}
              type="button"
              onClick={() => tap(at)}
              aria-label={`Card ${at + 1}`}
              className="relative flex aspect-square items-center justify-center rounded-[20px] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2"
              style={{
                background: up ? KID.card : KID.blue,
                borderStyle: "solid",
                borderColor: done ? KID.right : KID.card,
                borderWidth: done ? 3 : 2,
              }}
            >
              {up ? (
                <span
                  className="absolute inset-[14%] flex items-center justify-center"
                  style={{ transform: face.mirrored ? "scaleX(-1)" : undefined }}
                >
                  <KidSticker src={face.asset} size="100%" />
                </span>
              ) : (
                <CircleHelp
                  aria-hidden
                  strokeWidth={3}
                  className="text-white"
                  style={{ width: "min(72%, 34px)", height: "min(72%, 34px)" }}
                />
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
