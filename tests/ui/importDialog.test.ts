import { vi } from 'vitest';
import { openImportDialog } from '../../src/ui/importDialog';
import { mountTopBar } from '../../src/ui/topBar';
import { createStore } from '../../src/ui/state';
import { newPattern } from '../../src/model/types';
import { listPatterns } from '../../src/store/storage';

const tick = (ms = 0) => new Promise((r) => setTimeout(r, ms));
const US = [
  'Bunny',
  'Rnd 1: 6 sc in magic ring (6)',
  'Rnd 2: inc around (12)',
  'Rnd 3: (sc, inc) x6 (18)',
  'Rnd 4: (25)',
].join('\n');

const dlg = () => document.querySelector('dialog.import') as HTMLDialogElement;
const ta = () => dlg().querySelector('textarea') as HTMLTextAreaElement;
const type = async (text: string) => {
  ta().value = text;
  ta().dispatchEvent(new Event('input'));
  await tick(5);
};

afterEach(() => { document.querySelectorAll('dialog').forEach((d) => d.remove()); localStorage.clear(); });

test('rendersReviewTable', async () => {
  const store = createStore(newPattern('crochet'), false);
  void openImportDialog(store, { debounceMs: 0, available: true });
  await type(US);
  const rows = dlg().querySelectorAll('.import-table tbody tr');
  expect(rows.length).toBe(5);
  const last = rows[rows.length - 1];
  expect(last.classList.contains('warn')).toBe(true);
  expect(last.textContent).toContain('18→');
  expect(dlg().querySelector('.import-summary')!.textContent).toContain('확인 필요 1곳');
});

test('createDisabledWhenEmpty', () => {
  const store = createStore(newPattern('crochet'), false);
  void openImportDialog(store, { debounceMs: 0, available: true });
  expect((dlg().querySelector('[data-create]') as HTMLButtonElement).disabled).toBe(true);
});

test('createsPattern', async () => {
  const store = createStore(newPattern('crochet'), false);
  const done = openImportDialog(store, { debounceMs: 0, available: true });
  await type(US.replace('Rnd 4: (25)', 'Rnd 4: (sc 2, inc) x6 (24)'));
  (dlg().querySelector('[data-create]') as HTMLButtonElement).click();
  expect(await done).toBe(true);
  const p = store.get().pattern;
  expect(p.name).toBe('Bunny');
  expect(p.parts[0].rounds).toHaveLength(4);
  expect(listPatterns().some((x) => x.id === p.id)).toBe(true);
  expect(dlg()).toBeNull();
});

test('createWithWarningsAsksFirst', async () => {
  const store = createStore(newPattern('crochet'), false);
  const before = store.get().pattern.id;
  const confirm = vi.fn(() => false);
  window.confirm = confirm;
  void openImportDialog(store, { debounceMs: 0, available: true });
  await type(US.replace('Rnd 4: (25)', 'Rnd 4: (sc, inc) x6 (99)'));
  (dlg().querySelector('[data-create]') as HTMLButtonElement).click();
  expect(confirm).toHaveBeenCalled();
  expect(store.get().pattern.id).toBe(before);
});

test('ocrFillsText', async () => {
  const store = createStore(newPattern('crochet'), false);
  const ocr = vi.fn().mockResolvedValue('Rnd 1: 6 sc in MR (6)');
  void openImportDialog(store, { debounceMs: 0, available: true, ocr });
  const input = dlg().querySelector('input[type="file"][accept^="image"]') as HTMLInputElement;
  Object.defineProperty(input, 'files', { value: [new Blob(['x'], { type: 'image/png' })] });
  input.dispatchEvent(new Event('change'));
  await tick(10);
  expect(ocr).toHaveBeenCalled();
  expect(ocr.mock.calls[0][1]).toEqual(['eng', 'kor']);
  expect(ta().value).toContain('Rnd 1: 6 sc in MR (6)');
  expect(dlg().querySelectorAll('.import-table tbody tr').length).toBe(1);
});

test('chartHint', async () => {
  const store = createStore(newPattern('crochet'), false);
  const ocr = vi.fn().mockResolvedValue('X X V\nA');
  void openImportDialog(store, { debounceMs: 0, available: true, ocr });
  const input = dlg().querySelector('input[type="file"][accept^="image"]') as HTMLInputElement;
  Object.defineProperty(input, 'files', { value: [new Blob(['x'], { type: 'image/png' })] });
  input.dispatchEvent(new Event('change'));
  await tick(10);
  expect(dlg().querySelector('.import-hint')!.textContent).toContain('기호 차트');
});

test('fileProtocolDisablesPhoto', () => {
  const store = createStore(newPattern('crochet'), false);
  void openImportDialog(store, { debounceMs: 0, available: false });
  expect((dlg().querySelector('[data-photo]') as HTMLButtonElement).disabled).toBe(true);
  expect(dlg().textContent).toContain('사진 읽기는 웹 주소나 설치된 앱에서만 돼요');
});

test('cancelResolvesFalse', async () => {
  const store = createStore(newPattern('crochet'), false);
  const done = openImportDialog(store, { debounceMs: 0, available: true });
  (dlg().querySelector('[data-cancel]') as HTMLButtonElement).click();
  expect(await done).toBe(false);
});

test('topBarHasImportButton', () => {
  const root = document.createElement('div');
  document.body.append(root);
  mountTopBar(root, createStore(newPattern('crochet'), false), { print: () => {} });
  expect(root.querySelector('[data-action="import-pattern"]')!.textContent).toBe('도안 가져오기');
  expect(root.querySelector('[data-action="import"]')!.textContent).toBe('파일 가져오기(.json)');
  root.remove();
});
