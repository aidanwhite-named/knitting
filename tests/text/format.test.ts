import { formatPattern } from '../../src/text/format';
import { parsePattern } from '../../src/text/parse';
import { newPattern, type Pattern, type Part } from '../../src/model/types';
import { CANONICAL, part, rep, round, st, stripIds } from '../helpers';

function ballPattern(): Pattern {
  const p = newPattern('crochet');
  p.yarns = [
    { id: 'ya', label: 'A', name: '분홍', colorHex: '#e8b4b8' },
    { id: 'yb', label: 'B', name: '흰색', colorHex: '#ffffff' },
  ];
  const rounds = [
    round([st('sc', 6)], { expectedCount: 6 }),
    round([st('inc', 6)], { expectedCount: 12 }),
    round([rep(6, st('sc'), st('inc'))], { expectedCount: 18 }),
    ...[0, 1, 2, 3, 4].map(() => round([st('sc', 18)], { expectedCount: 18 })),
    round([rep(6, st('sc'), st('dec'))], { expectedCount: 12, yarnId: 'yb' }),
  ];
  p.parts = [part(rounds, { type: 'magicRing', count: 6 }, 'spiral', '머리')];
  return p;
}

test('formatsCanonical', () => {
  expect(formatPattern(ballPattern())).toBe(CANONICAL);
});

test('roundTrip ball', () => {
  const p = ballPattern();
  const back = parsePattern(formatPattern(p), p.craft, p.yarns);
  expect(back.errors).toEqual([]);
  expect(stripIds(back.parts)).toEqual(stripIds(p.parts));
});

test('roundTrip joined knit tube with note and mods', () => {
  const p = newPattern('knit');
  const tube: Part = part([
    round([st('k', 20)], { expectedCount: 20 }),
    round([rep(4, st('k2tog'), st('k', 3))], { expectedCount: 16, note: '줄임 시작' }),
  ], { type: 'castOn', count: 20 }, 'joined', '모자');
  p.parts = [tube, part([round([st('p', 20, 'BLO')], { expectedCount: 20 })], { type: 'castOn', count: 20 }, 'spiral', '파츠 2')];
  const text = formatPattern(p);
  expect(text).toContain('맺음형');
  expect(text).toContain('\n\n[파츠 2]');
  const back = parsePattern(text, 'knit', p.yarns);
  expect(back.errors).toEqual([]);
  expect(stripIds(back.parts)).toEqual(stripIds(p.parts));
});

test('format uses computed count, not stale expected', () => {
  const p = newPattern('crochet');
  p.parts = [part([round([st('sc', 6)])], { type: 'magicRing', count: 6 }, 'spiral', '파츠 1')];
  expect(formatPattern(p)).toBe('[파츠 1]\n원형코 6\n1단: X 6 [6]');
});
