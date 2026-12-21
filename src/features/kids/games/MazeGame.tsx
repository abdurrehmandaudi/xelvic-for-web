import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { PointerEvent as ReactPointerEvent, ReactElement } from "react";
import { Flag, Star } from "lucide-react";
import { KID, KidTimer, kidHeading } from "@/features/kids/style";
import { mazeSeconds, mazeStars, mazePlan } from "@/features/kids/tuning";
import type { KidGameProps } from "@/features/kids/games/types";
import { tr } from "@/i18n/live";

const KID_STAR = "/kids/kid_star.png";
const TRAIL_WASH = "rgba(47, 107, 255, 0.15)";
const START_WASH = "#E4F6E7";
const TAP_SLOP = 24;
const THUMB = 44;
const CELL_CAP = 64;

interface Maze {
  size: number;
  east: boolean[];
  south: boolean[];
  start: number;
  exit: number;
  keys: number[];
  path: number[];
}

type Roll = () => number;

function makeRoll(seed: number): Roll {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function shuffled<T>(items: readonly T[], roll: Roll): T[] {
  const copy = [...items];
  for (let at = copy.length - 1; at > 0; at -= 1) {
    const pick = Math.floor(roll() * (at + 1));
    const held = copy[at];
    copy[at] = copy[pick];
    copy[pick] = held;
  }
  return copy;
}

function neighbourStep(size: number, at: number, direction: number): number {
  const row = Math.floor(at / size);
  const col = at % size;
  if (direction === 0) return row === 0 ? -1 : at - size;
  if (direction === 1) return col === size - 1 ? -1 : at + 1;
  if (direction === 2) return row === size - 1 ? -1 : at + size;
  if (direction === 3) return col === 0 ? -1 : at - 1;
  return -1;
}

function openSide(
  east: boolean[],
  south: boolean[],
  size: number,
  at: number,
  direction: number,
): void {
  if (direction === 0) south[at - size] = false;
  else if (direction === 1) east[at] = false;
  else if (direction === 2) south[at] = false;
  else if (direction === 3) east[at - 1] = false;
}

function openWays(
  east: boolean[],
  south: boolean[],
  size: number,
  at: number,
): number[] {
  const row = Math.floor(at / size);
  const col = at % size;
  const ways: number[] = [];
  if (row > 0 && !south[at - size]) ways.push(0);
  if (col < size - 1 && !east[at]) ways.push(1);
  if (row < size - 1 && !south[at]) ways.push(2);
  if (col > 0 && !east[at - 1]) ways.push(3);
  return ways;
}

function wallAt(maze: Maze, at: number, direction: number): boolean {
  const size = maze.size;
  const row = Math.floor(at / size);
  const col = at % size;
  if (direction === 0) return row === 0 || maze.south[at - size];
  if (direction === 1) return col === size - 1 || maze.east[at];
  if (direction === 2) return row === size - 1 || maze.south[at];
  if (direction === 3) return col === 0 || maze.east[at - 1];
  return true;
}

function neighboursOf(maze: Maze, at: number): number[] {
  const size = maze.size;
  const rooms: number[] = [];
  if (!wallAt(maze, at, 0)) rooms.push(at - size);
  if (!wallAt(maze, at, 1)) rooms.push(at + 1);
  if (!wallAt(maze, at, 2)) rooms.push(at + size);
  if (!wallAt(maze, at, 3)) rooms.push(at - 1);
  return rooms;
}

function pathBetween(maze: Maze, from: number, to: number): number[] {
  const size = maze.size;
  const cameFrom = new Array<number>(size * size).fill(-1);
  cameFrom[from] = from;
  const queue = [from];
  let head = 0;

  while (head < queue.length) {
    const at = queue[head];
    head += 1;
    if (at === to) break;
    for (const next of neighboursOf(maze, at)) {
      if (cameFrom[next] !== -1) continue;
      cameFrom[next] = at;
      queue.push(next);
    }
  }

  if (cameFrom[to] === -1) return [];
  const route = [to];
  let at = to;
  while (at !== from) {
    at = cameFrom[at];
    route.push(at);
  }
  return route.reverse();
}

function makeMaze(
  size: number,
  braidPercent: number,
  keyCount: number,
  seed: number,
): Maze {
  const rooms = size * size;
  const east = new Array<boolean>(rooms).fill(true);
  const south = new Array<boolean>(rooms).fill(true);
  const roll = makeRoll(seed);

  const reached = new Array<boolean>(rooms).fill(false);
  const stack = [0];
  reached[0] = true;
  while (stack.length > 0) {
    const at = stack[stack.length - 1];
    const ways: number[] = [];
    for (let direction = 0; direction < 4; direction += 1) {
      const next = neighbourStep(size, at, direction);
      if (next >= 0 && !reached[next]) ways.push(direction);
    }
    if (ways.length === 0) {
      stack.pop();
      continue;
    }
    const direction = ways[Math.floor(roll() * ways.length)];
    openSide(east, south, size, at, direction);
    const next = neighbourStep(size, at, direction);
    reached[next] = true;
    stack.push(next);
  }

  if (braidPercent > 0) {
    const deadEnds: number[] = [];
    for (let at = 0; at < rooms; at += 1) {
      if (openWays(east, south, size, at).length === 1) deadEnds.push(at);
    }
    const ends = shuffled(deadEnds, roll);
    const wanted = Math.floor((ends.length * braidPercent) / 100);
    for (let i = 0; i < wanted; i += 1) {
      const at = ends[i];
      const closed: number[] = [];
      for (let direction = 0; direction < 4; direction += 1) {
        if (
          neighbourStep(size, at, direction) >= 0 &&
          !openWays(east, south, size, at).includes(direction)
        ) {
          closed.push(direction);
        }
      }
      if (closed.length === 0) continue;
      openSide(east, south, size, at, closed[Math.floor(roll() * closed.length)]);
    }
  }

  const start = 0;
  const exit = rooms - 1;
  const route = pathBetween(
    { size, east, south, start, exit, keys: [], path: [] },
    start,
    exit,
  );

  const keys: number[] = [];
  const wanted = Math.min(keyCount, Math.max(0, route.length - 2));
  for (let i = 1; i <= wanted; i += 1) {
    const at = route[Math.floor((route.length * i) / (wanted + 1))];
    if (!keys.includes(at)) keys.push(at);
  }

  return { size, east, south, start, exit, keys, path: route };
}

export function MazeGame({ level, onFinish, onTimeout }: KidGameProps) {
  return <MazeBoard key={level} level={level} onFinish={onFinish} onTimeout={onTimeout} />;
}

function MazeBoard({ level, onFinish, onTimeout }: KidGameProps) {
  const plan = useMemo(() => mazePlan(level), [level]);
  const [maze] = useState(() =>
    makeMaze(plan.size, plan.braidPercent, plan.keys, Date.now()),
  );
  const seconds = mazeSeconds(plan, Math.max(0, maze.path.length - 1));
  const [player, setPlayer] = useState(maze.start);
  const [trail, setTrail] = useState<Set<number>>(() => new Set([maze.start]));
  const [collected, setCollected] = useState<Set<number>>(() => new Set<number>());
  const [done, setDone] = useState(false);
  const [outOfTime, setOutOfTime] = useState(false);
  const [box, setBox] = useState({ width: 0, height: 0 });
  const boxRef = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; y: number } | null>(null);
  const finished = useRef(false);
  const startedAt = useRef<number | null>(plan.timed ? Date.now() : null);
  const moveRef = useRef<(direction: number) => void>(() => {});

  const live = !done && !outOfTime;
  const open = collected.size >= maze.keys.length;

  useLayoutEffect(() => {
    const node = boxRef.current;
    if (!node) return;
    const read = () => setBox({ width: node.clientWidth, height: node.clientHeight });
    read();
    const observer = new ResizeObserver(read);
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  function finish() {
    if (finished.current) return;
    finished.current = true;
    setDone(true);
    const started = startedAt.current;
    const taken = started === null ? 0 : Math.floor((Date.now() - started) / 1000);
    onFinish({
      stars: mazeStars(plan, taken, plan.timed ? seconds : 0, true),
      headline: "You found the way out!",
      sticker: KID_STAR,
      seed: 31,
    });
  }

  function step(to: number) {
    if (finished.current || done || outOfTime) return;
    if (!neighboursOf(maze, player).includes(to)) return;
    if (startedAt.current === null) startedAt.current = Date.now();
    const walked = new Set(trail);
    walked.add(to);
    setTrail(walked);
    setPlayer(to);

    let picked = collected;
    if (maze.keys.includes(to) && !collected.has(to)) {
      picked = new Set(collected);
      picked.add(to);
      setCollected(picked);
    }
    if (to === maze.exit && picked.size >= maze.keys.length) finish();
  }

  function move(direction: number) {
    if (finished.current || done || outOfTime) return;
    const to = neighbourStep(maze.size, player, direction);
    if (to >= 0) step(to);
  }

  function timeUp() {
    if (finished.current) return;
    finished.current = true;
    setOutOfTime(true);
    onTimeout();
  }

  moveRef.current = move;

  useEffect(() => {
    if (!live) return;
    const ways: Record<string, number> = {
      ArrowUp: 0,
      ArrowRight: 1,
      ArrowDown: 2,
      ArrowLeft: 3,
    };
    const onKey = (event: KeyboardEvent) => {
      const held = event.target instanceof HTMLElement ? event.target : null;
      if (held?.closest("input, textarea, select, [contenteditable='true']")) return;
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      const direction = ways[event.key];
      if (direction === undefined) return;
      event.preventDefault();
      moveRef.current(direction);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [live]);

  function press(event: ReactPointerEvent<HTMLDivElement>) {
    drag.current = { x: event.clientX, y: event.clientY };
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function release(event: ReactPointerEvent<HTMLDivElement>) {
    const from = drag.current;
    drag.current = null;
    if (from === null) return;
    const dx = event.clientX - from.x;
    const dy = event.clientY - from.y;
    if (Math.abs(dx) < TAP_SLOP && Math.abs(dy) < TAP_SLOP) {
      const rect = event.currentTarget.getBoundingClientRect();
      const col = Math.floor((event.clientX - rect.left) / cell);
      const row = Math.floor((event.clientY - rect.top) / cell);
      if (col >= 0 && row >= 0 && col < across && row < across) {
        step((startRow + row) * size + (startCol + col));
      }
      return;
    }
    if (Math.abs(dx) > Math.abs(dy)) move(dx > 0 ? 1 : 3);
    else move(dy > 0 ? 2 : 0);
  }

  if (!live) return null;

  const size = maze.size;
  const limit = Math.min(box.width - 8, box.height - 8);
  const across =
    limit > 0
      ? Math.min(Math.max(Math.floor(limit / THUMB), 5), Math.max(5, size))
      : 0;
  const cell = across > 0 ? Math.min(limit / across, CELL_CAP) : 0;
  const side = cell * across;
  const walkerRow = Math.floor(player / size);
  const walkerCol = player % size;
  const startRow =
    side > 0 ? Math.max(0, Math.min(walkerRow - Math.floor(across / 2), size - across)) : 0;
  const startCol =
    side > 0 ? Math.max(0, Math.min(walkerCol - Math.floor(across / 2), size - across)) : 0;

  const pours: ReactElement[] = [];
  const markers: ReactElement[] = [];
  let walls = "";
  const stroke = Math.min(3, Math.max(1.5, cell * 0.08));

  if (side > 0) {
    for (let row = startRow; row < startRow + across; row += 1) {
      for (let col = startCol; col < startCol + across; col += 1) {
        const at = row * size + col;
        const x = (col - startCol) * cell;
        const y = (row - startRow) * cell;
        if (at === maze.start) {
          pours.push(
            <rect key={`p${at}`} x={x} y={y} width={cell} height={cell} fill={START_WASH} />,
          );
        } else if (trail.has(at)) {
          pours.push(
            <rect
              key={`p${at}`}
              x={x + 2}
              y={y + 2}
              width={Math.max(0, cell - 4)}
              height={Math.max(0, cell - 4)}
              fill={TRAIL_WASH}
            />,
          );
        }
        if (wallAt(maze, at, 0)) walls += `M${x} ${y}H${x + cell}`;
        if (wallAt(maze, at, 3)) walls += `M${x} ${y}V${y + cell}`;
        if (row === size - 1) walls += `M${x} ${y + cell}H${x + cell}`;
        if (col === size - 1) walls += `M${x + cell} ${y}V${y + cell}`;
      }
    }

    for (const at of maze.keys) {
      if (collected.has(at)) continue;
      const mark = cell * 0.66;
      markers.push(
        <Star
          key={`k${at}`}
          size={mark}
          color={KID.gold}
          fill={KID.gold}
          strokeWidth={1.6}
          aria-hidden
          style={{
            position: "absolute",
            left: (at % size - startCol) * cell + (cell - mark) / 2,
            top: (Math.floor(at / size) - startRow) * cell + (cell - mark) / 2,
          }}
        />,
      );
    }

    const flag = cell * 0.8;
    markers.push(
      <Flag
        key="exit"
        size={flag}
        strokeWidth={2.2}
        color={open ? KID.right : KID.quiet}
        fill={open ? KID.right : KID.quiet}
        aria-hidden
        style={{
          position: "absolute",
          left: (maze.exit % size - startCol) * cell + (cell - flag) / 2,
          top: (Math.floor(maze.exit / size) - startRow) * cell + (cell - flag) / 2,
        }}
      />,
    );
  }

  const walker = cell * 0.62;

  return (
    <div
      className="mx-auto flex w-full max-w-[880px] flex-1 flex-col justify-center px-2 pb-2 pt-1"
      style={{ minHeight: "calc(100dvh - 7rem)" }}
    >
      <div className="flex min-h-11 items-center justify-between gap-2">
        <p className="min-w-0 flex-1" style={kidHeading(18)}>
          {tr("Walk to the flag")}
        </p>
        {maze.keys.length > 0 ? (
          <span
            className="inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1.5"
            style={{ background: KID.card }}
          >
            <Star size={18} color={KID.gold} fill={KID.gold} strokeWidth={1.6} aria-hidden />
            <span style={kidHeading(16)}>{maze.keys.length - collected.size}</span>
          </span>
        ) : null}
        {plan.timed ? <KidTimer seconds={seconds} onDone={timeUp} /> : null}
      </div>

      <div ref={boxRef} className="mt-2.5 grid min-h-[240px] flex-1 place-items-center">
        {side > 0 ? (
          <div
            className="relative overflow-hidden rounded-[24px] p-1"
            style={{
              width: side + 8,
              height: side + 8,
              background: KID.card,
              boxShadow: "0 4px 18px rgba(0, 0, 0, 0.08)",
            }}
          >
            <div
              dir="ltr"
              role="application"
              aria-label={tr("Maze board")}
              className="relative select-none focus-visible:ring-2 focus-visible:outline-none"
              style={{ width: side, height: side, touchAction: "none" }}
              onPointerDown={press}
              onPointerUp={release}
            >
              <svg
                width={side}
                height={side}
                viewBox={`0 0 ${side} ${side}`}
                aria-hidden
                className="absolute inset-0"
              >
                {pours}
                <path
                  d={walls}
                  fill="none"
                  stroke={KID.ink}
                  strokeWidth={stroke}
                  strokeLinecap="round"
                />
              </svg>
              {markers}
              <span
                className="pointer-events-none absolute rounded-full"
                style={{
                  left: (walkerCol - startCol) * cell + (cell - walker) / 2,
                  top: (walkerRow - startRow) * cell + (cell - walker) / 2,
                  width: walker,
                  height: walker,
                  background: KID.blue,
                  border: `2px solid ${KID.card}`,
                }}
              />
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
