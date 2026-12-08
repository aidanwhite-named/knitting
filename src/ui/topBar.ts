import { setMeta } from '../model/edit';
import { newPattern, type Craft } from '../model/types';
import {
  deletePattern, exportJson, importJson, listPatterns, loadPattern, PatternImportError, savePattern,
} from '../store/storage';
import { h, on } from './dom';
import { openImportDialog } from './importDialog';
import type { Store } from './state';

export function toast(msg: string, kind: 'info' | 'error' = 'info'): void {
  const el = h('div', { class: `toast ${kind}`, role: 'status' }, msg);
  document.body.append(el);
  setTimeout(() => el.remove(), kind === 'error' ? 5000 : 2200);
}

function download(filename: string, text: string, type = 'application/json'): void {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = h('a', { href: url, download: filename });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function safeFileName(name: string): string {
  return (name.trim() || '도안').replace(/[\\/:*?"<>|]+/g, '_');
}

const PHONE = '(max-width: 767px)';
const isPhone = () => typeof matchMedia === 'function' && matchMedia(PHONE).matches;

export function mountTopBar(root: HTMLElement, store: Store, hooks: { print: () => void }): void {
  root.classList.add('top-bar');
  const fileInput = h('input', { type: 'file', accept: '.json,application/json', hidden: true });

  const render = () => {
    const { pattern: p } = store.get();
    if (root.contains(document.activeElement) && document.activeElement !== document.body
      && (document.activeElement as HTMLElement).tagName === 'INPUT') return;
    const list = listPatterns();
    root.replaceChildren(
      h('input', { class: 'pattern-name', type: 'text', value: p.name, 'aria-label': '도안 이름' }),
      h('span', { class: 'craft' }, p.craft === 'crochet' ? '코바늘' : '대바늘'),
      h('select', { name: 'open', 'aria-label': '도안 열기' },
        h('option', { value: '' }, `도안 목록 (${list.length})`),
        ...list.map((x) => h('option', { value: x.id, selected: false }, `${x.id === p.id ? '● ' : ''}${x.name}`))),
      h('span', { class: 'spacer' }),
      // Desktop: always open with the ⋯ summary hidden by CSS, so the buttons sit inline.
      h('details', { class: 'more', open: !isPhone() },
        h('summary', { 'aria-label': '더 보기' }, '⋯'),
        h('div', { class: 'more-items' },
          h('button', { type: 'button', 'data-action': 'new-crochet' }, '새 코바늘 도안'),
          h('button', { type: 'button', 'data-action': 'new-knit' }, '새 대바늘 도안'),
          h('button', { type: 'button', 'data-action': 'save' }, '저장'),
          h('button', { type: 'button', 'data-action': 'export' }, '내보내기'),
          h('button', { type: 'button', 'data-action': 'import-pattern' }, '도안 가져오기'),
          h('button', { type: 'button', 'data-action': 'import' }, '파일 가져오기(.json)'),
          h('button', { type: 'button', 'data-action': 'delete' }, '삭제'))),
      h('button', { type: 'button', 'data-action': 'undo', class: 'icon', title: '되돌리기 (Ctrl+Z)', 'aria-label': '되돌리기', disabled: !store.canUndo() }, '↶'),
      h('button', { type: 'button', 'data-action': 'redo', class: 'icon', title: '다시 실행 (Ctrl+Y)', 'aria-label': '다시 실행', disabled: !store.canRedo() }, '↷'),
      h('button', { type: 'button', 'data-action': 'print', class: 'primary' }, '인쇄'),
      fileInput,
    );
  };

  const create = (craft: Craft) => {
    const p = newPattern(craft);
    savePattern(p);
    store.load(p);
  };

  on(root, 'change', 'input.pattern-name', (el) => {
    store.commit(setMeta(store.get().pattern, { name: (el as HTMLInputElement).value.trim() || '새 도안' }));
  });
  on(root, 'change', 'select[name="open"]', (el) => {
    const id = (el as HTMLSelectElement).value;
    const p = id ? loadPattern(id) : null;
    if (p) store.load(p);
    else if (id) toast('도안을 열 수 없어요', 'error');
  });
  on(root, 'click', '[data-action]', (el) => {
    if (isPhone()) el.closest('details')?.removeAttribute('open');
    const s = store.get();
    switch (el.dataset.action) {
      case 'new-crochet': create('crochet'); break;
      case 'new-knit': create('knit'); break;
      case 'save': savePattern(s.pattern); toast('저장했어요'); render(); break;
      case 'export': download(`${safeFileName(s.pattern.name)}.json`, exportJson(s.pattern)); break;
      case 'import': fileInput.value = ''; fileInput.click(); break;
      case 'import-pattern':
        void openImportDialog(store).then((ok) => { if (ok) toast(`'${store.get().pattern.name}' 도안을 만들었어요`); });
        break;
      case 'delete': {
        if (!window.confirm(`'${s.pattern.name}' 도안을 삭제할까요? 되돌릴 수 없어요. (내보내기로 백업해 두면 안전해요)`)) break;
        deletePattern(s.pattern.id);
        const next = listPatterns()[0];
        const p = next ? loadPattern(next.id) : null;
        if (p) store.load(p); else create(s.pattern.craft);
        break;
      }
      case 'undo': store.undo(); break;
      case 'redo': store.redo(); break;
      case 'print': hooks.print(); break;
    }
  });
  fileInput.addEventListener('change', async () => {
    const file = fileInput.files?.[0];
    if (!file) return;
    try {
      const p = importJson(await file.text());
      store.load(p); // load first: never store a pattern the app cannot open
      savePattern(p);
      toast(`'${p.name}' 도안을 가져왔어요`);
    } catch (e) {
      toast(e instanceof PatternImportError ? e.message : '도안 파일을 읽을 수 없어요', 'error');
    }
  });

  root.addEventListener('focusout', () => setTimeout(render, 0));
  store.subscribe(render);
  if (typeof matchMedia === 'function') matchMedia(PHONE).addEventListener?.('change', render);
  render();
}
