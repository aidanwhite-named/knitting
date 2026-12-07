import { parsePattern } from '../../src/text/parse';
import type { Yarn } from '../../src/model/types';
import { CANONICAL, stripIds } from '../helpers';

const yarns: Yarn[] = [
  { id: 'ya', label: 'A', name: '분홍', colorHex: '#e8b4b8' },
  { id: 'yb', label: 'B', name: '흰색', colorHex: '#ffffff' },
];

const one = (line: string) => parsePattern(`원형코 6\n${line}`, 'crochet', yarns);

test('parsesBall', () => {
  const r = parsePattern(CANONICAL, 'crochet', yarns);
  expect(r.errors).toEqual([]);
  expect(r.parts).toHaveLength(1);
  expect(r.parts[0].name).toBe('머리');
  expect(r.parts[0].start).toEqual({ type: 'magicRing', count: 6 });
  expect(r.parts[0].rounds).toHaveLength(9);
  expect(r.parts[0].rounds[8].yarnId).toBe('yb');
  expect(r.parts[0].rounds[2].expectedCount).toBe(18);
  expect(stripIds(r.parts[0].rounds[2].ops)).toEqual([
    { kind: 'repeat', times: 6, ops: [{ kind: 'stitch', stitch: 'sc', times: 1 }, { kind: 'stitch', stitch: 'inc', times: 1 }] },
  ]);
});

test('acceptsVariants', () => {
  for (const line of ['1단: 짧6', '1단: 6X', '1단: X×6', '1단: 짧은뜨기 6코', '1단: sc 6', '1단: X 6', 'R1: X6', 'Rnd 1: x6']) {
    const r = one(line);
    expect(r.errors, line).toEqual([]);
    expect(r.parts[0].rounds[0].ops, line).toEqual([{ kind: 'stitch', stitch: 'sc', times: 6 }]);
  }
  const g = one('1단: (X 2, V) 6회');
  expect(g.errors).toEqual([]);
  expect(g.parts[0].rounds[0].ops).toEqual([{ kind: 'repeat', times: 6, ops: [
    { kind: 'stitch', stitch: 'sc', times: 2 }, { kind: 'stitch', stitch: 'inc', times: 1 }] }]);
});

test('spaceSeparatedSequence', () => {
  const r = one('1단: X V X');
  expect(r.parts[0].rounds[0].ops.map((o) => (o.kind === 'stitch' ? o.stitch : 'g'))).toEqual(['sc', 'inc', 'sc']);
});

test('normalizesFullWidth', () => {
  const a = parsePattern('원형코 6\n1단: X 6\n2단: V 6\n3단：（X，V）×６ ［18］', 'crochet', yarns);
  const b = parsePattern('원형코 6\n1단: X 6\n2단: V 6\n3단: (X, V) ×6 [18]', 'crochet', yarns);
  expect(a.errors).toEqual([]);
  expect(stripIds(a.parts)).toEqual(stripIds(b.parts));
});

test('magicRingAlias', () => {
  expect(parsePattern('매직링 6', 'crochet', yarns).parts[0].start).toEqual({ type: 'magicRing', count: 6 });
  expect(parsePattern('원형코', 'crochet', yarns).parts[0].start).toEqual({ type: 'magicRing' });
  expect(parsePattern('사슬고리 5', 'crochet', yarns).parts[0].start).toEqual({ type: 'chainRing', count: 5 });
  expect(parsePattern('코잡기 20', 'knit', yarns).parts[0].start).toEqual({ type: 'castOn', count: 20 });
});

test('ovalStartRejected', () => {
  const r = parsePattern('사슬 기초코 10', 'crochet', yarns);
  expect(r.errors).toEqual([{ line: 1, message: '타원 시작은 아직 지원하지 않아요(다음 버전 예정)' }]);
});

test('keepsValidRoundsAroundError', () => {
  const r = parsePattern('1단: X 6\n2단: Q 6\n3단: V 6', 'crochet', yarns);
  expect(r.parts[0].rounds).toHaveLength(2);
  expect(r.errors).toEqual([{ line: 2, message: "'Q'은(는) 모르는 기호예요" }]);
});

test('bloPrefix', () => {
  expect(one('1단: 뒤:X 6').parts[0].rounds[0].ops).toEqual([{ kind: 'stitch', stitch: 'sc', times: 6, mod: 'BLO' }]);
  expect(one('1단: 앞:X 6').parts[0].rounds[0].ops).toEqual([{ kind: 'stitch', stitch: 'sc', times: 6, mod: 'FLO' }]);
  expect(one('1단: blo sc 6').parts[0].rounds[0].ops).toEqual([{ kind: 'stitch', stitch: 'sc', times: 6, mod: 'BLO' }]);
});

test('joinedModeLine', () => {
  expect(parsePattern('원형코 6\n맺음형\n1단: X 6', 'crochet', yarns).parts[0].joinMode).toBe('joined');
});

test('unknownYarn', () => {
  expect(one('1단: X 6 #실:Z').errors).toEqual([{ line: 2, message: '실 Z를 실 목록에서 찾을 수 없어요' }]);
});

test('roundNumberMismatch', () => {
  const r = parsePattern('1단: X 6\n3단: V 6', 'crochet', yarns);
  expect(r.parts[0].rounds).toHaveLength(2);
  expect(r.errors).toEqual([{ line: 2, message: '단 번호가 순서와 달라요 (2단 예상)' }]);
});

test('multiplePartsAndComments', () => {
  const r = parsePattern('[파츠 머리]\n원형코 6\n1단: X 6 // 메모\n\n[파츠 1]\n1단: X 6', 'crochet', yarns);
  expect(r.errors).toEqual([]);
  expect(r.parts.map((p) => p.name)).toEqual(['머리', '파츠 1']);
});

test('noteTag', () => {
  expect(one('1단: X 6 #메모:여기서 솜 넣기').parts[0].rounds[0].note).toBe('여기서 솜 넣기');
});

test('knitStitches', () => {
  const r = parsePattern('코잡기 20\n1단: (k2tog, 겉 3) ×4', 'knit', yarns);
  expect(r.errors).toEqual([]);
  expect(r.parts[0].rounds[0].ops).toEqual([{ kind: 'repeat', times: 4, ops: [
    { kind: 'stitch', stitch: 'k2tog', times: 1 }, { kind: 'stitch', stitch: 'k', times: 3 }] }]);
});
