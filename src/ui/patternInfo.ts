import { deleteYarn, nextYarnLabel, setMeta, upsertYarn } from '../model/edit';
import { newId, type Yarn } from '../model/types';
import { h, on } from './dom';
import type { Store } from './state';

const YARN_COLORS = ['#e8b4b8', '#f5f0e6', '#8fb8de', '#a8d5ba', '#f6d186', '#b39ddb', '#6d4c41', '#333333'];

/** Yarn list, hook/needle size, gauge, tools — shown at the top of the editor. */
export function mountPatternInfo(root: HTMLElement, store: Store): void {
  root.classList.add('pattern-info');
  // Collapsed by default on phones; the user's open/closed choice survives re-renders.
  let open = !(typeof matchMedia === 'function' && matchMedia('(max-width: 767px)').matches);
  root.addEventListener('toggle', (e) => {
    if ((e.target as Element).matches('details.info-details')) open = (e.target as HTMLDetailsElement).open;
  }, true);

  const render = () => {
    const { pattern: p } = store.get();
    if (root.contains(document.activeElement) && document.activeElement !== document.body) return;
    const chips = p.yarns.map((y) => h('div', { class: 'yarn-chip', 'data-yarn-id': y.id },
      h('strong', {}, `${y.label}실`),
      h('input', { type: 'color', value: y.colorHex, 'data-field': 'colorHex', 'aria-label': `${y.label}실 색` }),
      h('input', { type: 'text', value: y.name, placeholder: '실 이름', 'data-field': 'name', class: 'w-name' }),
      h('input', { type: 'text', value: y.weight ?? '', placeholder: '굵기', 'data-field': 'weight', class: 'w-short' }),
      h('input', { type: 'text', value: y.amount ?? '', placeholder: '분량', 'data-field': 'amount', class: 'w-short' }),
      h('button', { type: 'button', 'data-action': 'del-yarn', title: '실 삭제', disabled: p.yarns.length <= 1 }, '×'),
    ));
    const summaryText = `도안 정보 · 실 ${p.yarns.length}개${p.toolSize ? ` · ${p.toolSize}` : ''}`;
    root.replaceChildren(h('details', { class: 'info-details', open },
      h('summary', {}, summaryText),
      h('div', { class: 'yarns' }, h('span', { class: 'lbl' }, '실 목록'), ...chips,
        h('button', { type: 'button', 'data-action': 'add-yarn' }, '+ 실 추가')),
      h('div', { class: 'meta' },
        h('label', {}, '바늘 호수 ', h('input', {
          type: 'text', 'data-meta': 'toolSize', value: p.toolSize,
          placeholder: p.craft === 'crochet' ? '예: 코바늘 4/0호' : '예: 대바늘 3.5mm',
        })),
        h('label', {}, '게이지 10cm = ',
          h('input', { type: 'number', min: 1, class: 'num', 'data-gauge': 'stitchesPer10cm', value: p.gauge.stitchesPer10cm }), '코 × ',
          h('input', { type: 'number', min: 1, class: 'num', 'data-gauge': 'rowsPer10cm', value: p.gauge.rowsPer10cm }), '단'),
        h('label', {}, '부자재 ', h('input', { type: 'text', 'data-meta': 'tools', value: p.tools, placeholder: '예: 솜, 눈 단추 8mm' })),
        h('label', { class: 'notes' }, '메모 ', h('input', { type: 'text', 'data-meta': 'notes', value: p.notes, placeholder: '인쇄물 끝에 들어가요' })),
      ),
    ));
  };

  const yarnOf = (el: HTMLElement): Yarn | undefined => {
    const id = el.closest<HTMLElement>('[data-yarn-id]')?.dataset.yarnId;
    return store.get().pattern.yarns.find((y) => y.id === id);
  };

  on(root, 'change', '.yarn-chip input', (el) => {
    const y = yarnOf(el);
    if (!y) return;
    const field = el.dataset.field as 'colorHex' | 'name' | 'weight' | 'amount';
    const value = (el as HTMLInputElement).value;
    const next: Yarn = { ...y, [field]: value };
    if ((field === 'weight' || field === 'amount') && !value) delete next[field];
    store.commit(upsertYarn(store.get().pattern, next));
  });

  on(root, 'click', '[data-action="add-yarn"]', () => {
    const p = store.get().pattern;
    const yarn: Yarn = { id: newId(), label: nextYarnLabel(p), name: '', colorHex: YARN_COLORS[p.yarns.length % YARN_COLORS.length] };
    store.commit(upsertYarn(p, yarn));
  });

  on(root, 'click', '[data-action="del-yarn"]', (el) => {
    const y = yarnOf(el);
    if (y) store.commit(deleteYarn(store.get().pattern, y.id));
  });

  on(root, 'change', '[data-meta]', (el) => {
    const key = el.dataset.meta as 'toolSize' | 'tools' | 'notes';
    store.commit(setMeta(store.get().pattern, { [key]: (el as HTMLInputElement).value }));
  });

  on(root, 'change', '[data-gauge]', (el) => {
    const p = store.get().pattern;
    const v = Number((el as HTMLInputElement).value);
    if (!(v > 0)) { render(); return; }
    store.commit(setMeta(p, { gauge: { ...p.gauge, [el.dataset.gauge!]: v } }));
  });

  // Re-render after the user leaves a field, so in-progress typing is never clobbered.
  root.addEventListener('focusout', () => setTimeout(render, 0));
  store.subscribe(render);
  render();
}
