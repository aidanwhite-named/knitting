import { h } from './dom';
import type { Store } from './state';
import { applyText, errorsFor, textFor } from './textSync';

const HELP = '예) 3단: (X, V) ×6 [18]   ·   짧6, 6X, 짧은뜨기 6코 모두 같아요   ·   #실:B  #메모:솜 넣기   ·   [파츠 이름] 으로 파츠 구분';

/** Text pattern editor. While focused, the store never rewrites the textarea. */
export function mountTextEditor(root: HTMLElement, store: Store, debounceMs = 200): void {
  root.classList.add('text-editor');
  const gutter = h('div', { class: 'gutter', 'aria-hidden': 'true' });
  const ta = h('textarea', { spellcheck: 'false', 'aria-label': '텍스트 도안', wrap: 'off' });
  const errorsEl = h('ul', { class: 'errors', 'aria-live': 'polite' });
  root.replaceChildren(
    h('p', { class: 'help' }, HELP),
    h('div', { class: 'editor-box' }, gutter, ta),
    errorsEl,
  );

  let timer: ReturnType<typeof setTimeout> | undefined;
  let focused = false;

  const renderGutter = () => {
    const errLines = new Set(errorsFor(store.get().pattern).map((e) => e.line));
    const n = ta.value.split('\n').length;
    gutter.replaceChildren(...Array.from({ length: n }, (_, i) =>
      h('div', { class: errLines.has(i + 1) ? 'err' : undefined }, String(i + 1))));
    gutter.scrollTop = ta.scrollTop;
  };

  const renderErrors = () => {
    const errs = errorsFor(store.get().pattern);
    errorsEl.replaceChildren(...errs.map((e) => h('li', {}, `${e.line}번째 줄: ${e.message}`)));
    renderGutter();
  };

  const apply = () => {
    timer = undefined;
    const { pattern, errors } = applyText(store.get().pattern, ta.value);
    store.set({ textErrors: errors });
    store.commit(pattern, { keepSource: true });
  };

  ta.addEventListener('input', () => {
    renderGutter();
    if (timer) clearTimeout(timer);
    timer = setTimeout(apply, debounceMs);
  });
  ta.addEventListener('scroll', () => { gutter.scrollTop = ta.scrollTop; });
  ta.addEventListener('focus', () => { focused = true; });
  ta.addEventListener('blur', () => {
    focused = false;
    if (timer) { clearTimeout(timer); apply(); }
    if (!errorsFor(store.get().pattern).length) {
      ta.value = textFor(store.get().pattern);
      renderGutter();
    }
  });

  const render = () => {
    if (!focused) {
      const want = textFor(store.get().pattern);
      if (ta.value !== want) ta.value = want;
    }
    renderErrors();
  };
  store.subscribe(render);
  render();
}
