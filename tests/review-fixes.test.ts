import { vi } from 'vitest';
import { countPart } from '../src/model/counts';
import { formatPattern } from '../src/text/format';
import { parsePattern } from '../src/text/parse';
import { importJson, PatternImportError, savePattern, loadPattern, listPatterns } from '../src/store/storage';
import { newPattern, type Yarn } from '../src/model/types';
import { createStore } from '../src/ui/state';
import { mountClickEditor } from '../src/ui/clickEditor';
import { applyText } from '../src/ui/textSync';
import { printIssues } from '../src/print/printIssues';
import { bootPattern } from '../src/ui/boot';
import { part, round, st } from './helpers';

const yarns: Yarn[] = [{ id: 'ya', label: 'A', name: '분홍', colorHex: '#f00' }, { id: 'yw', label: 'B', name: '흰색', colorHex: '#fff' }];
const parse = (t: string, craft: 'crochet' | 'knit' = 'crochet') => parsePattern(t, craft, yarns);

// C1
test('joined mode drops the whole leading chain op', () => {
  const r = parse('원형코\n맺음형\n1단: 사슬 3, 장 11, 빼 1 [11]\n2단: 사슬 3, 장 11, 빼 [11]');
  expect(r.errors).toEqual([]);
  const c = countPart(r.parts[0], 'crochet');
  expect(c.map((x) => x.produced)).toEqual([11, 11]);
  expect(c.flatMap((x) => x.warnings)).toEqual([]);
});

// C2
test('formatter keeps the declared [N] so the mismatch warning survives', () => {
  const p = newPattern('crochet');
  p.parts = [part([round([st('sc', 6)]), round([st('sc', 5), st('inc')], { expectedCount: 12 })], { type: 'magicRing', count: 6 }, 'spiral', '파츠 1')];
  const text = formatPattern(p);
  expect(text).toContain('2단: X 5, V [12]');
  const back = parse(text);
  expect(countPart(back.parts[0], 'crochet')[1].warnings).toContain('표시된 코 수 [12]와 계산 결과 7코가 달라요');
});

// C3
test('import rejects structurally broken patterns', () => {
  const good = JSON.parse(JSON.stringify(newPattern('crochet')));
  const bad = [
    { ...good, parts: [] },
    { ...good, parts: [{ ...good.parts[0], rounds: [{ id: 'r', ops: [{ kind: 'stitch', stitch: 'zzz', times: 1 }] }] }] },
    { ...good, parts: [{ ...good.parts[0], rounds: [{ id: 'r' }] }] },
    { ...good, parts: [{ ...good.parts[0], start: { type: 'oval' } }] },
    { ...good, parts: [{ ...good.parts[0], rounds: [{ id: 'r', ops: [{ kind: 'stitch', stitch: 'sc', times: 'x' }] }] }] },
    { ...good, parts: [{ ...good.parts[0], rounds: [{ id: 'r', ops: [{ kind: 'repeat', times: 2, ops: [{ kind: 'stitch', stitch: 'nope', times: 1 }] }] }] }] },
  ];
  for (const b of bad) expect(() => importJson(JSON.stringify(b)), JSON.stringify(b).slice(0, 80)).toThrow(PatternImportError);
  expect(importJson(JSON.stringify(good)).name).toBe('새 도안');
});

test('startup falls back to a new pattern when the newest stored pattern is broken', () => {
  localStorage.clear();
  const ok = newPattern('crochet'); ok.updatedAt = 1; ok.name = '정상';
  savePattern(ok);
  const broken = { ...JSON.parse(JSON.stringify(ok)), id: 'broken', parts: [], updatedAt: 99 };
  localStorage.setItem('knit-editor:pattern:broken', JSON.stringify(broken));
  localStorage.setItem('knit-editor:index', JSON.stringify([ok.id, 'broken']));
  expect(loadPattern('broken')).toBeNull();
  expect(listPatterns().map((x) => x.id)).toEqual([ok.id]);
  expect(bootPattern().name).toBe('정상');
});

// I4
test('lowercase x after a stitch is a multiplier', () => {
  for (const [line, stitch] of [['2단: 늘x6', 'inc'], ['R2: inc x6', 'inc'], ['2단: V x 6', 'inc'], ['2단: X x6', 'sc']] as const) {
    const r = parse(`원형코 6\n1단: X 6\n${line}`);
    expect(r.errors, line).toEqual([]);
    expect(r.parts[0].rounds[1].ops, line).toEqual([{ kind: 'stitch', stitch, times: 6 }]);
  }
  expect(parse('1단: x6').parts[0].rounds[0].ops).toEqual([{ kind: 'stitch', stitch: 'sc', times: 6 }]);
  expect(parse('1단: V X 6').parts[0].rounds[0].ops).toEqual([
    { kind: 'stitch', stitch: 'inc', times: 1 }, { kind: 'stitch', stitch: 'sc', times: 6 }]);
});

// I5
test('yarn tag matches name too, and an unknown yarn keeps the round', () => {
  const r = parse('원형코 6\n1단: X 6 #색:흰색');
  expect(r.errors).toEqual([]);
  expect(r.parts[0].rounds[0].yarnId).toBe('yw');
  const u = parse('원형코 6\n1단: X 6 #실:Z\n2단: V 6');
  expect(u.parts[0].rounds).toHaveLength(2);
  expect(u.parts[0].rounds[0].yarnId).toBeUndefined();
  expect(u.errors).toEqual([{ line: 2, message: '실 Z를 실 목록에서 찾을 수 없어요' }]);
});

// I6
test('plain (N) at the end is the expected count', () => {
  for (const line of ['2단: V 6 (12)', 'Rnd 2: inc 6 (12)']) {
    const r = parse(`원형코 6\n1단: X 6\n${line}`);
    expect(r.errors, line).toEqual([]);
    expect(r.parts[0].rounds[1].expectedCount).toBe(12);
  }
});

// I7
test('first palette click with no selection creates and selects one round', () => {
  localStorage.clear();
  const store = createStore(newPattern('crochet'), false);
  const el = document.createElement('div');
  document.body.replaceChildren(el);
  mountClickEditor(el, store);
  for (let i = 0; i < 3; i++) (el.querySelector('button[data-stitch="sc"]') as HTMLElement).click();
  const rounds = store.get().pattern.parts[0].rounds;
  expect(rounds).toHaveLength(1);
  expect(rounds[0].ops).toEqual([{ kind: 'stitch', stitch: 'sc', times: 3 }]);
  expect(store.get().roundId).toBe(rounds[0].id);
});

// I8
test('printIssues counts count warnings and text errors', () => {
  const p = newPattern('crochet');
  expect(printIssues(applyText(p, '원형코 6\n1단: X 6\n2단: V 6').pattern)).toBe(0);
  expect(printIssues(applyText(p, '원형코 6\n1단: X 6\n2단: X 4').pattern)).toBe(1);
  expect(printIssues(applyText(p, '원형코 6\n1단: X 6\n2단: Q 6').pattern)).toBe(1);
});

// I9
test('click edit while the text has errors asks first', () => {
  localStorage.clear();
  const store = createStore(newPattern('crochet'), false);
  store.commit(applyText(store.get().pattern, '원형코 6\n1단: X 6\n2단: Q 6').pattern, { keepSource: true });
  const el = document.createElement('div');
  document.body.replaceChildren(el);
  mountClickEditor(el, store);
  store.set({ roundId: store.get().pattern.parts[0].rounds[0].id });
  const confirmSpy = vi.fn().mockReturnValue(false);
  vi.stubGlobal('confirm', confirmSpy);
  window.confirm = confirmSpy;
  (el.querySelector('button[data-stitch="sc"]') as HTMLElement).click();
  expect(confirmSpy).toHaveBeenCalledOnce();
  expect(confirmSpy.mock.calls[0][0]).toContain('오류가 있는 줄');
  expect(store.get().pattern.sourceText).toContain('Q 6');
  confirmSpy.mockReturnValue(true);
  (el.querySelector('button[data-stitch="sc"]') as HTMLElement).click();
  expect(store.get().pattern.parts[0].rounds[0].ops).toEqual([{ kind: 'stitch', stitch: 'sc', times: 7 }]);
  vi.unstubAllGlobals();
});

// 10, 12
test('3단~5단 ranges, ₸ glyph and "뒤 X" spacing', () => {
  const r = parse('원형코 6\n1단: X 6\n2단: V 6\n3단~5단: X 12');
  expect(r.errors).toEqual([]);
  expect(r.parts[0].rounds).toHaveLength(5);
  expect(parse('1단: ₸ 6').parts[0].rounds[0].ops).toEqual([{ kind: 'stitch', stitch: 'dc', times: 6 }]);
  expect(parse('1단: 뒤 X 6').parts[0].rounds[0].ops).toEqual([{ kind: 'stitch', stitch: 'sc', times: 6, mod: 'BLO' }]);
  expect(parse('코잡기 20\n1단: 앞뒤늘림 20', 'knit').parts[0].rounds[0].ops).toEqual([{ kind: 'stitch', stitch: 'kfb', times: 20 }]);
});

// 11
test('magic ring count is compared with round 1', () => {
  const c = countPart(part([round([st('sc', 5)])], { type: 'magicRing', count: 6 }), 'crochet');
  expect(c[0].warnings).toEqual(['원형코 6코인데 1단은 5코예요']);
  expect(countPart(part([round([st('sc', 6)])], { type: 'magicRing', count: 6 }), 'crochet')[0].warnings).toEqual([]);
  expect(countPart(part([round([st('dc', 12)])], { type: 'chainRing', count: 5 }), 'crochet')[0].warnings).toEqual([]);
});
