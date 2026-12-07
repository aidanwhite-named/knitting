import { renderRadialChart, roundLayout } from '../../src/chart/radial';
import { renderGridChart } from '../../src/chart/grid';
import { renderLegend, symbolSvg } from '../../src/chart/symbols';
import { STITCHES } from '../../src/model/stitches';
import type { StitchId } from '../../src/model/types';
import { ballPart, part, rep, round, st } from '../helpers';

const count = (s: string, needle: string | RegExp) =>
  typeof needle === 'string' ? s.split(needle).length - 1 : (s.match(needle) ?? []).length;

test('radialSymbolCount', () => {
  const svg = renderRadialChart(ballPart());
  expect(svg.startsWith('<svg')).toBe(true);
  expect(count(svg, 'data-stitch=')).toBe(60);
  expect(svg).toContain('>6<');
  expect(svg).toContain('원형코');
});

test('radialHighlight', () => {
  expect(count(renderRadialChart(ballPart(), { highlightRound: 3 }), 'class="hl"')).toBe(1);
  expect(count(renderRadialChart(ballPart()), 'class="hl"')).toBe(0);
});

test('radial symbols sit at slot centres starting from the top', () => {
  const lay = roundLayout([st('sc'), st('inc'), st('sc')]);
  // slots: sc(1) inc(2) sc(1) = 4 → centres at 0.5, 2, 3.5 of 4
  expect(lay.map((l) => l.stitch)).toEqual(['sc', 'inc', 'sc']);
  expect(lay[0].angle).toBeCloseTo(-Math.PI / 2 + (2 * Math.PI * 0.5) / 4, 9);
  expect(lay[1].angle).toBeCloseTo(-Math.PI / 2 + (2 * Math.PI * 2) / 4, 9);
});

test('radialJoinedSeam', () => {
  const p = part([round([st('ch'), st('sc', 6), st('slst')])], { type: 'magicRing', count: 6 }, 'joined');
  expect(renderRadialChart(p)).toContain('class="seam"');
  expect(renderRadialChart(ballPart())).not.toContain('class="seam"');
});

test('gridNoStitch', () => {
  const p = part([round([st('k', 20)]), round([rep(4, st('k2tog'), st('k', 3))])], { type: 'castOn', count: 20 });
  const svg = renderGridChart(p);
  expect(count(svg, /data-nostitch data-round="2"/g)).toBe(4);
  expect(count(svg, /data-nostitch data-round="1"/g)).toBe(0);
  expect(count(svg, 'data-stitch=')).toBe(20 + 16);
});

test('emptyChart', () => {
  expect(renderRadialChart(part([]))).toMatch(/^<svg/);
  expect(renderGridChart(part([], { type: 'castOn', count: 20 }))).toMatch(/^<svg/);
});

test('largeChartFast', () => {
  const p = part(Array.from({ length: 100 }, () => round([st('sc', 120)])));
  const t0 = performance.now();
  renderRadialChart(p);
  expect(performance.now() - t0).toBeLessThan(300);
});

test('legendKorean', () => {
  const svg = renderLegend(['sc', 'inc']);
  expect(svg).toContain('짧은뜨기');
  expect(svg).toContain('짧은뜨기 늘려뜨기');
});

test('every stitch has a symbol', () => {
  for (const id of Object.keys(STITCHES) as StitchId[]) expect(symbolSvg(id).length, id).toBeGreaterThan(10);
});
