import { describe, expect, it } from "vitest";
import { EditorHistory, sameRecipe } from "./history";
import type { Recipe } from "./doc";

const setup = (limit = 30) => {
  const history = new EditorHistory<number>((a, b) => a === b, limit);
  history.reset(0);
  return history;
};

describe("editor history", () => {
  it("undoes an uncommitted edit and redoes it without losing the latest value", () => {
    const history = setup();
    expect(history.canUndo(1)).toBe(true);
    expect(history.undo(1)).toBe(0);
    expect(history.canRedo(0)).toBe(true);
    expect(history.redo(0)).toBe(1);
  });

  it("undoes committed snapshots in order and redoes them in reverse", () => {
    const history = setup();
    history.commit(1);
    history.commit(2);
    expect(history.undo(2)).toBe(1);
    expect(history.undo(1)).toBe(0);
    expect(history.redo(0)).toBe(1);
    expect(history.redo(1)).toBe(2);
  });

  it("discards an older redo branch when a new pending edit is undone", () => {
    const history = setup();
    history.commit(1);
    history.commit(2);
    expect(history.undo(2)).toBe(1);
    expect(history.canRedo(3)).toBe(false);
    expect(history.undo(3)).toBe(1);
    expect(history.redo(1)).toBe(3);
    expect(history.redo(3)).toBeUndefined();
  });

  it("permanently invalidates redo when a new edit is observed then reverted before debounce", () => {
    const history = setup();
    history.commit(1);
    history.commit(2);
    expect(history.undo(2)).toBe(1);
    history.observe(3);
    history.observe(1);
    expect(history.canRedo(1)).toBe(false);
    expect(history.redo(1)).toBeUndefined();
  });

  it("bounds retained committed states but keeps the pending undo target", () => {
    const history = setup(2);
    history.commit(1);
    history.commit(2);
    expect(history.undo(3)).toBe(2);
    expect(history.undo(2)).toBe(1);
    expect(history.undo(1)).toBeUndefined();
    expect(history.redo(1)).toBe(2);
    expect(history.redo(2)).toBe(3);
  });

  it("treats identical state as no-op and clears all history on reset", () => {
    const history = setup();
    expect(history.commit(0)).toBe(false);
    history.commit(1);
    history.undo(1);
    history.reset(7);
    expect(history.canUndo(7)).toBe(false);
    expect(history.canRedo(7)).toBe(false);
    expect(history.undo(7)).toBeUndefined();
  });

  it("uses the caller's identity-aware comparator for media snapshots", () => {
    const first = { file: new File(["a"], "a.mp4") };
    const second = { file: new File(["b"], "b.mp4") };
    const history = new EditorHistory<typeof first>((a, b) => a.file === b.file);
    history.reset(first);
    expect(history.undo(second)).toBe(first);
    expect(history.redo(first)).toBe(second);
  });
});

it("compares recipe fields and actual file identity without serializing media", () => {
  const file = new File(["a"], "clip.mp4");
  const recipe: Recipe = { pieces: [{ id: "a", file, url: "blob:a", span: 2, start: 0, end: 2, speed: 1, muted: false, width: 10, height: 10 }], words: [], look: "original", music: [], voice: null };
  const copy: Recipe = { ...recipe, pieces: [{ ...recipe.pieces[0] }] };
  expect(sameRecipe(recipe, copy)).toBe(true);
  expect(sameRecipe(recipe, { ...copy, pieces: [{ ...copy.pieces[0], file: new File(["b"], "clip.mp4") }] })).toBe(false);
  expect(sameRecipe(recipe, { ...copy, pieces: [{ ...copy.pieces[0], end: 1 }] })).toBe(false);
});

it("treats legacy missing voice fields like the current null representation", () => {
  const file = new File(["a"], "clip.mp4");
  const current: Recipe = { pieces: [{ id: "a", file, url: "blob:a", span: 2, start: 0, end: 2, speed: 1, muted: false, width: 10, height: 10 }], words: [], look: "original", music: [], voice: null };
  const legacy = { ...current, voice: undefined } as unknown as Recipe;
  expect(sameRecipe(current, legacy)).toBe(true);
});

it("includes persisted LUT changes in recipe history equality", () => {
  const file = new File(["a"], "clip.mp4");
  const base: Recipe = { pieces: [{ id: "a", file, url: "blob:a", span: 2, start: 0, end: 2, speed: 1, muted: false, width: 10, height: 10 }], words: [], look: "original", music: [], voice: null };
  const lut = { size: 2, values: Array.from({ length: 24 }, (_, index) => index / 24) };
  expect(sameRecipe({ ...base, lut }, { ...base, lut: { ...lut, values: [...lut.values] } })).toBe(true);
  expect(sameRecipe({ ...base, lut }, { ...base, lut: { ...lut, values: lut.values.map((value, index) => index === 5 ? value + 0.01 : value) } })).toBe(false);
  expect(sameRecipe(base, { ...base, lut })).toBe(false);
});
