import { buildLayout } from '../../src/ui/layout';
import { mountTopBar } from '../../src/ui/topBar';
import { createStore } from '../../src/ui/state';
import { newPattern } from '../../src/model/types';
import { addRound } from '../../src/model/edit';

function setup() {
  localStorage.clear();
  const store = createStore(newPattern('crochet'), false);
  const app = document.createElement('div');
  document.body.replaceChildren(app);
  const L = buildLayout(app, store);
  mountTopBar(L.top, store, { print: () => {} });
  const btn = (a: string) => L.top.querySelector<HTMLButtonElement>(`[data-action="${a}"]`)!;
  return { store, L, btn };
}

test('undo/redo buttons sit outside the ⋯ menu and follow history', () => {
  const { store, btn } = setup();
  expect(btn('undo')).not.toBeNull();
  expect(btn('redo')).not.toBeNull();
  expect(btn('undo').closest('details')).toBeNull();
  expect(btn('undo').disabled).toBe(true);
  expect(btn('redo').disabled).toBe(true);
  expect(store.canUndo()).toBe(false);

  const part = store.get().pattern.parts[0];
  store.commit(addRound(store.get().pattern, part.id));
  expect(store.get().pattern.parts[0].rounds).toHaveLength(1);
  expect(btn('undo').disabled).toBe(false);

  btn('undo').click();
  expect(store.get().pattern.parts[0].rounds).toHaveLength(0);
  expect(btn('undo').disabled).toBe(true);
  expect(btn('redo').disabled).toBe(false);

  btn('redo').click();
  expect(store.get().pattern.parts[0].rounds).toHaveLength(1);
  expect(btn('redo').disabled).toBe(true);
});
