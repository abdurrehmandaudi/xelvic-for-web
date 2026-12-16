export const KID_FIRST_LEVEL = 1;
export const KID_LAST_LEVEL = 100;
export const KID_WORLDS = 10;
export const KID_LEVELS_PER_WORLD = 10;

export const KID_GAMES = [
  "coloring",
  "puzzle",
  "memory",
  "oddOne",
  "quiz",
  "counting",
  "pattern",
  "drawing",
  "sudoku",
  "slide",
  "maze",
  "mathSprint",
] as const;

export type KidGame = (typeof KID_GAMES)[number];

export function clampLevel(level: number): number {
  return Math.max(KID_FIRST_LEVEL, Math.min(KID_LAST_LEVEL, Math.trunc(level)));
}

export function worldOf(level: number): number {
  return Math.trunc((clampLevel(level) - 1) / KID_LEVELS_PER_WORLD);
}

export function stepOf(level: number): number {
  return (clampLevel(level) - 1) % KID_LEVELS_PER_WORLD;
}

export function firstLevelOfWorld(world: number): number {
  return Math.max(0, Math.min(KID_WORLDS - 1, world)) * KID_LEVELS_PER_WORLD + 1;
}

function atLeast(total: number, share: number): number {
  return Math.ceil((total * share) / 100);
}

function climb(at: number, from: number, to: number): number {
  return from + Math.trunc(((at - 1) * (to - from)) / (KID_LAST_LEVEL - 1));
}

export interface MemoryPlan {
  pairs: number;
  columns: number;
  missMs: number;
  twins: boolean;
  lookalikes: boolean;
  cards: number;
  rows: number;
}

export function memoryPlan(level: number): MemoryPlan {
  const at = clampLevel(level);
  const world = worldOf(level);
  const pairs = climb(at, 4, 15);
  const columns = pairs <= 6 ? 3 : pairs <= 10 ? 4 : 5;
  return {
    pairs,
    columns,
    missMs: climb(at, 750, 400),
    twins: world >= 6,
    lookalikes: world >= 8,
    cards: pairs * 2,
    rows: Math.ceil((pairs * 2) / columns),
  };
}

export function memoryStars(plan: MemoryPlan, misses: number): number {
  if (misses <= Math.trunc(plan.pairs / 3)) return 3;
  if (misses <= plan.pairs) return 2;
  return 1;
}

export interface OddPlan {
  columns: number;
  rows: number;
  rounds: number;
  similar: boolean;
  mirror: boolean;
  rotate: boolean;
  seconds: number | null;
  cells: number;
}

export function oddPlan(level: number): OddPlan {
  const at = clampLevel(level);
  const world = worldOf(level);
  const columns = world === 0 ? 3 : world <= 2 ? 4 : world <= 5 ? 5 : world <= 7 ? 6 : 7;
  return {
    columns,
    rows: columns,
    rounds: climb(at, 8, 15),
    similar: world >= 2,
    mirror: world >= 4,
    rotate: world >= 6,
    seconds: world < 3 ? null : Math.max(10, 24 - Math.trunc(at / 5)),
    cells: columns * columns,
  };
}

export function oddStars(plan: OddPlan, correct: number): number {
  if (correct >= plan.rounds - 1) return 3;
  if (correct >= Math.trunc((plan.rounds * 3) / 4)) return 2;
  return 1;
}

export interface QuizPlan {
  rounds: number;
  options: number;
  columns: number;
  similar: boolean;
  targetMs: number | null;
  transform: boolean;
  seconds: number | null;
}

export function quizPlan(level: number): QuizPlan {
  const at = clampLevel(level);
  const world = worldOf(level);
  const options = world < 3 ? 4 : world < 6 ? 6 : 8;
  return {
    rounds: climb(at, 10, 20),
    options,
    columns: Math.trunc(options / 2),
    similar: world >= 2,
    targetMs: world < 4 ? null : Math.max(1200, 3000 - (at - 41) * 25),
    transform: world >= 6,
    seconds: world < 3 ? null : Math.max(6, 22 - Math.trunc(at / 5)),
  };
}

export function quizStars(plan: QuizPlan, correct: number): number {
  if (correct === plan.rounds) return 3;
  if (correct >= atLeast(plan.rounds, 85)) return 2;
  if (correct >= atLeast(plan.rounds, 60)) return 1;
  return 0;
}

export interface CountingPlan {
  rounds: number;
  least: number;
  most: number;
  options: number;
  columns: number;
  faceColumns: number;
  scattered: boolean;
  mixed: boolean;
  showMs: number | null;
  seconds: number | null;
}

export function countingPlan(level: number): CountingPlan {
  const at = clampLevel(level);
  const world = worldOf(level);
  const most = climb(at, 6, 42);
  const options = world < 3 ? 4 : world < 7 ? 6 : 8;
  return {
    rounds: climb(at, 8, 20),
    least: climb(at, 2, 18),
    most,
    options,
    columns: Math.trunc(options / 2),
    faceColumns: world < 2 ? 4 : world < 4 ? 5 : 6,
    scattered: world >= 2,
    mixed: world >= 6,
    showMs: world < 8 ? null : 1000 + most * 120,
    seconds: world < 3 ? null : Math.max(10, 26 - Math.trunc(at / 4)),
  };
}

export function countingStars(plan: CountingPlan, correct: number): number {
  if (correct === plan.rounds) return 3;
  if (correct >= atLeast(plan.rounds, 85)) return 2;
  return 1;
}

export interface PatternPlan {
  rounds: number;
  length: number;
  decoys: number;
  runs: boolean;
  targetMs: number | null;
  seconds: number | null;
  pool: number;
}

export function patternPlan(level: number): PatternPlan {
  const at = clampLevel(level);
  const world = worldOf(level);
  const length = climb(at, 3, 7);
  const decoys = climb(at, 1, 3);
  return {
    rounds: climb(at, 6, 12),
    length,
    decoys,
    runs: world >= 6,
    targetMs: world < 4 ? null : Math.max(1500, 4000 - (at - 41) * 30),
    seconds: world < 6 ? null : Math.max(8, 24 - Math.trunc(at / 5)),
    pool: length + decoys,
  };
}

export function patternStars(plan: PatternPlan, wrongs: number): number {
  if (wrongs === 0) return 3;
  if (wrongs <= plan.rounds) return 2;
  return 1;
}

export interface PuzzlePlan {
  side: number;
  scramble: number;
  par: number;
  parSeconds: number | null;
  artIndex: number;
  rotate: boolean;
  preview: boolean;
  tiles: number;
}

export function puzzlePlan(level: number): PuzzlePlan {
  const world = worldOf(level);
  const side = world < 2 ? 3 : world < 5 ? 4 : world < 8 ? 5 : 6;
  const scramble = Math.min(90, side * side * 2 + clampLevel(level));
  return {
    side,
    scramble,
    par: side * side + Math.trunc(scramble / 2),
    parSeconds: world < 8 ? null : Math.max(60, 220 - clampLevel(level)),
    artIndex: stepOf(level),
    rotate: world >= 6,
    preview: world < 8,
    tiles: side * side,
  };
}

export function puzzleStars(plan: PuzzlePlan, moves: number, seconds: number): number {
  if (plan.parSeconds !== null && seconds > plan.parSeconds) return 2;
  if (moves <= plan.par) return 3;
  if (moves <= Math.ceil(plan.par * 1.6)) return 2;
  return 1;
}

export const COLOR_TOOLS = ["bucket", "brush", "spray", "pen", "kit"] as const;

export type ColorTool = (typeof COLOR_TOOLS)[number];

export function colorToolFor(level: number): ColorTool {
  const at = clampLevel(level);
  if (at <= 25) return "bucket";
  if (at <= 50) return "brush";
  if (at <= 70) return "spray";
  if (at <= 90) return "pen";
  return "kit";
}

export function colorPassesFor(level: number, tool: ColorTool): number {
  const at = clampLevel(level);
  if (tool === "spray") return 2 + Math.trunc((at - 51) / 10);
  if (tool === "pen") return 3 + Math.trunc((at - 71) / 10);
  return 1;
}

export interface ColoringPlan {
  pages: number;
  regions: number;
  target: boolean;
  referenceOnly: boolean;
  showMs: number | null;
  tool: ColorTool;
  passes: number;
}

export function coloringPlan(level: number): ColoringPlan {
  const at = clampLevel(level);
  const world = worldOf(level);
  const tool = colorToolFor(at);
  return {
    pages: world < 4 ? 1 : world < 7 ? 2 : 3,
    regions: climb(at, 6, 36),
    target: world >= 6,
    referenceOnly: world >= 8,
    showMs: world < 8 ? null : Math.max(3000, 8000 - (at - 81) * 300),
    tool,
    passes: colorPassesFor(at, tool),
  };
}

export function coloringStars(plan: ColoringPlan, matched: number): number {
  if (matched >= plan.regions) return 3;
  if (matched >= atLeast(plan.regions, 90)) return 2;
  if (matched >= atLeast(plan.regions, 70)) return 1;
  return 0;
}

export interface DrawingPlan {
  segments: number;
  corridor: number;
  guideMs: number | null;
  parSeconds: number | null;
  traceIndex: number;
}

export function drawingPlan(level: number): DrawingPlan {
  const at = clampLevel(level);
  const world = worldOf(level);
  return {
    segments: climb(at, 2, 18),
    corridor: 64 - (46 * (at - 1)) / (KID_LAST_LEVEL - 1),
    guideMs: world < 4 ? null : Math.max(1200, 6000 - (at - 41) * 120),
    parSeconds: world < 8 ? null : Math.max(45, 150 - Math.trunc(at / 2)),
    traceIndex: stepOf(level),
  };
}

export function drawingStars(
  plan: DrawingPlan,
  coverage: number,
  off: number,
  seconds: number,
): number {
  if (plan.parSeconds !== null && seconds > plan.parSeconds) {
    if (coverage >= 0.75) return 2;
    return coverage >= 0.6 ? 1 : 0;
  }
  if (coverage >= 0.9 && off <= 0.1) return 3;
  if (coverage >= 0.75) return 2;
  if (coverage >= 0.6) return 1;
  return 0;
}

export interface SudokuPlan {
  size: number;
  boxRows: number;
  boxCols: number;
  givens: number;
  tier: number;
}

export function sudokuPlan(level: number): SudokuPlan {
  const world = worldOf(level);
  const at = clampLevel(level);
  const size = world <= 1 ? 4 : world <= 3 ? 6 : 9;
  const givens =
    size === 4
      ? 8 - Math.trunc(((at - 1) * 3) / 19)
      : size === 6
        ? 20 - Math.trunc(((at - 21) * 5) / 9)
        : 42 - Math.trunc(((at - 31) * 16) / 69);
  return {
    size,
    boxRows: size === 9 ? 3 : 2,
    boxCols: size === 4 ? 2 : 3,
    givens,
    tier: world < 3 ? 0 : world < 6 ? 1 : world < 9 ? 2 : 3,
  };
}

export function sudokuStars(_plan: SudokuPlan, mistakes: number): number {
  if (mistakes === 0) return 3;
  if (mistakes <= 2) return 2;
  return 1;
}

export interface SlidePlan {
  side: number;
  scramble: number;
  par: number;
  parSeconds: number | null;
  numbered: boolean;
  artIndex: number;
  tiles: number;
}

export function slidePlan(level: number): SlidePlan {
  const world = worldOf(level);
  const side = world < 3 ? 3 : world < 7 ? 4 : 5;
  const scramble = 6 + Math.trunc(((clampLevel(level) - 1) * 7) / 10);
  return {
    side,
    scramble,
    par: Math.max(20, Math.trunc(scramble / 2) + side * side * 2),
    parSeconds: world < 8 ? null : Math.max(90, 260 - clampLevel(level)),
    numbered: world >= 4,
    artIndex: stepOf(level),
    tiles: side * side,
  };
}

export function slideStars(plan: SlidePlan, moves: number, seconds: number): number {
  if (plan.parSeconds !== null && seconds > plan.parSeconds) return 2;
  if (moves <= plan.par) return 3;
  if (moves <= Math.ceil(plan.par * 1.5)) return 2;
  return 1;
}

export interface MazePlan {
  size: number;
  braidPercent: number;
  keys: number;
  timed: boolean;
  pace: number;
}

export function mazePlan(level: number): MazePlan {
  const at = clampLevel(level);
  const world = worldOf(level);
  const size = [5, 7, 9, 11, 13, 15, 17, 19, 21, 25];
  const braid = [0, 0, 0, 0, 0, 0, 0, 10, 20, 30];
  const keys = [0, 0, 0, 0, 0, 0, 1, 2, 2, 3];
  return {
    size: size[world],
    braidPercent: braid[world],
    keys: keys[world],
    timed: world >= 3,
    pace: 0.8 - (0.32 * (at - 1)) / (KID_LAST_LEVEL - 1),
  };
}

export function mazeSeconds(plan: MazePlan, pathLen: number): number {
  if (!plan.timed) return 0;
  return Math.ceil(pathLen * plan.pace) + 8;
}

export function mazeStars(
  plan: MazePlan,
  secondsTaken: number,
  par: number,
  allKeys: boolean,
): number {
  if (!allKeys) return 1;
  if (!plan.timed || secondsTaken <= par) return 3;
  if (secondsTaken <= Math.ceil(par * 1.6)) return 2;
  return 1;
}

export const MATH_OPS = [
  "add",
  "sub",
  "times",
  "divide",
  "parens",
  "negative",
  "threeTerm",
  "percent",
  "fraction",
  "equation",
  "square",
] as const;

export type MathOp = (typeof MATH_OPS)[number];

export interface MathPlan {
  rounds: number;
  options: number;
  seconds: number | null;
  maxValue: number;
  typed: boolean;
  ops: MathOp[];
}

export function mathPlan(level: number): MathPlan {
  const at = clampLevel(level);
  const world = worldOf(level);
  const seconds = [60, 60, 60, 90, 95, 100, 105, 110, 115, 120];
  const options = world < 3 ? 4 : world < 7 ? 6 : world < 9 ? 8 : 0;
  const ops: MathOp[] = ["add", "sub"];
  if (world >= 1) ops.push("times");
  if (world >= 2) ops.push("divide");
  if (world >= 3) ops.push("parens");
  if (world >= 4) ops.push("negative");
  if (world >= 5) ops.push("threeTerm");
  if (world >= 6) ops.push("percent");
  if (world >= 7) ops.push("fraction");
  if (world >= 8) ops.push("equation");
  if (world >= 9) ops.push("square");
  return {
    rounds: climb(at, 10, 24),
    options,
    seconds: world < 3 ? null : seconds[world],
    maxValue: climb(at, 20, 300),
    typed: options === 0,
    ops,
  };
}

export function mathStars(plan: MathPlan, correct: number): number {
  if (correct >= atLeast(plan.rounds, 90)) return 3;
  if (correct >= atLeast(plan.rounds, 75)) return 2;
  if (correct >= atLeast(plan.rounds, 50)) return 1;
  return 0;
}
