import type { Recipe } from "./doc";

function sameLut(left: Recipe["lut"], right: Recipe["lut"]): boolean {
  if (left === right) return true;
  if (!left || !right || left.size !== right.size || left.title !== right.title || left.values.length !== right.values.length) return false;
  return left.values.every((value, index) => value === right.values[index]);
}

/** Compare the current flat recipe records without serializing or reading media. */
export function sameRecipe(left: Recipe, right: Recipe): boolean {
  const sameRecord = (a: object, b: object) => {
    const leftEntries = Object.entries(a);
    const rightEntries = Object.entries(b);
    if (leftEntries.length !== rightEntries.length) return false;
    const values = new Map(rightEntries);
    return leftEntries.every(([key, value]) => values.has(key) && values.get(key) === value);
  };
  const sameArray = (a: readonly object[], b: readonly object[]) =>
    a.length === b.length && a.every((item, index) => sameRecord(item, b[index]));
  const leftVoice = left.voice ?? null;
  const rightVoice = right.voice ?? null;
  return left.look === right.look && (left.background ?? "#000000") === (right.background ?? "#000000") && sameArray(left.pieces, right.pieces) &&
    sameArray(left.overlays ?? [], right.overlays ?? []) && sameArray(left.words, right.words) && sameArray(left.music, right.music) &&
    (leftVoice === null ? rightVoice === null : rightVoice !== null && sameRecord(leftVoice, rightVoice)) && sameLut(left.lut, right.lut);
}

/**
 * Bounded history for immutable editor snapshots. `current` arguments must be
 * the latest committed React state, including edits whose debounce has not yet
 * fired. File/Blob references may be shared: this class never copies media.
 */
export class EditorHistory<T> {
  private past: T[] = [];
  private future: T[] = [];

  constructor(private readonly equal: (left: T, right: T) => boolean, private readonly limit = 30) {
    if (!Number.isInteger(limit) || limit < 2) throw new RangeError("History limit must be at least two.");
  }

  /** Start a new project or recovered draft without leaking its predecessor. */
  reset(initial?: T): void {
    this.past = initial === undefined ? [] : [initial];
    this.future = [];
  }

  /** Commit once after a continuous gesture or debounce; no-op for equal state. */
  commit(current: T): boolean {
    const last = this.past.at(-1);
    if (last !== undefined && this.equal(last, current)) return false;
    this.past.push(current);
    if (this.past.length > this.limit) this.past.shift();
    this.future = [];
    return true;
  }

  /**
   * Observe an edit as soon as the UI state changes, before its delayed commit.
   * This is necessary even if the edit is later reversed before the debounce:
   * branching once invalidates the old redo chain permanently.
   * Do not call for a snapshot just applied by undo, redo, or reset.
   */
  observe(current: T): void {
    const last = this.past.at(-1);
    if (last !== undefined && !this.equal(last, current)) this.future = [];
  }

  /** A state not yet debounced still represents an undoable change. */
  canUndo(current: T): boolean {
    const last = this.past.at(-1);
    return last !== undefined && (!this.equal(last, current) || this.past.length > 1);
  }

  /** A new edit invalidates the redo branch immediately, before debounce. */
  canRedo(current: T): boolean {
    const last = this.past.at(-1);
    return last !== undefined && this.equal(last, current) && this.future.length > 0;
  }

  undo(current: T): T | undefined {
    const last = this.past.at(-1);
    if (last === undefined) return undefined;
    if (!this.equal(last, current)) {
      // Do not commit pending state first: at the history limit doing so would
      // discard the state we need to restore. It is already the next redo.
      this.future = [current];
      return last;
    }
    if (this.past.length < 2) return undefined;
    this.future.push(this.past.pop()!);
    return this.past.at(-1);
  }

  redo(current: T): T | undefined {
    const last = this.past.at(-1);
    if (last === undefined || !this.equal(last, current)) {
      // An uncommitted new edit branches the project; the old redo is stale.
      this.future = [];
      return undefined;
    }
    const next = this.future.pop();
    if (next === undefined) return undefined;
    this.past.push(next);
    if (this.past.length > this.limit) this.past.shift();
    return next;
  }
}
