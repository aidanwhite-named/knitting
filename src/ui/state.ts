import type { Pattern } from '../model/types';
import type { LineError } from '../text/parse';
import { History } from '../store/history';
import { savePattern } from '../store/storage';

export interface AppState {
  pattern: Pattern;
  partId: string;
  roundId: string | null;
  leftTab: 'click' | 'text';
  rightTab: '3d' | 'chart';
  /** Which half is shown on narrow (phone) screens. */
  mobilePane: 'edit' | 'preview';
  textErrors: LineError[];
}

export interface CommitOptions {
  /** Text edits keep the raw source; click edits drop it so the text view re-canonicalizes. */
  keepSource?: boolean;
}

export interface Store {
  get(): AppState;
  set(patch: Partial<AppState>): void;
  commit(p: Pattern, opts?: CommitOptions): void;
  /** Replace the whole pattern (open/new/import) and reset history. */
  load(p: Pattern): void;
  undo(): void;
  redo(): void;
  canUndo(): boolean;
  canRedo(): boolean;
  subscribe(fn: (s: AppState) => void): () => void;
}

function fixSelection(s: AppState): AppState {
  const part = s.pattern.parts.find((x) => x.id === s.partId) ?? s.pattern.parts[0];
  const roundId = s.roundId && part.rounds.some((r) => r.id === s.roundId) ? s.roundId : null;
  return { ...s, partId: part.id, roundId };
}

export function createStore(initial: Pattern, autosave = true): Store {
  let state: AppState = fixSelection({
    pattern: initial, partId: initial.parts[0].id, roundId: null,
    leftTab: 'click', rightTab: '3d', mobilePane: 'edit', textErrors: [],
  });
  let history = new History<Pattern>(initial);
  const subs = new Set<(s: AppState) => void>();
  const notify = () => subs.forEach((fn) => fn(state));
  const save = () => { if (autosave) savePattern(state.pattern); };

  return {
    get: () => state,
    set(patch) {
      state = fixSelection({ ...state, ...patch });
      notify();
    },
    commit(p, opts = {}) {
      const next: Pattern = { ...p, updatedAt: Date.now() };
      if (!opts.keepSource) {
        delete next.sourceText;
      }
      history.push(next);
      state = fixSelection({ ...state, pattern: next, textErrors: opts.keepSource ? state.textErrors : [] });
      save();
      notify();
    },
    load(p) {
      history = new History<Pattern>(p);
      state = fixSelection({ ...state, pattern: p, partId: p.parts[0].id, roundId: null, textErrors: [] });
      save();
      notify();
    },
    undo() {
      const p = history.undo();
      if (!p) return;
      state = fixSelection({ ...state, pattern: p, textErrors: [] });
      save();
      notify();
    },
    redo() {
      const p = history.redo();
      if (!p) return;
      state = fixSelection({ ...state, pattern: p, textErrors: [] });
      save();
      notify();
    },
    canUndo: () => history.canUndo,
    canRedo: () => history.canRedo,
    subscribe(fn) {
      subs.add(fn);
      return () => subs.delete(fn);
    },
  };
}

export function currentPart(s: AppState) {
  return s.pattern.parts.find((p) => p.id === s.partId) ?? s.pattern.parts[0];
}
