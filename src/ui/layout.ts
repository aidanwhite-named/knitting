import { h, on } from './dom';
import type { Store } from './state';

export interface Layout {
  top: HTMLElement;
  info: HTMLElement;
  parts: HTMLElement;
  click: HTMLElement;
  text: HTMLElement;
  preview3d: HTMLElement;
  chart: HTMLElement;
}

/** Static page skeleton (spec 5.6) with the two tab groups wired to store.leftTab / rightTab. */
export function buildLayout(app: HTMLElement, store: Store): Layout {
  const L: Layout = {
    top: h('header'),
    info: h('section'),
    parts: h('nav'),
    click: h('div', { class: 'pane', 'data-pane': 'click' }),
    text: h('div', { class: 'pane', 'data-pane': 'text' }),
    preview3d: h('div', { class: 'pane', 'data-pane': '3d' }),
    chart: h('div', { class: 'pane', 'data-pane': 'chart' }),
  };
  const leftTabs = h('div', { class: 'tabs', role: 'tablist' },
    h('button', { type: 'button', 'data-left': 'click' }, '클릭 편집'),
    h('button', { type: 'button', 'data-left': 'text' }, '텍스트'));
  const rightTabs = h('div', { class: 'tabs', role: 'tablist' },
    h('button', { type: 'button', 'data-right': '3d' }, '3D 미리보기'),
    h('button', { type: 'button', 'data-right': 'chart' }, '기호 차트'));
  const main = h('main', {},
    h('section', { class: 'left' }, leftTabs, L.click, L.text),
    h('section', { class: 'right' }, rightTabs, L.preview3d, L.chart));
  const mobileNav = h('nav', { class: 'mobile-nav', 'aria-label': '화면 전환' },
    h('button', { type: 'button', 'data-mobile': 'edit' }, h('span', { class: 'ico' }, '✎'), '편집'),
    h('button', { type: 'button', 'data-mobile': 'preview' }, h('span', { class: 'ico' }, '◎'), '미리보기'));
  app.replaceChildren(L.top, L.info, L.parts, main, mobileNav);

  on(app, 'click', '[data-left]', (el) => store.set({ leftTab: el.dataset.left as 'click' | 'text' }));
  on(app, 'click', '[data-mobile]', (el) => store.set({ mobilePane: el.dataset.mobile as 'edit' | 'preview' }));
  on(app, 'click', '[data-right]', (el) => store.set({ rightTab: el.dataset.right as '3d' | 'chart' }));

  const sync = () => {
    const s = store.get();
    for (const b of leftTabs.querySelectorAll<HTMLElement>('button')) b.classList.toggle('active', b.dataset.left === s.leftTab);
    for (const b of rightTabs.querySelectorAll<HTMLElement>('button')) b.classList.toggle('active', b.dataset.right === s.rightTab);
    L.click.hidden = s.leftTab !== 'click';
    L.text.hidden = s.leftTab !== 'text';
    L.preview3d.hidden = s.rightTab !== '3d';
    L.chart.hidden = s.rightTab !== 'chart';
    main.dataset.mobilePane = s.mobilePane;
    for (const b of mobileNav.querySelectorAll<HTMLElement>('button')) b.classList.toggle('active', b.dataset.mobile === s.mobilePane);
  };
  store.subscribe(sync);
  sync();
  return L;
}
