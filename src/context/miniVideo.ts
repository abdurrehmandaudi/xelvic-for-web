import { createContext } from "react";
import type { Drop } from "@/types/api";

export interface MiniVideoValue {
  drop: Drop | null;
  more: Drop[];
  playing: boolean;
  live: boolean;
  seq: number;
  start: (
    drop: Drop,
    options?: { more?: Drop[]; at?: number; playing?: boolean },
  ) => void;
  stop: () => void;
  take: () => { drop: Drop; more: Drop[]; at: number } | null;
  report: (state: { playing?: boolean; position?: number; live?: boolean }) => void;
  getPosition: () => number;
}

export const MiniVideoContext = createContext<MiniVideoValue | null>(null);