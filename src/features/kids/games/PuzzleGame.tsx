import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { Clock3, Pointer, Shuffle } from "lucide-react";
import { puzzlePictureAt } from "@/features/kids/art";
import { KID, KidSticker, kidHeading } from "@/features/kids/style";
import { puzzlePlan, puzzleStars, type PuzzlePlan } from "@/features/kids/tuning";
import type { KidGameProps } from "@/features/kids/games/types";

const WIN_HEADLINE = "You solved it!";
const PREVIEW_LABEL = "The picture";
const TURN_LABEL = "Tap to turn · drag to swap";
const AGAIN_LABEL = "Play again";
const WIN_SEED = 3;
const DRAG_MIN = 18;
const BOARD_MAX = 520;
const LIFT = "0 4px 18px rgba(0, 0, 0, 0.08)";

interface Board {
  order: number[];
  turns: number[];
}

function neighbours(at: number, side: number): number[] {
  const row = Math.trunc(at / side);
  const col = at % side;
  const out: number[] = [];
  if (col > 0) out.push(at - 1);
  if (col < side - 1) out.push(at + 1);
  if (row > 0) out.push(at - side);
  if (row < side - 1) out.push(at + side);
  return out;
}

function inPlace(order: readonly number[]): boolean {
  return order.every((piece, at) => piece === at);
}

function solved(order: readonly number[], turns: readonly number[]): boolean {
  return order.every((piece, at) => piece === at && turns[at] === 0);
}

function deal(plan: PuzzlePlan): number[] {
  const order = Array.from({ length: plan.tiles }, (_, at) => at);
  for (let move = 0; move < plan.scramble; move += 1) {
    const at = Math.floor(Math.random() * plan.tiles);
    const beside = neighbours(at, plan.side);
    const other = beside[Math.floor(Math.random() * beside.length)];
    const held = order[at];
    order[at] = order[other];
    order[other] = held;
  }
  if (inPlace(order)) {
    const held = order[0];
    order[0] = order[1];
    order[1] = held;
  }
  return order;
}

function dealTurns(plan: PuzzlePlan, order: readonly number[]): number[] {
  if (!plan.rotate) return Array.from({ length: plan.tiles }, () => 0);
  const turns = Array.from({ length: plan.tiles }, () => Math.floor(Math.random() * 4));
  if (solved(order, turns)) turns[0] = 1;
  return turns;
}

function elapsed(startedAt: number | null): number {
  return startedAt === null ? 0 : Math.trunc((Date.now() - startedAt) / 1000);
}

function MovePill({ moves, par }: { moves: number; par: number }) {
  return (
    <span
      className="inline-flex items-center gap-2 rounded-full px-4 py-2"
      style={{ background: KID.card }}
    >
      <Pointer size={20} color={KID.blue} aria-hidden />
      <span style={kidHeading(20)}>{moves}</span>
      <span style={kidHeading(14, KID.quiet)}>{par}</span>
    </span>
  );
}

function SecondsPill({ seconds, par }: { seconds: number; par: number }) {
  return (
    <span
      className="inline-flex items-center gap-2 rounded-full px-4 py-2"
      style={{ background: KID.card }}
    >
      <Clock3 size={19} color={KID.blue} aria-hidden />
      <span style={kidHeading(20)}>{seconds}s</span>
      <span style={kidHeading(14, KID.quiet)}>{par}s</span>
    </span>
  );
}

export function PuzzleGame({ level, onFinish, onTimeout }: KidGameProps) {
  void onTimeout;
  const plan = useMemo(() => puzzlePlan(level), [level]);
  const picture = useMemo(() => puzzlePictureAt(level), [level]);
  const [board, setBoard] = useState<Board>(() => {
    const order = deal(plan);
    return { order, turns: dealTurns(plan, order) };
  });
  const [picked, setPicked] = useState<number | null>(null);
  const [moves, setMoves] = useState(0);
  const [won, setWon] = useState(false);
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [seconds, setSeconds] = useState(0);
  const told = useRef(false);
  const dealt = useRef(false);
  const drag = useRef<{ at: number; x: number; y: number } | null>(null);

  useEffect(() => {
    if (!dealt.current) {
      dealt.current = true;
      return;
    }
    const order = deal(plan);
    setBoard({ order, turns: dealTurns(plan, order) });
    setPicked(null);
    setMoves(0);
    setWon(false);
    setStartedAt(null);
    setSeconds(0);
    told.current = false;
  }, [plan]);

  useEffect(() => {
    if (startedAt === null || won) return;
    const tick = window.setInterval(() => setSeconds(elapsed(startedAt)), 1000);
    return () => window.clearInterval(tick);
  }, [startedAt, won]);

  const began = () => {
    if (startedAt === null) setStartedAt(Date.now());
  };

  const play = (next: Board, played: number) => {
    setBoard(next);
    setMoves(played);
    if (!solved(next.order, next.turns)) return;
    setWon(true);
    if (told.current) return;
    told.current = true;
    onFinish({
      stars: puzzleStars(plan, played, elapsed(startedAt)),
      headline: WIN_HEADLINE,
      sticker: picture,
      detail: <MovePill moves={played} par={plan.par} />,
      seed: WIN_SEED,
    });
  };

  const swap = (first: number, second: number) => {
    const order = board.order.slice();
    const turns = board.turns.slice();
    const heldPiece = order[first];
    order[first] = order[second];
    order[second] = heldPiece;
    const heldTurn = turns[first];
    turns[first] = turns[second];
    turns[second] = heldTurn;
    began();
    setPicked(null);
    play({ order, turns }, moves + 1);
  };

  const tap = (at: number) => {
    if (won) return;
    if (plan.rotate) {
      const turns = board.turns.slice();
      turns[at] = (turns[at] + 1) % 4;
      began();
      play({ order: board.order, turns }, moves + 1);
      return;
    }
    if (picked === null) {
      setPicked(at);
      return;
    }
    if (picked === at) {
      setPicked(null);
      return;
    }
    if (!neighbours(picked, plan.side).includes(at)) {
      setPicked(at);
      return;
    }
    swap(picked, at);
  };

  const swipe = (at: number, dx: number, dy: number) => {
    if (won) return;
    const last = plan.side - 1;
    const row = Math.trunc(at / plan.side);
    const col = at % plan.side;
    let other: number | null;
    if (Math.abs(dx) > Math.abs(dy)) {
      other = dx > 0 ? (col < last ? at + 1 : null) : col > 0 ? at - 1 : null;
    } else {
      other = dy > 0 ? (row < last ? at + plan.side : null) : row > 0 ? at - plan.side : null;
    }
    if (other !== null) swap(at, other);
  };

  const down = (at: number, event: ReactPointerEvent<HTMLElement>) => {
    if (won) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { at, x: event.clientX, y: event.clientY };
  };

  const up = (at: number, event: ReactPointerEvent<HTMLElement>) => {
    const from = drag.current;
    drag.current = null;
    if (from === null || from.at !== at) return;
    const dx = event.clientX - from.x;
    const dy = event.clientY - from.y;
    if (Math.abs(dx) < DRAG_MIN && Math.abs(dy) < DRAG_MIN) {
      tap(at);
      return;
    }
    swipe(at, dx, dy);
  };

  const press = (at: number, event: ReactKeyboardEvent<HTMLElement>) => {
    if (event.key !== "Enter" && event.key !== " ") return;
    event.preventDefault();
    tap(at);
  };

  const again = () => {
    const order = deal(plan);
    setBoard({ order, turns: dealTurns(plan, order) });
    setPicked(null);
    setMoves(0);
    setWon(false);
    setStartedAt(null);
    setSeconds(0);
    told.current = false;
  };

  return (
    <div className="mx-auto flex w-full max-w-[720px] flex-1 flex-col justify-center px-2 pb-2 pt-1">
      <div className="flex min-h-11 flex-wrap items-center justify-between gap-3 pb-3">
        <div className="flex items-center gap-2">
          <MovePill moves={moves} par={plan.par} />
          {plan.parSeconds !== null ? (
            <SecondsPill seconds={seconds} par={plan.parSeconds} />
          ) : null}
        </div>
        <button
          type="button"
          onClick={again}
          aria-label={AGAIN_LABEL}
          title={AGAIN_LABEL}
          className="flex size-11 shrink-0 items-center justify-center rounded-full border-2 focus-visible:outline-none focus-visible:ring-2"
          style={{ borderColor: KID.line, background: KID.card, color: KID.ink }}
        >
          <Shuffle size={20} aria-hidden />
        </button>
      </div>

      {plan.preview && moves === 0 ? (
        <div className="mb-3 flex justify-center">
          <span
            className="inline-flex items-center gap-2 rounded-full py-[5px] pl-2 pr-3"
            style={{ background: KID.card }}
          >
            <KidSticker src={picture} size={44} />
            <span style={kidHeading(14)}>{PREVIEW_LABEL}</span>
          </span>
        </div>
      ) : null}

      <div className="mx-auto" style={{ width: `min(100%, ${BOARD_MAX}px, 62vh)` }}>
        <div
          className="grid aspect-square w-full overflow-hidden rounded-3xl border-2"
          style={{
            background: KID.card,
            borderColor: KID.line,
            boxShadow: LIFT,
            gridTemplateColumns: `repeat(${plan.side}, minmax(0, 1fr))`,
            gridTemplateRows: `repeat(${plan.side}, minmax(0, 1fr))`,
          }}
        >
          {board.order.map((piece, at) => {
            const chosen = picked === at;
            const col = piece % plan.side;
            const row = Math.trunc(piece / plan.side);
            return (
              <div
                key={at}
                role="button"
                tabIndex={0}
                aria-label={`Tile ${at + 1}`}
                onPointerDown={(event) => down(at, event)}
                onPointerUp={(event) => up(at, event)}
                onKeyDown={(event) => press(at, event)}
                className="relative cursor-pointer overflow-hidden focus-visible:outline-none focus-visible:ring-2"
                style={{ touchAction: "none" }}
              >
                <span
                  className="absolute inset-0"
                  style={{
                    backgroundImage: `url(${picture})`,
                    backgroundSize: `${plan.side * 100}%`,
                    backgroundPosition: `${(col * 100) / (plan.side - 1)}% ${
                      (row * 100) / (plan.side - 1)
                    }%`,
                    transform: `rotate(${board.turns[at] * 90}deg)`,
                  }}
                />
                <span
                  aria-hidden
                  className="pointer-events-none absolute inset-0 border-solid"
                  style={{
                    borderColor: chosen ? KID.blue : KID.card,
                    borderWidth: chosen ? 4 : 2,
                  }}
                />
              </div>
            );
          })}
        </div>
      </div>

      {plan.rotate ? (
        <p className="mt-3 text-center" style={kidHeading(15, KID.quiet)}>
          {TURN_LABEL}
        </p>
      ) : null}
    </div>
  );
}