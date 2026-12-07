import { buildLayout } from '../../src/ui/layout';
import { mountTopBar } from '../../src/ui/topBar';
import { mountPartTabs } from '../../src/ui/partTabs';
import { mountPatternInfo } from '../../src/ui/patternInfo';
import { createStore } from '../../src/ui/state';
import { newPattern } from '../../src/model/types';

const tick = () => new Promise((r) => setTimeout(r, 0));

function setup() {
  localStorage.clear();
  const store = createStore(newPattern('crochet'), false);
  const app = document.createElement('div');
  document.body.replaceChildren(app);
  const L = buildLayout(app, store);
  return { store, app, L };
}

test('bottom nav switches the visible pane on phones', () => {
  const { store, app } = setup();
  const main = app.querySelector('main')!;
  expect(store.get().mobilePane).toBe('edit');
  expect(main.dataset.mobilePane).toBe('edit');
  const nav = app.querySelector('nav.mobile-nav')!;
  expect(nav.textContent).toContain('편집');
  expect(nav.textContent).toContain('미리보기');
  (nav.querySelector('[data-mobile="preview"]') as HTMLElement).click();
  expect(store.get().mobilePane).toBe('preview');
  expect(main.dataset.mobilePane).toBe('preview');
  expect(nav.querySelector('[data-mobile="preview"]')!.classList.contains('active')).toBe(true);
});

test('secondary top-bar actions live in the ⋯ menu', () => {
  const { store, L } = setup();
  mountTopBar(L.top, store, { print: () => {} });
  const more = L.top.querySelector('details.more')!;
  expect(more.querySelector('summary')!.textContent).toBe('⋯');
  for (const a of ['new-crochet', 'new-knit', 'save', 'export', 'import', 'delete']) {
    expect(more.querySelector(`[data-action="${a}"]`), a).not.toBeNull();
  }
  expect(L.top.querySelector('[data-action="print"]')!.closest('details')).toBeNull();
});

test('pattern info is collapsible', () => {
  const { store, L } = setup();
  mountPatternInfo(L.info, store);
  const d = L.info.querySelector('details.info-details')!;
  expect(d.querySelector('summary')!.textContent).toContain('도안 정보');
  expect(d.querySelector('[data-action="add-yarn"]')).not.toBeNull();
});

test('tapping the active part tab opens rename', async () => {
  const { store, L } = setup();
  mountPartTabs(L.parts, store);
  (L.parts.querySelector('[data-part]') as HTMLElement).click();
  await tick();
  const dlg = document.querySelector('dialog.ask');
  expect(dlg?.textContent).toContain('파츠 이름 바꾸기');
  (dlg!.querySelector('[data-cancel]') as HTMLElement).click();
});
