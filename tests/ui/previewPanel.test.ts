import { vi } from 'vitest';

const updates: unknown[][] = [];
vi.mock('../../src/sim/viewer', () => ({
  Viewer: class {
    constructor(public el: HTMLElement) {}
    update(...args: unknown[]) { updates.push(args); }
    toDataURL() { return 'data:image/png;base64,'; }
    dispose() {}
  },
}));

import { mountPreview } from '../../src/ui/previewPanel';
import { createStore } from '../../src/ui/state';
import { applyText } from '../../src/ui/textSync';
import { newPattern } from '../../src/model/types';
import { CANONICAL } from '../helpers';

function setup() {
  const p = newPattern('crochet');
  p.yarns.push({ id: 'yb', label: 'B', name: '', colorHex: '#0000ff' });
  const store = createStore(applyText(p, CANONICAL).pattern, false);
  const three = document.createElement('div');
  const chart = document.createElement('div');
  document.body.replaceChildren(three, chart);
  mountPreview(three, chart, store, (fn) => fn());
  return { store, three, chart };
}

test('3D pane shows dimensions and the approximation note', () => {
  const { three } = setup();
  expect(three.textContent).toContain('높이');
  expect(three.textContent).toContain('최대 지름');
  expect(three.textContent).toContain('3D 미리보기는 코 수 기반 근사치예요');
  const last = updates.at(-1)!;
  const colors = last[1] as string[];
  expect(colors).toHaveLength(9);
  expect(colors[8]).toBe('#0000ff');
  expect(colors[0]).toBe('#e8b4b8');
});

test('chart tab renders the radial chart and legend', () => {
  const { store, chart } = setup();
  store.set({ rightTab: 'chart' });
  expect(chart.innerHTML).toContain('<svg');
  expect(chart.innerHTML).toContain('data-stitch');
  expect(chart.textContent).toContain('짧은뜨기');
  expect(chart.querySelector('[data-action="save-svg"]')).not.toBeNull();
  expect(chart.querySelector('[data-action="save-png"]')).not.toBeNull();
});

test('selected round is highlighted', () => {
  const { store, chart } = setup();
  const r3 = store.get().pattern.parts[0].rounds[2].id;
  store.set({ roundId: r3 });
  expect(updates.at(-1)![2]).toBe(3);
  store.set({ rightTab: 'chart' });
  expect(chart.innerHTML).toContain('class="hl"');
});

test('empty part shows a hint instead of a shape', () => {
  const store = createStore(newPattern('crochet'), false);
  const three = document.createElement('div');
  const chart = document.createElement('div');
  mountPreview(three, chart, store, (fn) => fn());
  expect(three.textContent).toContain('단을 추가하면 3D 모양이 보여요');
});
