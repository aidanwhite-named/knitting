import { vi } from 'vitest';
import { askText } from '../../src/ui/dialog';
import { mountPartTabs } from '../../src/ui/partTabs';
import { createStore } from '../../src/ui/state';
import { newPattern } from '../../src/model/types';

const tick = () => new Promise((r) => setTimeout(r, 0));

test('confirm resolves the trimmed value and removes the dialog', async () => {
  const p = askText('파츠 이름', '머리');
  const dlg = document.querySelector('dialog.ask')!;
  expect(dlg.textContent).toContain('파츠 이름');
  const input = dlg.querySelector('input')!;
  expect(input.value).toBe('머리');
  input.value = '  몸통 ';
  (dlg.querySelector('[data-ok]') as HTMLElement).click();
  expect(await p).toBe('몸통');
  expect(document.querySelector('dialog.ask')).toBeNull();
});

test('cancel and Esc resolve null', async () => {
  const p1 = askText('이름');
  (document.querySelector('dialog.ask [data-cancel]') as HTMLElement).click();
  expect(await p1).toBeNull();
  const p2 = askText('이름');
  document.querySelector('dialog.ask')!.dispatchEvent(new Event('cancel'));
  expect(await p2).toBeNull();
  expect(document.querySelectorAll('dialog.ask')).toHaveLength(0);
});

test('Enter in the input confirms', async () => {
  const p = askText('이름', 'a');
  const input = document.querySelector('dialog.ask input') as HTMLInputElement;
  input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
  expect(await p).toBe('a');
});

test('adding a part uses the in-app dialog, not window.prompt', async () => {
  const promptSpy = vi.fn();
  vi.stubGlobal('prompt', promptSpy);
  const store = createStore(newPattern('crochet'), false);
  const el = document.createElement('div');
  document.body.replaceChildren(el);
  mountPartTabs(el, store);
  (el.querySelector('[data-action="add-part"]') as HTMLElement).click();
  await tick();
  const dlg = document.querySelector('dialog.ask')!;
  (dlg.querySelector('input') as HTMLInputElement).value = '귀';
  (dlg.querySelector('[data-ok]') as HTMLElement).click();
  await tick();
  expect(store.get().pattern.parts.map((x) => x.name)).toEqual(['파츠 1', '귀']);
  expect(promptSpy).not.toHaveBeenCalled();
  vi.unstubAllGlobals();
});
