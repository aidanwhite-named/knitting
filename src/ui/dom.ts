/** Tiny DOM helpers. */
export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attrs: Record<string, string | boolean | number | undefined> = {},
  ...children: (Node | string | null | undefined | false)[]
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === false) continue;
    if (k === 'class') el.className = String(v);
    else if (v === true) el.setAttribute(k, '');
    else el.setAttribute(k, String(v));
  }
  for (const c of children) {
    if (c === null || c === undefined || c === false) continue;
    el.append(typeof c === 'string' ? document.createTextNode(c) : c);
  }
  return el;
}

export function on<T extends Event = Event>(
  root: Element, type: string, selector: string, fn: (el: HTMLElement, ev: T) => void,
): void {
  root.addEventListener(type, (ev) => {
    const target = (ev.target as Element | null)?.closest(selector);
    if (target && root.contains(target)) fn(target as HTMLElement, ev as T);
  });
}
