import { arabic, bengali, hinglish, hindi } from "./strings";

export type LiveLanguage = "en" | "hinglish" | "hi" | "bn" | "ar";

let current: LiveLanguage = "en";

export function setLiveLanguage(next: LiveLanguage) {
  current = next;
}

export function tr(key: string): string {
  if (current === "hinglish") return hinglish[key] ?? key;
  if (current === "hi") return hindi[key] ?? key;
  if (current === "bn") return bengali[key] ?? key;
  if (current === "ar") return arabic[key] ?? key;
  return key;
}