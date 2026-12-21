import { describe, expect, it } from "vitest";
import { loadSavedTemplates, makeTemplateId, saveSavedTemplates, templateStorageKey, templateWordFrom, wordAtTime, type SavedTemplate } from "./templatePresets";

function storage() {
  const values = new Map<string, string>();
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => { values.set(key, value); },
    removeItem: (key: string) => { values.delete(key); },
    clear: () => values.clear(),
    key: (_index: number) => null,
    get length() { return values.size; },
  } as unknown as Storage;
}

const template: SavedTemplate = {
  id: "clean-title-1", name: "Clean title", look: "clear", background: "#111827",
  word: { text: "Your title", x: 0.5, y: 0.82, size: 52, color: "#fff", fontWeight: 700 },
};

describe("template presets", () => {
  it("round-trips only valid saved templates per owner", () => {
    const target = storage();
    expect(saveSavedTemplates("owner-a", [template], target)).toBe(true);
    expect(loadSavedTemplates("owner-a", target)).toEqual([template]);
    expect(loadSavedTemplates("owner-b", target)).toEqual([]);
    target.setItem(templateStorageKey("owner-a"), JSON.stringify([template, { nope: true }]));
    expect(loadSavedTemplates("owner-a", target)).toEqual([template]);
  });
  it("filters malformed persisted word geometry instead of exposing it to the editor", () => {
    const target = storage();
    target.setItem(templateStorageKey("owner-a"), JSON.stringify([
      template,
      { ...template, id: "bad-size", word: { ...template.word, size: 0 } },
      { ...template, id: "bad-x", word: { ...template.word, x: "NaN" } },
      { ...template, id: "off-canvas", word: { ...template.word, x: 1.1 } },
      { ...template, id: "huge-text", word: { ...template.word, size: 4096 } },
      { ...template, id: "blank", word: { ...template.word, text: "   " } },
    ]));
    expect(loadSavedTemplates("owner-a", target)).toEqual([template]);
  });

  it("filters malformed templates before writing the owner library", () => {
    const target = storage();
    expect(saveSavedTemplates("owner-a", [template, { ...template, id: "bad", word: { ...template.word, y: -0.2 } }], target)).toBe(true);
    expect(loadSavedTemplates("owner-a", target)).toEqual([template]);
  });

  it("normalizes template ids and strips timeline identity from a word", () => {
    expect(makeTemplateId("  Neon / Title! ")).toMatch(/^neon-title-/);
    expect(templateWordFrom({ id: "w", text: "Hi", x: 0.2, y: 0.3, size: 40, color: "#fff", start: 2, end: 4 })).toEqual({ text: "Hi", x: 0.2, y: 0.3, size: 40, color: "#fff" });
  });

  it("chooses the top-most word visible at the playhead instead of the clip index", () => {
    const first = { id: "first", text: "First", x: 0.2, y: 0.3, size: 40, color: "#fff", start: 0, end: 2 } as const;
    const second = { id: "second", text: "Second", x: 0.4, y: 0.5, size: 44, color: "#0ff", start: 1, end: 3 } as const;
    expect(wordAtTime([first, second], 1.5)?.id).toBe("second");
    expect(wordAtTime([first, second], 8)?.id).toBe("first");
  });

  it("fails safely when browser storage refuses a quota write", () => {
    const target = storage();
    target.setItem = () => { throw new DOMException("quota", "QuotaExceededError"); };
    expect(saveSavedTemplates("owner-a", [template], target)).toBe(false);
    expect(loadSavedTemplates("owner-a", target)).toEqual([]);
  });
});
