import { countPart, expandOps, startCount } from '../../src/model/counts';
import { ballPart, part, rep, round, st } from '../helpers';

test('ballCounts', () => {
  const c = countPart(ballPart(), 'crochet');
  expect(c.map((r) => r.produced)).toEqual([6, 12, 18, 18, 12, 6]);
  expect(c.flatMap((r) => r.warnings)).toEqual([]);
  expect(c.map((r) => r.roundIndex)).toEqual([1, 2, 3, 4, 5, 6]);
});

test('shortRoundWarns', () => {
  const c = countPart(part([round([st('sc', 6)]), round([st('inc', 6)]), round([st('sc', 10)])]), 'crochet');
  expect(c[2].warnings).toEqual(['이전 단 12코 중 10코만 사용했어요']);
});

test('overRoundWarns', () => {
  const c = countPart(part([round([st('sc', 6)]), round([st('sc', 8)])]), 'crochet');
  expect(c[1].warnings).toEqual(['이전 단은 6코인데 8코를 사용했어요']);
});

test('expectedMismatchWarns', () => {
  const c = countPart(part([round([st('sc', 6)]), round([st('inc', 6)], { expectedCount: 18 })]), 'crochet');
  expect(c[1].warnings).toEqual(['표시된 코 수 [18]와 계산 결과 12코가 달라요']);
});

test('joinedIgnoresChAndSlst', () => {
  const p = part([
    round([st('ch'), st('sc', 6), st('slst')]),
    round([st('ch'), st('inc', 6), st('slst')]),
  ], { type: 'magicRing', count: 6 }, 'joined');
  const c = countPart(p, 'crochet');
  expect(c[0].produced).toBe(6);
  expect([c[1].consumed, c[1].produced]).toEqual([6, 12]);
  expect(c.flatMap((r) => r.warnings)).toEqual([]);
});

test('spiralCountsChAndSlst', () => {
  const c = countPart(part([round([st('ch'), st('sc', 6), st('slst')])]), 'crochet');
  expect(c[0].produced).toBe(8);
});

test('castOnTube', () => {
  const p = part([round([st('k', 20)]), round([st('k', 20)]), round([st('k', 20)])], { type: 'castOn', count: 20 });
  const c = countPart(p, 'knit');
  expect(c.every((r) => r.prevCount === 20 && r.produced === 20 && r.warnings.length === 0)).toBe(true);
  expect(startCount({ type: 'castOn', count: 20 })).toBe(20);
  expect(startCount({ type: 'magicRing', count: 6 })).toBe(0);
});

test('nestedRepeats', () => {
  const c = countPart(part([round([st('sc', 15)]), round([rep(3, rep(2, st('sc'), st('inc')), st('sc'))])]), 'crochet');
  expect([c[1].consumed, c[1].produced]).toEqual([15, 21]);
});

test('expandOps flattens with times 1', () => {
  const e = expandOps([rep(2, st('sc', 2), st('inc'))]);
  expect(e.map((o) => o.stitch)).toEqual(['sc', 'sc', 'inc', 'sc', 'sc', 'inc']);
  expect(e.every((o) => o.times === 1)).toBe(true);
});

test('round 1 after ring skips consumption check', () => {
  const c = countPart(part([round([st('sc', 8)])], { type: 'magicRing' }), 'crochet');
  expect(c[0].warnings).toEqual([]);
});
