import { renderRadialChart } from '../../src/chart/radial';
import { renderGridChart } from '../../src/chart/grid';
import { ballPart, part, round, st } from '../helpers';

test('chart SVG survives a DOM round-trip intact', () => {
  for (const svg of [renderRadialChart(ballPart(), { highlightRound: 2 }),
    renderGridChart(part([round([st('k', 20)])], { type: 'castOn', count: 20 }))]) {
    const d = document.createElement('div');
    d.innerHTML = svg;
    expect(d.querySelectorAll('[data-stitch]').length).toBe((svg.match(/data-stitch=/g) ?? []).length);
  }
});
