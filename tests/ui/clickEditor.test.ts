import { mountClickEditor } from '../../src/ui/clickEditor';
import { createStore } from '../../src/ui/state';
import { JOINED_NOTE } from '../../src/model/stitches';
import { newPattern } from '../../src/model/types';

function setup() {
  localStorage.clear();
  const store = createStore(newPattern('crochet'));
  const el = document.createElement('div');
  document.body.replaceChildren(el);
  mountClickEditor(el, store);
  return { store, el };
}
const click = (el: Element | null) => (el as HTMLElement).click();

test('palette clicks build a round with a live count', () => {
  const { el, store } = setup();
  click(el.querySelector('[data-action="add-round"]'));
  expect(store.get().roundId).toBe(store.get().pattern.parts[0].rounds[0].id);
  for (let i = 0; i < 6; i++) click(el.querySelector('button[data-stitch="sc"]'));
  const row = el.querySelector('.round-row')!;
  expect(row.textContent).toContain('1단');
  expect(row.textContent).toContain('X 6');
  expect(row.textContent).toContain('[6]');
});

test('warning shows on a short round', () => {
  const { el } = setup();
  click(el.querySelector('[data-action="add-round"]'));
  for (let i = 0; i < 6; i++) click(el.querySelector('button[data-stitch="sc"]'));
  click(el.querySelector('[data-action="add-round"]'));
  click(el.querySelector('button[data-stitch="sc"]'));
  const rows = el.querySelectorAll('.round-row');
  expect(rows[1].querySelector('.warn')?.getAttribute('title')).toBe('이전 단 6코 중 1코만 사용했어요');
});

test('start menu shows oval start as disabled, coming later', () => {
  const { el } = setup();
  const opts = [...el.querySelectorAll('select[name="start"] option')] as HTMLOptionElement[];
  const oval = opts.find((o) => o.textContent!.includes('다음 버전에서 지원 예정'));
  expect(oval?.disabled).toBe(true);
  expect(oval?.textContent).toBe('타원 시작(사슬 기초코) — 다음 버전에서 지원 예정');
  expect(opts.map((o) => o.textContent)).toContain('원형코');
});

test('joinedNoteToggles', () => {
  const { el } = setup();
  expect(el.textContent).not.toContain(JOINED_NOTE);
  const joined = el.querySelector('input[name="join"][value="joined"]') as HTMLInputElement;
  joined.checked = true;
  joined.dispatchEvent(new Event('change', { bubbles: true }));
  expect(el.textContent).toContain(JOINED_NOTE);
  const spiral = el.querySelector('input[name="join"][value="spiral"]') as HTMLInputElement;
  spiral.checked = true;
  spiral.dispatchEvent(new Event('change', { bubbles: true }));
  expect(el.textContent).not.toContain(JOINED_NOTE);
});

test('undo restores previous pattern and autosaves', () => {
  const { el, store } = setup();
  click(el.querySelector('[data-action="add-round"]'));
  click(el.querySelector('button[data-stitch="sc"]'));
  store.undo();
  expect(store.get().pattern.parts[0].rounds[0].ops).toEqual([]);
  store.redo();
  expect(store.get().pattern.parts[0].rounds[0].ops).toHaveLength(1);
  expect(localStorage.getItem(`knit-editor:pattern:${store.get().pattern.id}`)).toContain('"sc"');
});
