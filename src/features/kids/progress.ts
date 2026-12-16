import { useCallback, useEffect, useState } from "react";
import { KID_GAMES, KID_LAST_LEVEL, clampLevel, type KidGame } from "@/features/kids/tuning";

const KEY_PREFIX = "kids_progress_v1:";

type KidStars = Record<KidGame, number[]>;

function blank(): KidStars {
  const out = {} as KidStars;
  for (const game of KID_GAMES) out[game] = new Array<number>(KID_LAST_LEVEL).fill(0);
  return out;
}

let account = "";
let freePlay = false;
let stars: KidStars = blank();
const listeners = new Set<() => void>();

function tell() {
  for (const listener of listeners) listener();
}

function read(raw: string | null) {
  if (!raw) return;
  try {
    const decoded = JSON.parse(raw) as { free?: unknown; stars?: unknown } | null;
    if (!decoded || typeof decoded !== "object") return;
    if (typeof decoded.free === "boolean") freePlay = decoded.free;
    const held = decoded.stars;
    if (!held || typeof held !== "object") return;
    for (const game of KID_GAMES) {
      const digits = (held as Record<string, unknown>)[game];
      if (typeof digits !== "string") continue;
      const board = stars[game];
      const length = Math.min(digits.length, board.length);
      for (let at = 0; at < length; at += 1) {
        const value = digits.charCodeAt(at) - 0x30;
        if (value >= 0 && value <= 3) board[at] = value;
      }
    }
  } catch {
    stars = blank();
    freePlay = false;
  }
}

function write() {
  if (!account) return;
  try {
    const held: Record<string, string> = {};
    for (const game of KID_GAMES) held[game] = stars[game].join("");
    window.localStorage.setItem(
      `${KEY_PREFIX}${account}`,
      JSON.stringify({ free: freePlay, stars: held }),
    );
  } catch {
    return;
  }
}

export const kidProgress = {
  hold(name: string) {
    account = name;
    freePlay = false;
    stars = blank();
    if (name) {
      try {
        read(window.localStorage.getItem(`${KEY_PREFIX}${name}`));
      } catch {
        stars = blank();
      }
    }
    tell();
  },

  forget() {
    account = "";
    freePlay = false;
    stars = blank();
    tell();
  },

  get freePlay() {
    return freePlay;
  },

  setFreePlay(open: boolean) {
    if (freePlay === open) return;
    freePlay = open;
    tell();
    write();
  },

  continueLevel(game: KidGame) {
    return kidProgress.unlocked(game);
  },

  unlocked(game: KidGame) {
    const board = stars[game];
    for (let at = 0; at < board.length; at += 1) {
      if (board[at] === 0) return at + 1;
    }
    return KID_LAST_LEVEL;
  },

  isOpen(game: KidGame, level: number) {
    if (freePlay) return true;
    const at = clampLevel(level) - 1;
    if (at === 0) return true;
    return stars[game][at - 1] > 0;
  },

  stars(game: KidGame, level: number) {
    return stars[game][clampLevel(level) - 1];
  },

  totalStars(game: KidGame) {
    let total = 0;
    for (const star of stars[game]) total += star;
    return total;
  },

  allStars() {
    let total = 0;
    for (const game of KID_GAMES) total += kidProgress.totalStars(game);
    return total;
  },

  record(game: KidGame, level: number, earned: number) {
    const at = clampLevel(level) - 1;
    const best = earned < 0 ? 0 : earned > 3 ? 3 : Math.trunc(earned);
    if (best <= stars[game][at]) return;
    stars[game][at] = best;
    tell();
    write();
  },

  subscribe(listener: () => void) {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },
};

export function useKidProgress(
  account: string,
): (game: KidGame, level: number, earned: number) => void {
  const [, bump] = useState(0);
  const [held, setHeld] = useState<string | null>(null);

  useEffect(() => {
    if (held === account) return;
    setHeld(account);
    kidProgress.hold(account);
  }, [account, held]);

  useEffect(() => kidProgress.subscribe(() => bump((at) => at + 1)), []);

  return useCallback((game: KidGame, level: number, earned: number) => {
    kidProgress.record(game, level, earned);
  }, []);
}
