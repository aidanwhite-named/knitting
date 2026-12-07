import { addPart, deletePart, renamePart } from '../model/edit';
import { h, on } from './dom';
import type { Store } from './state';
import { askText } from './dialog';

export function mountPartTabs(root: HTMLElement, store: Store): void {
  root.classList.add('part-tabs');
  const render = () => {
    const s = store.get();
    root.replaceChildren(
      h('span', { class: 'lbl' }, '파츠'),
      ...s.pattern.parts.map((p) => h('span', { class: `tab${p.id === s.partId ? ' active' : ''}` },
        h('button', { type: 'button', 'data-part': p.id, title: '선택된 파츠를 한 번 더 누르면 이름을 바꿀 수 있어요' }, p.name),
        s.pattern.parts.length > 1 ? h('button', { type: 'button', class: 'x', 'data-del-part': p.id, title: '파츠 삭제' }, '×') : null)),
      h('button', { type: 'button', 'data-action': 'add-part', title: '파츠 추가' }, '+'),
    );
  };

  // Tapping the tab that is already active renames it (double-tap zooms on phones).
  on(root, 'click', '[data-part]', async (el) => {
    const id = el.dataset.part!;
    if (store.get().partId !== id) {
      store.set({ partId: id, roundId: null });
      return;
    }
    const part = store.get().pattern.parts.find((p) => p.id === id);
    if (!part) return;
    const name = await askText('파츠 이름 바꾸기', part.name);
    if (name) store.commit(renamePart(store.get().pattern, part.id, name));
  });
  on(root, 'click', '[data-del-part]', (el) => {
    const s = store.get();
    const part = s.pattern.parts.find((p) => p.id === el.dataset.delPart);
    if (part && window.confirm(`'${part.name}' 파츠를 삭제할까요? (실행 취소로 되돌릴 수 있어요)`)) {
      store.commit(deletePart(s.pattern, part.id));
    }
  });
  on(root, 'click', '[data-action="add-part"]', async () => {
    const name = await askText('새 파츠 이름', `파츠 ${store.get().pattern.parts.length + 1}`);
    if (!name) return;
    const p = addPart(store.get().pattern, name);
    store.commit(p);
    store.set({ partId: p.parts[p.parts.length - 1].id, roundId: null });
  });

  store.subscribe(render);
  render();
}
