import { applyText, textFor } from '../../src/ui/textSync';
import { addRound, appendStitch } from '../../src/model/edit';
import { newPattern } from '../../src/model/types';
import { createStore } from '../../src/ui/state';
import { mountTextEditor } from '../../src/ui/textEditor';
import { CANONICAL } from '../helpers';

test('validTextReplacesParts', () => {
  const p = newPattern('crochet');
  p.yarns.push({ id: 'yb', label: 'B', name: '', colorHex: '#fff' });
  const { pattern, errors } = applyText(p, CANONICAL);
  expect(errors).toEqual([]);
  expect(pattern.parts[0].name).toBe('머리');
  expect(pattern.parts[0].rounds).toHaveLength(9);
  expect(pattern.sourceText).toBe(CANONICAL);
});

test('keeps part and round ids by position so selection survives typing', () => {
  const p = newPattern('crochet');
  const first = applyText(p, '1단: X 6\n2단: V 6').pattern;
  const second = applyText(first, '1단: X 6\n2단: V 6\n3단: X 12').pattern;
  expect(second.parts[0].id).toBe(p.parts[0].id);
  expect(second.parts[0].rounds[1].id).toBe(first.parts[0].rounds[1].id);
});

test('errorTextKeepsSource', () => {
  const t = '원형코 6\n1단: X 6\n2단: Q 6';
  const { pattern, errors } = applyText(newPattern('crochet'), t);
  expect(errors).toHaveLength(1);
  expect(textFor(pattern)).toBe(t);
  expect(pattern.parts[0].rounds).toHaveLength(1); // valid rounds stay live for preview
});

test('validTextCanonicalizes', () => {
  const { pattern } = applyText(newPattern('crochet'), '원형코 6\n1단: 짧6');
  expect(textFor(pattern)).toContain('1단: X 6 [6]');
});

test('clickEditThenText', () => {
  const store = createStore(newPattern('crochet'), false);
  const { pattern } = applyText(store.get().pattern, '원형코 6\n1단: X 6\n2단: Q');
  store.commit(pattern, { keepSource: true });
  expect(store.get().pattern.sourceText).toBeDefined();
  const s = store.get();
  const part = s.pattern.parts[0];
  let p = addRound(s.pattern, part.id);
  p = appendStitch(p, part.id, p.parts[0].rounds[1].id, 'inc');
  store.commit(p);
  expect(store.get().pattern.sourceText).toBeUndefined();
  expect(textFor(store.get().pattern)).toContain('2단: V [2]');
});

test('editor shows errors with line numbers and keeps user text while focused', async () => {
  const store = createStore(newPattern('crochet'), false);
  const el = document.createElement('div');
  document.body.replaceChildren(el);
  mountTextEditor(el, store, 0);
  const ta = el.querySelector('textarea')!;
  ta.focus();
  ta.value = '원형코 6\n1단: X 6\n2단: Q 6';
  ta.dispatchEvent(new Event('input'));
  await new Promise((r) => setTimeout(r, 10));
  expect(el.querySelector('.errors')!.textContent).toContain("3번째 줄: 'Q'은(는) 모르는 기호예요");
  expect(ta.value).toBe('원형코 6\n1단: X 6\n2단: Q 6');
  expect(store.get().pattern.parts[0].rounds).toHaveLength(1);
});

test('editor canonicalizes on blur when there are no errors', async () => {
  const store = createStore(newPattern('crochet'), false);
  const el = document.createElement('div');
  document.body.replaceChildren(el);
  mountTextEditor(el, store, 0);
  const ta = el.querySelector('textarea')!;
  ta.focus();
  ta.value = '원형코 6\n1단: 짧6';
  ta.dispatchEvent(new Event('input'));
  await new Promise((r) => setTimeout(r, 10));
  ta.blur();
  ta.dispatchEvent(new Event('blur'));
  expect(ta.value).toContain('1단: X 6 [6]');
});

test('errors reappear after undo/redo restores erroneous text', async () => {
  const store = createStore(newPattern('crochet'), false);
  const el = document.createElement('div');
  document.body.replaceChildren(el);
  mountTextEditor(el, store, 0);
  const ta = el.querySelector('textarea')!;
  ta.focus();
  ta.value = '원형코 6\n1단: X 6';
  ta.dispatchEvent(new Event('input'));
  await new Promise((r) => setTimeout(r, 10));
  ta.value = '원형코 6\n1단: X 6\n2단: Q 6';
  ta.dispatchEvent(new Event('input'));
  await new Promise((r) => setTimeout(r, 10));
  ta.blur();
  ta.dispatchEvent(new Event('blur'));
  store.undo();
  store.redo();
  expect(ta.value).toContain('2단: Q 6');
  expect(el.querySelector('.errors')!.textContent).toContain("3번째 줄: 'Q'은(는) 모르는 기호예요");
  expect(el.querySelector('.gutter .err')?.textContent).toBe('3');
});
