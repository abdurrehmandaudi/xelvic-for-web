import { useEffect, useMemo, useRef, useState } from "react";
import { Hand } from "lucide-react";
import { puzzlePictureAt } from "@/features/kids/art";
import { slidePlan, slideStars } from "@/features/kids/tuning";
import { KID, kidHeading } from "@/features/kids/style";
import type { KidGameProps } from "@/features/kids/games/types";
import { tr } from "@/i18n/live";

const BOARD_MIN = 150;
const BOARD_MAX = 480;
const WIN_HEADLINE = "Every piece is home!";
const WIN_SEED = 29;
const ASK = "Slide the pieces back into place";

type Roll = () => number;

function makeRoll(seed: number): Roll {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function adjacent(side: number, first: number, second: number): boolean {
  const firstRow = Math.floor(first / side);
  const firstCol = first % side;
  const secondRow = Math.floor(second / side);
  const secondCol = second % side;
  return (
    (firstRow === secondRow && Math.abs(firstCol - secondCol) === 1) ||
    (firstCol === secondCol && Math.abs(firstRow - secondRow) === 1)
  );
}

function slideInto(tiles: number[], at: number): number[] {
  const next = tiles.slice();
  const gap = next.indexOf(0);
  next[gap] = next[at];
  next[at] = 0;
  return next;
}

function isSolved(tiles: number[]): boolean {
  for (let at = 0; at < tiles.length - 1; at += 1) {
    if (tiles[at] !== at + 1) return false;
  }
  return tiles[tiles.length - 1] === 0;
}

function makeBoard(side: number, scramble: number, seed: number): number[] {
  const roll = makeRoll(seed);
  const cells = side * side;
  let tiles = Array.from({ length: cells - 1 }, (_, at) => at + 1);
  tiles.push(0);
  let previous = -1;

  for (let move = 0; move < scramble; move += 1) {
    const gap = tiles.indexOf(0);
    const gapRow = Math.floor(gap / side);
    const gapCol = gap % side;
    const choices: number[] = [];
    for (const [rowStep, colStep] of [
      [-1, 0],
      [1, 0],
      [0, -1],
      [0, 1],
    ]) {
      const row = gapRow + rowStep;
      const col = gapCol + colStep;
      if (row < 0 || row >= side || col < 0 || col >= side) continue;
      const at = row * side + col;
      if (at === previous) continue;
      choices.push(at);
    }
    if (choices.length === 0) {
      const row = gapRow === 0 ? 1 : gapRow - 1;
      previous = gap;
      tiles = slideInto(tiles, row * side + gapCol);
      continue;
    }
    previous = gap;
    tiles = slideInto(tiles, choices[Math.floor(roll() * choices.length)]);
  }
  return tiles;
}

function CounterPill({ moves, par }: { moves: number; par: number }) {
  return (
    <span
      className="inline-flex items-center rounded-full border-2 px-4 py-[7px]"
      style={{ background: KID.card, borderColor: KID.line }}
    >
      <Hand size={20} color={KID.blue} aria-hidden />
      <span className="ml-1.5" style={kidHeading(15)}>
        {tr("Moves")}
      </span>
      <span className="ml-1.5" style={kidHeading(20)}>
        {moves}
      </span>
      <span className="ml-2.5" style={kidHeading(14, KID.quiet)}>
        {par}
      </span>
    </span>
  );
}

export function SlideGame({ level, onFinish, onTimeout }: KidGameProps) {
  void onTimeout;
  const plan = useMemo(() => slidePlan(level), [level]);
  const seed = useMemo(
    () => Date.now() + level * 7919 + Math.floor(Math.random() * 1000000),
    [level],
  );
  const [tiles, setTiles] = useState<number[]>(() =>
    makeBoard(plan.side, plan.scramble, seed),
  );
  const [moves, setMoves] = useState(0);
  const [won, setWon] = useState(false);
  const started = useRef<number | null>(null);
  const told = useRef(false);
  const mounted = useRef(false);
  const stage = useRef<HTMLDivElement | null>(null);
  const [stageWidth, setStageWidth] = useState(320);

  useEffect(() => {
    const node = stage.current;
    if (node === null) return;
    const measure = () => setStageWidth(node.clientWidth || 320);
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const watcher = new ResizeObserver(measure);
    watcher.observe(node);
    return () => watcher.disconnect();
  }, []);

  useEffect(() => {
    if (!mounted.current) {
      mounted.current = true;
      return;
    }
    setTiles(makeBoard(plan.side, plan.scramble, seed));
    setMoves(0);
    setWon(false);
    started.current = null;
    told.current = false;
  }, [plan, seed]);

  const side = Math.max(BOARD_MIN, Math.min(BOARD_MAX, stageWidth));
  const cell = side / plan.side;
  const picture = puzzlePictureAt(level);

  function tap(at: number) {
    if (won || told.current) return;
    const gap = tiles.indexOf(0);
    if (at === gap || !adjacent(plan.side, at, gap)) return;
    if (started.current === null) started.current = performance.now();
    const next = slideInto(tiles, at);
    const nextMoves = moves + 1;
    setTiles(next);
    setMoves(nextMoves);
    if (!isSolved(next)) return;
    const seconds =
      started.current === null
        ? 0
        : Math.floor((performance.now() - started.current) / 1000);
    setWon(true);
    told.current = true;
    onFinish({
      stars: slideStars(plan, nextMoves, seconds),
      headline: WIN_HEADLINE,
      sticker: picture,
      detail: <CounterPill moves={nextMoves} par={plan.par} />,
      seed: WIN_SEED,
    });
  }

  return (
    <div className="mx-auto flex w-full max-w-[560px] flex-1 flex-col justify-center px-2 pb-2 pt-1">
      <div className="flex min-h-11 items-center justify-center">
        <CounterPill moves={moves} par={plan.par} />
      </div>
      <p className="mt-1 text-center" style={kidHeading(16, KID.quiet)}>
        {ASK}
      </p>
      <div ref={stage} className="mt-2.5 flex w-full justify-center">
        <div
          dir="ltr"
          className="relative overflow-hidden"
          style={{
            width: side,
            height: side,
            background: KID.sky,
            borderRadius: 24,
            boxShadow: "0 4px 18px rgba(0, 0, 0, 0.08)",
          }}
        >
          {tiles.map((piece, at) =>
            piece === 0 ? null : (
              <button
                key={piece}
                type="button"
                onClick={() => tap(at)}
                aria-label={`Tile ${piece}`}
                className="absolute flex items-center justify-center focus-visible:outline-none"
                style={{
                  left: (at % plan.side) * cell,
                  top: Math.floor(at / plan.side) * cell,
                  width: cell,
                  height: cell,
                  padding: plan.numbered ? 4 : 0,
                  border: plan.numbered ? `2px solid ${KID.line}` : "none",
                  borderRadius: plan.numbered ? 10 : 0,
                  background: plan.numbered ? KID.card : undefined,
                  backgroundImage: plan.numbered ? undefined : `url("${picture}")`,
                  backgroundSize: plan.numbered
                    ? undefined
                    : `${side}px ${side}px`,
                  backgroundPosition: plan.numbered
                    ? undefined
                    : `${((piece % plan.side) / (plan.side - 1)) * 100}% ${
                        (Math.floor(piece / plan.side) / (plan.side - 1)) * 100
                      }%`,
                  boxShadow: plan.numbered
                    ? undefined
                    : `inset 0 0 0 1px ${KID.card}`,
                  transition: "left 120ms ease-out, top 120ms ease-out",
                  cursor: "pointer",
                  touchAction: "manipulation",
                }}
              >
                {plan.numbered ? (
                  <span style={kidHeading(cell * 0.5, KID.blue)}>{piece}</span>
                ) : null}
              </button>
            ),
          )}
        </div>
      </div>
    </div>
  );
}