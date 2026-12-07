import { History } from '../../src/store/history';

test('historyUndoRedo', () => {
  const h = new History('a');
  h.push('b'); h.push('c');
  expect(h.undo()).toBe('b');
  expect(h.undo()).toBe('a');
  expect(h.undo()).toBeNull();
  expect(h.redo()).toBe('b');
  h.push('d');
  expect(h.canRedo).toBe(false);
  expect(h.current).toBe('d');
  expect(h.canUndo).toBe(true);
});

test('historyLimit', () => {
  const h = new History(0, 3);
  for (let i = 1; i <= 10; i++) h.push(i);
  expect(h.undo()).toBe(9);
  expect(h.undo()).toBe(8);
  expect(h.undo()).toBe(7);
  expect(h.undo()).toBeNull();
});

test('snapshots are isolated from later mutation', () => {
  const o = { n: 1 };
  const h = new History(o);
  o.n = 2;
  h.push({ n: 3 });
  expect(h.undo()).toEqual({ n: 1 });
});
