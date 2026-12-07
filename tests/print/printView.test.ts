import { buildPrintHtml } from '../../src/print/printView';
import { JOINED_NOTE } from '../../src/model/stitches';
import { newPattern, type Pattern } from '../../src/model/types';
import { part, round, st } from '../helpers';

function sample(): Pattern {
  const p = newPattern('crochet');
  p.name = '곰돌이 <인형>';
  p.yarns = [{ id: 'ya', label: 'A', name: '코튼실', colorHex: '#e8b4b8', weight: '중세사', amount: '30g' }];
  p.toolSize = '코바늘 4/0호';
  p.tools = '솜, 눈 단추 8mm';
  p.notes = '머리와 몸통을 이어요';
  p.parts = [
    part([round([st('sc', 6)]), round([st('inc', 6)])], { type: 'magicRing', count: 6 }, 'spiral', '머리'),
    part([round([st('ch'), st('sc', 6), st('slst')])], { type: 'magicRing', count: 6 }, 'joined', '귀'),
  ];
  return p;
}
const section = (html: string, name: string) => {
  const start = html.indexOf(`<h2>${name}</h2>`);
  const next = html.indexOf('<h2>', start + 1);
  return html.slice(start, next < 0 ? undefined : next);
};

test('printIncludesMaterials', () => {
  const html = buildPrintHtml(sample(), {});
  for (const s of ['재료', 'A실', '코튼실', '중세사', '30g', '바늘 호수: 코바늘 4/0호', '부자재: 솜, 눈 단추 8mm',
    '게이지', '10cm = 20코 × 22단', '기호 설명', '1단: X 6 [6]', '2단: V 6 [12]', '메모', '머리와 몸통을 이어요']) {
    expect(html, s).toContain(s);
  }
  expect(html).toContain('곰돌이 &lt;인형&gt;');
  expect(html.startsWith('<!doctype html>')).toBe(true);
});

test('printJoinedNote', () => {
  const html = buildPrintHtml(sample(), {});
  expect(section(html, '귀')).toContain(JOINED_NOTE);
  expect(section(html, '머리')).not.toContain(JOINED_NOTE);
});

test('print embeds snapshots and charts per part', () => {
  const p = sample();
  const html = buildPrintHtml(p, { [p.parts[0].id]: 'data:image/png;base64,AAA' });
  expect(section(html, '머리')).toContain('<img src="data:image/png;base64,AAA"');
  expect(section(html, '머리')).toContain('data-stitch');
  expect(section(html, '귀')).not.toContain('<img');
});

test('written pattern uses reader-friendly yarn and memo notes', () => {
  const p = sample();
  p.parts[0].rounds[1].yarnId = 'ya';
  p.parts[0].rounds[1].note = '솜 넣기';
  const sec = section(buildPrintHtml(p, {}), '머리');
  expect(sec).toContain('2단: V 6 [12] (A실) — 솜 넣기');
  expect(sec).not.toContain('#실:');
  expect(sec).not.toContain('#메모:');
});
