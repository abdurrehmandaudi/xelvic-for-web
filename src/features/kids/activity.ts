import {
  type LucideIcon,
  Calculator,
  Focus,
  Grid3x3,
  Layers,
  LayoutGrid,
  Lightbulb,
  Paintbrush,
  Palette,
  Puzzle,
  Route,
  Shapes,
  SpellCheck,
} from "lucide-react";
import { LOOK } from "@/features/kids/style";
import type { KidGame } from "@/features/kids/tuning";
import {
  KID_DINO,
  KID_DOG,
  KID_DUCK,
  KID_GIRL,
  KID_GREY_CAT,
  KID_HEART,
  KID_PANDA,
  KID_POPCORN,
} from "@/features/kids/art";

export interface KidActivity {
  game: KidGame;
  label: string;
  wash: string;
  icon: LucideIcon;
  face?: string;
}

export const KID_ACTIVITIES: KidActivity[] = [
  { game: "coloring", label: "Coloring Pages", wash: LOOK.pinkWash, icon: Palette, face: KID_HEART },
  { game: "puzzle", label: "Puzzles", wash: LOOK.lilac, icon: Puzzle, face: KID_PANDA },
  { game: "quiz", label: "Quiz Time", wash: LOOK.lemon, icon: Lightbulb, face: KID_DOG },
  { game: "drawing", label: "Drawing Fun", wash: LOOK.mint, icon: Paintbrush, face: KID_GIRL },
  { game: "memory", label: "Memory Game", wash: LOOK.pinkWash, icon: Layers, face: KID_GREY_CAT },
  { game: "oddOne", label: "Odd One Out", wash: LOOK.lilac, icon: Focus, face: KID_DUCK },
  { game: "counting", label: "Counting", wash: LOOK.lemon, icon: SpellCheck, face: KID_POPCORN },
  { game: "pattern", label: "Copy the Pattern", wash: LOOK.peach, icon: Shapes, face: KID_DINO },
  { game: "sudoku", label: "Sudoku", wash: LOOK.mint, icon: Grid3x3 },
  { game: "slide", label: "Slide Puzzle", wash: LOOK.pinkWash, icon: LayoutGrid },
  { game: "maze", label: "Maze", wash: LOOK.lilac, icon: Route },
  { game: "mathSprint", label: "Math Sprint", wash: LOOK.lemon, icon: Calculator },
];

export function kidActivity(game: string | undefined): KidActivity | null {
  return KID_ACTIVITIES.find((one) => one.game === game) ?? null;
}

export function kidWorldName(world: number): string {
  return (
    [
      "Meadow",
      "Ocean",
      "Jungle",
      "Space",
      "Desert",
      "Candy",
      "Mountain",
      "Castle",
      "Neon",
      "Galaxy",
    ][Math.max(0, Math.min(9, world))] ?? "Meadow"
  );
}