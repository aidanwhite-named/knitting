import { h } from './dom';

/** In-app text prompt (replaces window.prompt, which is clumsy on phones). Resolves null on cancel/Esc. */
export function askText(title: string, initial = '', hint?: string): Promise<string | null> {
  return new Promise((resolve) => {
    const input = h('input', { type: 'text', value: initial, 'aria-label': title, enterkeyhint: 'done' });
    const dlg = h('dialog', { class: 'ask' },
      h('form', { method: 'dialog' },
        h('h3', {}, title),
        hint ? h('p', { class: 'hint' }, hint) : null,
        input,
        h('div', { class: 'ask-actions' },
          h('button', { type: 'button', 'data-cancel': true }, '취소'),
          h('button', { type: 'button', 'data-ok': true, class: 'primary' }, '확인'))));
    let done = false;
    const finish = (value: string | null) => {
      if (done) return;
      done = true;
      if (typeof dlg.close === 'function' && dlg.open) dlg.close();
      dlg.remove();
      resolve(value);
    };
    dlg.querySelector('[data-ok]')!.addEventListener('click', () => finish(input.value.trim()));
    dlg.querySelector('[data-cancel]')!.addEventListener('click', () => finish(null));
    dlg.addEventListener('cancel', (e) => { e.preventDefault(); finish(null); });
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); finish(input.value.trim()); }
    });
    document.body.append(dlg);
    if (typeof dlg.showModal === 'function') {
      try { dlg.showModal(); } catch { dlg.setAttribute('open', ''); }
    } else {
      dlg.setAttribute('open', '');
    }
    input.focus();
    input.select?.();
  });
}
