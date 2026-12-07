/** Snapshot undo/redo. `limit` caps how many past states are kept. */
export class History<T> {
  private past: T[] = [];
  private future: T[] = [];
  private now: T;

  constructor(initial: T, private readonly limit = 200) {
    this.now = structuredClone(initial);
  }

  get current(): T {
    return this.now;
  }

  get canUndo(): boolean {
    return this.past.length > 0;
  }

  get canRedo(): boolean {
    return this.future.length > 0;
  }

  push(s: T): void {
    this.past.push(this.now);
    if (this.past.length > this.limit) this.past.shift();
    this.now = structuredClone(s);
    this.future = [];
  }

  undo(): T | null {
    const prev = this.past.pop();
    if (prev === undefined) return null;
    this.future.push(this.now);
    this.now = prev;
    return structuredClone(prev);
  }

  redo(): T | null {
    const next = this.future.pop();
    if (next === undefined) return null;
    this.past.push(this.now);
    this.now = next;
    return structuredClone(next);
  }
}
