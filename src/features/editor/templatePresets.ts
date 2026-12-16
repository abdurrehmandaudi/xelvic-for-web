import type { ColorAdjustments } from "./doc";
import type { Words } from "./doc";

/** A media-independent project style that can safely be reused across drafts. */
export interface SavedTemplate {
  id: string;
  name: string;
  look: string;
  background: string;
  word: Omit<Words, "id" | "start" | "end">;
  adjustments?: ColorAdjustments;
}

const STORAGE_PREFIX = "xelvic-studio-templates:";

function storageFor(storage?: Storage): Storage | null {
  if (storage) return storage;
  try { return typeof window === "undefined" ? null : window.localStorage; } catch { return null; }
}

function validTemplate(value: unknown): value is SavedTemplate {
  if (!value || typeof value !== "object") return false;
  const item = value as Partial<SavedTemplate>;
  const word = item.word as Partial<SavedTemplate["word"]> | undefined;
  return Boolean(
    typeof item.id === "string" && item.id.trim() &&
    typeof item.name === "string" && item.name.trim() &&
    typeof item.look === "string" && typeof item.background === "string" &&
    word && typeof word === "object" && typeof word.text === "string" && word.text.trim() &&
    typeof word.x === "number" && Number.isFinite(word.x) && typeof word.y === "number" && Number.isFinite(word.y) && typeof word.size === "number" && Number.isFinite(word.size) && word.size > 0,
  );
}

export function templateStorageKey(ownerId: string): string {
  return `${STORAGE_PREFIX}${ownerId || "local"}`;
}

export function loadSavedTemplates(ownerId: string, storage?: Storage): SavedTemplate[] {
  const target = storageFor(storage);
  if (!target) return [];
  try {
    const parsed: unknown = JSON.parse(target.getItem(templateStorageKey(ownerId)) ?? "[]");
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(validTemplate).slice(0, 40);
  } catch { return []; }
}

export function saveSavedTemplates(ownerId: string, templates: readonly SavedTemplate[], storage?: Storage): boolean {
  const target = storageFor(storage);
  if (!target) return false;
  try {
    target.setItem(templateStorageKey(ownerId), JSON.stringify(templates.slice(0, 40)));
    return true;
  } catch { return false; }
}

export function makeTemplateId(name: string): string {
  const slug = name.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 36) || "template";
  return `${slug}-${Date.now().toString(36)}`;
}

export function templateWordFrom(word: Words | undefined): SavedTemplate["word"] {
  const source: Words = word ?? { id: "template-word", text: "Your title", start: 0, end: 5, x: 0.5, y: 0.82, size: 52, color: "#FFFFFF", fontWeight: 700 as const };
  const { id: _id, start: _start, end: _end, ...style } = source;
  return style;
}
