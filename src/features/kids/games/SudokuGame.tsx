import { useEffect, useMemo, useRef, useState } from "react";
import { Delete, Pencil, type LucideIcon } from "lucide-react";
import { KID, LOOK, kidHeading } from "@/features/kids/style";
import { sudokuPlan, sudokuStars } from "@/features/kids/tuning";
import type { KidGameProps } from "@/features/kids/games/types";
import { tr } from "@/i18n/live";

type Roll = () => number;

interface SudokuPuzzle {
  size: number;
  givens: number[];
  solution: number[];
  tier: number;
}

function makeRoll(seed: number): Roll {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

function rollInt(roll: Roll, bound: number): number {
  return Math.floor(roll() * bound);
}

function shuffle<T>(items: T[], roll: Roll): T[] {
  for (let at = items.length - 1; at > 0; at -= 1) {
    const swap = rollInt(roll, at + 1);
    const held = items[at];
    items[at] = items[swap];
    items[swap] = held;
  }
  return items;
}

function boxRowsOf(size: number): number {
  return size === 9 ? 3 : 2;
}

function boxColsOf(size: number): number {
  return size === 4 ? 2 : 3;
}

function boxOf(size: number, at: number): number {
  const row = Math.floor(at / size);
  const col = at % size;
  return (
    Math.floor(row / boxRowsOf(size)) * Math.floor(size / boxColsOf(size)) +
    Math.floor(col / boxColsOf(size))
  );
}

function shareUnit(size: number, first: number, second: number): boolean {
  return (
    Math.floor(first / size) === Math.floor(second / size) ||
    first % size === second % size ||
    boxOf(size, first) === boxOf(size, second)
  );
}

function allowed(board: number[], size: number, at: number): Set<number> {
  const out = new Set<number>();
  for (let digit = 1; digit <= size; digit += 1) out.add(digit);
  const row = Math.floor(at / size);
  const col = at % size;
  const box = boxOf(size, at);
  for (let other = 0; other < board.length; other += 1) {
    const digit = board[other];
    if (digit === 0 || other === at) continue;
    if (
      Math.floor(other / size) === row ||
      other % size === col ||
      boxOf(size, other) === box
    ) {
      out.delete(digit);
    }
  }
  return out;
}

function bitCount(mask: number): number {
  let held = mask;
  let count = 0;
  while (held !== 0) {
    held &= held - 1;
    count += 1;
  }
  return count;
}

function fillGrid(size: number, roll: Roll): number[] | null {
  const cells = size * size;
  const board = new Array<number>(cells).fill(0);
  const rows = new Array<number>(size).fill(0);
  const cols = new Array<number>(size).fill(0);
  const boxes = new Array<number>(size).fill(0);

  function walk(at: number): boolean {
    if (at === cells) return true;
    const row = Math.floor(at / size);
    const col = at % size;
    const box = boxOf(size, at);
    const digits = shuffle(
      Array.from({ length: size }, (_, index) => index + 1),
      roll,
    );
    for (const digit of digits) {
      const bit = 1 << digit;
      if ((rows[row] | cols[col] | boxes[box]) & bit) continue;
      board[at] = digit;
      rows[row] |= bit;
      cols[col] |= bit;
      boxes[box] |= bit;
      if (walk(at + 1)) return true;
      board[at] = 0;
      rows[row] &= ~bit;
      cols[col] &= ~bit;
      boxes[box] &= ~bit;
    }
    return false;
  }

  return walk(0) ? board : null;
}

function countSolutions(grid: number[], size: number, limit: number): number {
  const cells = size * size;
  const rows = new Array<number>(size).fill(0);
  const cols = new Array<number>(size).fill(0);
  const boxes = new Array<number>(size).fill(0);
  const work = grid.slice();

  for (let at = 0; at < cells; at += 1) {
    const digit = work[at];
    if (digit === 0) continue;
    const row = Math.floor(at / size);
    const col = at % size;
    const box = boxOf(size, at);
    const bit = 1 << digit;
    if ((rows[row] | cols[col] | boxes[box]) & bit) return 0;
    rows[row] |= bit;
    cols[col] |= bit;
    boxes[box] |= bit;
  }

  const full = (1 << (size + 1)) - 2;
  let found = 0;

  function walk(): boolean {
    if (found >= limit) return true;
    let best = -1;
    let bestMask = 0;
    let bestCount = size + 1;
    for (let at = 0; at < cells; at += 1) {
      if (work[at] !== 0) continue;
      const row = Math.floor(at / size);
      const col = at % size;
      const box = boxOf(size, at);
      const mask = full & ~(rows[row] | cols[col] | boxes[box]);
      const count = bitCount(mask);
      if (count === 0) return false;
      if (count < bestCount) {
        best = at;
        bestMask = mask;
        bestCount = count;
        if (count === 1) break;
      }
    }
    if (best < 0) {
      found += 1;
      return found >= limit;
    }

    const row = Math.floor(best / size);
    const col = best % size;
    const box = boxOf(size, best);
    let mask = bestMask;
    while (mask !== 0) {
      const bit = mask & -mask;
      mask ^= bit;
      const digit = 31 - Math.clz32(bit);
      work[best] = digit;
      rows[row] |= bit;
      cols[col] |= bit;
      boxes[box] |= bit;
      const stop = walk();
      work[best] = 0;
      rows[row] &= ~bit;
      cols[col] &= ~bit;
      boxes[box] &= ~bit;
      if (stop || found >= limit) return true;
    }
    return false;
  }

  walk();
  return found;
}

function dig(solution: number[], size: number, keep: number, roll: Roll): number[] {
  const board = solution.slice();
  const order = shuffle(
    Array.from({ length: board.length }, (_, at) => at),
    roll,
  );
  let printed = board.length;

  for (const at of order) {
    if (printed <= keep) break;
    const was = board[at];
    board[at] = 0;
    if (countSolutions(board, size, 2) === 1) {
      printed -= 1;
    } else {
      board[at] = was;
    }
  }
  return board;
}

function sameCells(left: number[], right: number[]): boolean {
  if (left.length !== right.length) return false;
  for (const at of left) {
    if (!right.includes(at)) return false;
  }
  return true;
}

class TierBoard {
  readonly size: number;
  readonly grid: number[];
  readonly candidates: Set<number>[];
  readonly rows: number[][];
  readonly cols: number[][];
  readonly boxes: number[][];

  constructor(size: number, puzzle: number[]) {
    this.size = size;
    this.grid = puzzle.slice();
    this.candidates = Array.from({ length: size * size }, () => new Set<number>());
    const insideRows = boxRowsOf(size);
    const insideCols = boxColsOf(size);
    const across = Math.floor(size / insideCols);
    this.rows = Array.from({ length: size }, (_, row) =>
      Array.from({ length: size }, (_, col) => row * size + col),
    );
    this.cols = Array.from({ length: size }, (_, col) =>
      Array.from({ length: size }, (_, row) => row * size + col),
    );
    this.boxes = Array.from({ length: size }, (_, box) =>
      Array.from(
        { length: size },
        (_, index) =>
          (Math.floor(box / across) * insideRows + Math.floor(index / insideCols)) *
            size +
          (box % across) * insideCols +
          (index % insideCols),
      ),
    );
    for (let at = 0; at < this.grid.length; at += 1) {
      if (this.grid[at] === 0) this.candidates[at] = allowed(this.grid, size, at);
    }
  }

  solved(): boolean {
    return this.grid.every((digit) => digit !== 0);
  }

  tier(): number {
    let used = 0;
    for (;;) {
      if (this.solved()) return used;
      if (this.singles()) continue;
      if (this.pairs()) {
        used = Math.max(used, 1);
        continue;
      }
      if (this.locked()) {
        used = Math.max(used, 2);
        continue;
      }
      if (this.xwing()) {
        used = Math.max(used, 3);
        continue;
      }
      return 4;
    }
  }

  private place(at: number, digit: number): void {
    this.grid[at] = digit;
    this.candidates[at].clear();
    for (const other of this.peers(at)) this.candidates[other].delete(digit);
  }

  private peers(at: number): number[] {
    const row = Math.floor(at / this.size);
    const col = at % this.size;
    const box = boxOf(this.size, at);
    const out = new Set<number>();
    for (const cell of this.rows[row]) out.add(cell);
    for (const cell of this.cols[col]) out.add(cell);
    for (const cell of this.boxes[box]) out.add(cell);
    out.delete(at);
    return [...out];
  }

  private singles(): boolean {
    for (let at = 0; at < this.grid.length; at += 1) {
      if (this.grid[at] === 0 && this.candidates[at].size === 1) {
        const digit = [...this.candidates[at]][0];
        this.place(at, digit);
        return true;
      }
    }
    for (const unit of [...this.rows, ...this.cols, ...this.boxes]) {
      for (let digit = 1; digit <= this.size; digit += 1) {
        let home = -1;
        let count = 0;
        for (const at of unit) {
          if (this.grid[at] === 0 && this.candidates[at].has(digit)) {
            home = at;
            count += 1;
          }
        }
        if (count === 1) {
          this.place(home, digit);
          return true;
        }
      }
    }
    return false;
  }

  private pairs(): boolean {
    const size = this.size;
    let changed = false;
    for (const unit of [...this.rows, ...this.cols, ...this.boxes]) {
      const byPair = new Map<string, number[]>();
      for (const at of unit) {
        if (this.grid[at] !== 0 || this.candidates[at].size !== 2) continue;
        const digits = [...this.candidates[at]].sort((left, right) => left - right);
        const key = `${digits[0]}-${digits[1]}`;
        const held = byPair.get(key);
        if (held === undefined) byPair.set(key, [at]);
        else held.push(at);
      }
      for (const cells of byPair.values()) {
        if (cells.length !== 2) continue;
        const pair = new Set(this.candidates[cells[0]]);
        for (const at of unit) {
          if (cells.includes(at) || this.grid[at] !== 0) continue;
          for (const digit of pair) {
            if (this.candidates[at].delete(digit)) changed = true;
          }
        }
      }

      for (let first = 1; first <= size; first += 1) {
        const firstCells: number[] = [];
        for (const at of unit) {
          if (this.grid[at] === 0 && this.candidates[at].has(first)) firstCells.push(at);
        }
        if (firstCells.length !== 2) continue;
        for (let second = first + 1; second <= size; second += 1) {
          const secondCells: number[] = [];
          for (const at of unit) {
            if (this.grid[at] === 0 && this.candidates[at].has(second)) {
              secondCells.push(at);
            }
          }
          if (secondCells.length !== 2) continue;
          if (!sameCells(firstCells, secondCells)) continue;
          for (const at of firstCells) {
            if (this.candidates[at].size > 2) {
              this.candidates[at].clear();
              this.candidates[at].add(first);
              this.candidates[at].add(second);
              changed = true;
            }
          }
        }
      }
    }
    return changed;
  }

  private locked(): boolean {
    const size = this.size;
    let changed = false;
    for (const unit of this.boxes) {
      for (let digit = 1; digit <= size; digit += 1) {
        const spots: number[] = [];
        for (const at of unit) {
          if (this.grid[at] === 0 && this.candidates[at].has(digit)) spots.push(at);
        }
        if (spots.length < 2) continue;

        if (spots.every((at) => Math.floor(at / size) === Math.floor(spots[0] / size))) {
          const row = Math.floor(spots[0] / size);
          for (const at of this.rows[row]) {
            if (unit.includes(at) || this.grid[at] !== 0) continue;
            if (this.candidates[at].delete(digit)) changed = true;
          }
        }

        if (spots.every((at) => at % size === spots[0] % size)) {
          const col = spots[0] % size;
          for (const at of this.cols[col]) {
            if (unit.includes(at) || this.grid[at] !== 0) continue;
            if (this.candidates[at].delete(digit)) changed = true;
          }
        }
      }
    }

    for (const line of [...this.rows, ...this.cols]) {
      for (let digit = 1; digit <= size; digit += 1) {
        const spots: number[] = [];
        for (const at of line) {
          if (this.grid[at] === 0 && this.candidates[at].has(digit)) spots.push(at);
        }
        if (spots.length < 2) continue;
        const box = boxOf(size, spots[0]);
        if (!spots.every((at) => boxOf(size, at) === box)) continue;
        for (const at of this.boxes[box]) {
          if (line.includes(at) || this.grid[at] !== 0) continue;
          if (this.candidates[at].delete(digit)) changed = true;
        }
      }
    }
    return changed;
  }

  private xwing(): boolean {
    let changed = false;
    for (let digit = 1; digit <= this.size; digit += 1) {
      const down = this.xwingOn(this.rows, this.cols, digit, true);
      const across = this.xwingOn(this.cols, this.rows, digit, false);
      changed = down || across || changed;
    }
    return changed;
  }

  private xwingOn(
    lineUnits: number[][],
    crossUnits: number[][],
    digit: number,
    lineIsRow: boolean,
  ): boolean {
    let changed = false;
    const pairs = new Map<number, number[]>();
    const byKey = new Map<string, number[]>();
    for (let line = 0; line < lineUnits.length; line += 1) {
      const spots: number[] = [];
      for (const at of lineUnits[line]) {
        if (this.grid[at] === 0 && this.candidates[at].has(digit)) spots.push(at);
      }
      if (spots.length !== 2) continue;
      const first = lineIsRow ? spots[0] % this.size : Math.floor(spots[0] / this.size);
      const second = lineIsRow ? spots[1] % this.size : Math.floor(spots[1] / this.size);
      pairs.set(line, [first, second]);
      const key = first < second ? `${first}-${second}` : `${second}-${first}`;
      const held = byKey.get(key);
      if (held === undefined) byKey.set(key, [line]);
      else held.push(line);
    }

    for (const lines of byKey.values()) {
      if (lines.length !== 2) continue;
      const pair = pairs.get(lines[0]);
      if (pair === undefined) continue;
      for (const cross of [pair[0], pair[1]]) {
        for (const at of crossUnits[cross]) {
          const line = lineIsRow ? Math.floor(at / this.size) : at % this.size;
          if (lines.includes(line)) continue;
          if (this.grid[at] === 0 && this.candidates[at].delete(digit)) changed = true;
        }
      }
    }
    return changed;
  }
}

function tierOf(puzzle: number[], size: number): number {
  return new TierBoard(size, puzzle).tier();
}

function restoreToTier(
  board: number[],
  solution: number[],
  size: number,
  tier: number,
  roll: Roll,
): void {
  let guard = board.length;
  while (guard > 0 && tierOf(board, size) > tier) {
    guard -= 1;
    const blanks: number[] = [];
    for (let at = 0; at < board.length; at += 1) {
      if (board[at] === 0) blanks.push(at);
    }
    if (blanks.length === 0) return;
    const at = blanks[rollInt(roll, blanks.length)];
    board[at] = solution[at];
  }
}

function fallbackSudoku(
  size: number,
  wanted: number,
  tier: number,
  roll: Roll,
): SudokuPuzzle {
  const filled = fillGrid(size, roll);
  const solution =
    filled ??
    Array.from({ length: size * size }, (_, at) => {
      const row = Math.floor(at / size);
      const col = at % size;
      return (
        ((row * boxColsOf(size) + Math.floor(row / boxRowsOf(size)) + col) % size) + 1
      );
    });
  const board = solution.slice();
  for (let at = 0; at < board.length && board.length - at > wanted; at += 1) {
    board[at] = 0;
  }
  return {
    size,
    givens: board,
    solution,
    tier: Math.max(0, Math.min(3, tier)),
  };
}

function makeSudoku(size: number, givens: number, tier: number, seed: number): SudokuPuzzle {
  const roll = makeRoll(seed);
  const wanted = Math.max(1, Math.min(size * size - 1, givens));
  let best: SudokuPuzzle | null = null;
  let bestGap = size * size + 1;

  for (let attempt = 0; attempt < 3; attempt += 1) {
    const solution = fillGrid(size, roll);
    if (solution === null) continue;

    const board = dig(solution, size, wanted, roll);
    restoreToTier(board, solution, size, tier, roll);

    const gap = board.filter((digit) => digit !== 0).length - wanted;
    if (gap < bestGap) {
      best = { size, givens: board, solution, tier: tierOf(board, size) };
      bestGap = gap;
    }
    if (gap === 0) break;
  }

  return best ?? fallbackSudoku(size, wanted, tier, roll);
}

function clashesOf(board: number[], size: number): Set<number> {
  const out = new Set<number>();
  for (let at = 0; at < board.length; at += 1) {
    const digit = board[at];
    if (digit === 0) continue;
    for (let other = 0; other < board.length; other += 1) {
      if (other === at || board[other] !== digit) continue;
      if (!shareUnit(size, at, other)) continue;
      out.add(at);
      out.add(other);
    }
  }
  return out;
}

export function SudokuGame({ level, onFinish, onTimeout }: KidGameProps) {
  void onTimeout;
  const plan = useMemo(() => sudokuPlan(level), [level]);
  const seed = useMemo(() => Date.now() + Math.floor(Math.random() * 1000000), []);
  const puzzle = useMemo(
    () => makeSudoku(plan.size, plan.givens, plan.tier, seed),
    [plan, seed],
  );

  const [board, setBoard] = useState<number[]>(() => puzzle.givens.slice());
  const [notes, setNotes] = useState<Set<number>[]>(() =>
    Array.from({ length: puzzle.size * puzzle.size }, () => new Set<number>()),
  );
  const [selected, setSelected] = useState<number | null>(null);
  const [noteMode, setNoteMode] = useState(false);
  const [mistakes, setMistakes] = useState(0);
  const [clashes, setClashes] = useState<Set<number>>(() => new Set<number>());
  const [done, setDone] = useState(false);
  const finished = useRef(false);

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

  const size = plan.size;
  const cell = Math.min(64, Math.max(36, (stageWidth - 4) / size));
  const side = cell * size;

  function finish(usedMistakes: number) {
    if (finished.current) return;
    finished.current = true;
    setDone(true);
    setSelected(null);
    onFinish({
      stars: sudokuStars(plan, usedMistakes),
      headline: "Every box filled!",
      sticker: "/kids/kid_animals_star.webp",
      seed: 23,
    });
  }

  function select(at: number) {
    if (done) return;
    setSelected(at);
  }

  function place(digit: number) {
    if (done || selected === null) return;
    const at = selected;
    if (puzzle.givens[at] !== 0) return;

    if (digit !== 0 && noteMode) {
      setNotes((held) => {
        const next = held.slice();
        const cellNotes = new Set(next[at]);
        if (cellNotes.has(digit)) cellNotes.delete(digit);
        else cellNotes.add(digit);
        next[at] = cellNotes;
        return next;
      });
      return;
    }

    const before = board[at];
    const nextBoard = board.slice();
    nextBoard[at] = digit;
    const nextNotes = notes.map((held) => new Set(held));
    nextNotes[at].clear();
    if (digit !== 0 && before !== digit) {
      for (let other = 0; other < nextBoard.length; other += 1) {
        if (shareUnit(size, at, other)) nextNotes[other].delete(digit);
      }
    }
    const nextClashes = clashesOf(nextBoard, size);
    const nextMistakes =
      digit !== 0 && before !== digit && nextClashes.has(at) ? mistakes + 1 : mistakes;

    setBoard(nextBoard);
    setNotes(nextNotes);
    setClashes(nextClashes);
    setMistakes(nextMistakes);

    if (nextBoard.every((value) => value !== 0) && nextClashes.size === 0) {
      finish(nextMistakes);
    }
  }

  function cellAt(at: number) {
    const row = Math.floor(at / size);
    const col = at % size;
    const digit = board[at];
    const given = puzzle.givens[at] !== 0;
    const clash = clashes.has(at);
    const right = col === size - 1 ? 0 : (col + 1) % plan.boxCols === 0 ? 2 : 1;
    const bottom = row === size - 1 ? 0 : (row + 1) % plan.boxRows === 0 ? 2 : 1;
    const sameDigit =
      selected !== null && board[selected] !== 0 && digit === board[selected];
    const ground =
      selected === at
        ? "rgba(47, 107, 255, 0.2)"
        : sameDigit
          ? "rgba(255, 233, 166, 0.75)"
          : selected !== null && shareUnit(size, at, selected)
            ? "rgba(207, 227, 255, 0.4)"
            : LOOK.card;

    return (
      <button
        key={at}
        type="button"
        data-testid={`sudoku-cell-${row}-${col}`}
        onClick={() => select(at)}
        className="flex items-center justify-center focus-visible:outline-none"
        style={{
          boxSizing: "border-box",
          background: ground,
          padding: 3,
          borderRightWidth: right,
          borderRightStyle: "solid",
          borderRightColor: right === 2 ? KID.ink : KID.line,
          borderBottomWidth: bottom,
          borderBottomStyle: "solid",
          borderBottomColor: bottom === 2 ? KID.ink : KID.line,
          boxShadow: clash ? `inset 0 0 0 2px ${KID.quiet}` : undefined,
        }}
      >
        {digit !== 0 ? (
          <span
            style={kidHeading(
              cell * 0.62,
              clash ? KID.quiet : given ? KID.ink : LOOK.blue,
            )}
          >
            {digit}
          </span>
        ) : (
          notesAt(at)
        )}
      </button>
    );
  }

  function notesAt(at: number) {
    const held = notes[at];
    if (held.size === 0) return null;
    const rows = plan.boxRows;
    const cols = plan.boxCols;
    if (rows * cols < size) return null;
    return (
      <span
        className="grid size-full"
        style={{
          gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`,
          gridAutoRows: "minmax(0, 1fr)",
        }}
      >
        {Array.from({ length: rows * cols }, (_, slot) => (
          <span
            key={slot}
            className="flex items-center justify-center"
            style={kidHeading(cell * 0.22, KID.quiet)}
          >
            {held.has(slot + 1) ? slot + 1 : ""}
          </span>
        ))}
      </span>
    );
  }

  function digitKey(digit: number) {
    const used = board.filter((value) => value === digit).length >= size;
    return (
      <button
        key={digit}
        type="button"
        data-testid={`sudoku-digit-${digit}`}
        onClick={() => place(digit)}
        className="flex h-[46px] items-center justify-center rounded-xl border-2 focus-visible:outline-none focus-visible:ring-2"
        style={{
          width: "clamp(38px, calc((100% - 30px) / 6), 52px)",
          borderColor: KID.line,
          background: used ? KID.sky : LOOK.card,
          ...kidHeading(22, used ? KID.quiet : LOOK.blue),
        }}
      >
        {digit}
      </button>
    );
  }

  function actionKey(
    key: string,
    Mark: LucideIcon,
    label: string,
    active: boolean,
    onTap: () => void,
  ) {
    return (
      <button
        key={key}
        type="button"
        data-testid={key}
        aria-pressed={active}
        onClick={onTap}
        className="flex h-[46px] items-center gap-1.5 rounded-[14px] border-2 px-4 focus-visible:outline-none focus-visible:ring-2"
        style={{
          background: active ? "#DEE7FF" : LOOK.card,
          borderColor: active ? LOOK.blue : KID.line,
        }}
      >
        <Mark size={20} color={active ? LOOK.blue : KID.ink} aria-hidden />
        <span style={kidHeading(16, active ? LOOK.blue : KID.ink)}>{label}</span>
      </button>
    );
  }

  return (
    <div className="mx-auto flex w-full max-w-[640px] flex-1 flex-col justify-center px-2 pb-2">
      <p className="text-center" style={kidHeading(18)}>
        {tr("Fill every row, column and box")}
      </p>
      <div className="mt-2 w-full overflow-x-auto" ref={stage}>
        <div
          className="flex"
          style={{ justifyContent: side > stageWidth ? "flex-start" : "center" }}
        >
          <div
            className="grid shrink-0"
            style={{
              gridTemplateColumns: `repeat(${size}, ${cell}px)`,
              gridAutoRows: `${cell}px`,
              width: side + 4,
              height: side + 4,
              boxSizing: "border-box",
              background: LOOK.card,
              border: `2px solid ${KID.ink}`,
            }}
          >
            {Array.from({ length: size * size }, (_, at) => cellAt(at))}
          </div>
        </div>
      </div>
      <div className="mt-2.5 flex flex-wrap justify-center gap-1.5">
        {Array.from({ length: size }, (_, index) => digitKey(index + 1))}
      </div>
      <div className="mt-2.5 flex justify-center gap-2.5">
        {actionKey("sudoku-notes", Pencil, "Notes", noteMode, () =>
          setNoteMode((on) => !on),
        )}
        {actionKey("sudoku-erase", Delete, "Erase", false, () => place(0))}
      </div>
    </div>
  );
}
