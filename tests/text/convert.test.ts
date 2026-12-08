import { convertPattern, detectCraft } from '../../src/text/convert';
import { parsePattern } from '../../src/text/parse';
import { countPart } from '../../src/model/counts';
import { CANONICAL } from '../helpers';

function counts(raw: string, craft?: 'crochet' | 'knit') {
  const r = convertPattern(raw, craft);
  const parsed = parsePattern(r.text, r.craft, []);
  expect(parsed.errors, r.text).toEqual([]);
  return { r, parsed, counts: parsed.parts.map((p) => countPart(p, r.craft).map((c) => c.produced)) };
}

const lines = (...l: string[]) => l.join('\n');

test('usTerms', () => {
  const { counts: c, parsed, r } = counts(lines(
    'Rnd 1: 6 sc in magic ring (6)',
    'Rnd 2: inc in each st around (12)',
    'Rnd 3: *sc, inc; rep from * around (18)',
    'Rnd 4: [sc 2, inc] x 6 (24)',
    'Rnds 5-8: sc around (24)',
    'Rnd 9: (sc 2, dec) x6 (18)',
  ));
  expect(c[0]).toEqual([6, 12, 18, 24, 24, 24, 24, 24, 18]);
  expect(parsed.parts[0].start).toEqual({ type: 'magicRing', count: 6 });
  expect(r.warnCount).toBe(0);
  expect(r.roundCount).toBe(9);
});

test('koreanBlog', () => {
  const { counts: c, r } = counts(lines(
    '1단 : 매직링에 짧은뜨기 6코 = 6코',
    '2단: 늘려뜨기 6번 (12)',
    '3단) 짧1 늘1 (18)',
    '4~6단 : 무늬없이 (18)',
  ));
  expect(c[0]).toEqual([6, 12, 18, 18, 18, 18]);
  expect(r.warnCount).toBe(0);
});

test('ukTerms', () => {
  const { parsed } = counts(lines('Written in UK terms', 'R1: 6 dc in MR (6)', 'R2: 2 dc in each st (12)'));
  expect(parsed.parts[0].rounds[0].ops).toEqual([{ kind: 'stitch', stitch: 'sc', times: 6 }]);
  expect(parsed.parts[0].rounds[1].ops).toEqual([{ kind: 'stitch', stitch: 'inc', times: 6 }]);
});

test('japanese', () => {
  const { counts: c } = counts(lines('1段: 輪の作り目に細編み6目 (6)', '2段: 増し目 6 (12)', '3段: (細編み1, 増し目1) ×6 (18)'));
  expect(c[0]).toEqual([6, 12, 18]);
});

test('ambiguityByCount', () => {
  const { r } = counts(lines('Rnd 1: 6 sc in MR (6)', 'Rnd 2: inc x6 (12)', 'Rnd 3: sc, inc x6 (18)'));
  expect(r.text).toContain('3단: (X, V) ×6 [18]');
});

test('countOnlyFallback', () => {
  const { counts: c, r } = counts(lines('Rnd 1: 6 sc in MR (6)', 'Rnd 2: inc around (12)', 'Rnd 3: (18)', 'Rnd 4: (24)', 'Rnd 5: 18코'));
  expect(c[0]).toEqual([6, 12, 18, 24, 18]);
  expect(r.lines.find((l) => l.source.startsWith('Rnd 4'))!.status).toBe('warn');
});

test('proseBecomesMemo', () => {
  const { r, parsed } = counts(lines('Rnd 1: 6 sc in MR (6)', 'Rnd 2: inc around (12)', 'Stuff firmly.', 'Rnd 3: dec around (6)', 'Fasten off and leave a long tail.'));
  expect(parsed.parts[0].rounds[1].note).toBe('Stuff firmly.');
  expect(parsed.parts[0].rounds[2].note).toBe('Fasten off and leave a long tail.');
  expect(r.lines.find((l) => l.source === 'Stuff firmly.')!.status).toBe('info');
});

test('partsAndTitle', () => {
  const { r, parsed, counts: c } = counts(lines(
    'Bunny Amigurumi',
    'Materials: DK yarn, 3.5mm hook',
    '',
    'Head',
    'Rnd 1: 6 sc in MR (6)',
    'Rnd 2: inc around (12)',
    '',
    'Arms (make 2)',
    'Rnd 1: 5 sc in MR (5)',
    'Rnds 2-4: sc around (5)',
  ));
  expect(r.title).toBe('Bunny Amigurumi');
  expect(r.notes).toContain('Materials: DK yarn, 3.5mm hook');
  expect(parsed.parts.map((p) => p.name)).toEqual(['Head', 'Arms (make 2)']);
  expect(c).toEqual([[6, 12], [5, 5, 5, 5]]);
  expect(r.partCount).toBe(2);
});

test('restartAtOneMakesNewPart', () => {
  const { parsed } = counts(lines('Rnd 1: 6 sc in MR (6)', 'Rnd 2: inc around (12)', 'Rnd 1: 6 sc in MR (6)'));
  expect(parsed.parts).toHaveLength(2);
});

test('bracketHeaders', () => {
  const { parsed } = counts(lines('【몸통】', '1단: 짧6 (6)', '■ 팔 (2개)', '1단: 짧5 (5)'));
  expect(parsed.parts.map((p) => p.name)).toEqual(['몸통', '팔 (2개)']);
});

test('joinedRounds', () => {
  const { parsed, counts: c } = counts(lines(
    'Rnd 1: ch 1, 6 sc in magic ring, join with sl st to first sc (6)',
    'Rnd 2: ch 1, 2 sc in each st around, join with sl st to first sc (12)',
  ));
  expect(parsed.parts[0].joinMode).toBe('joined');
  expect(c[0]).toEqual([6, 12]);
});

test('blo', () => {
  const { parsed } = counts(lines('Rnd 1: 6 sc in MR (6)', 'Rnd 2: inc around (12)', 'Rnd 3: sc in BLO around (12)', 'Rnd 4: 뒷고리 짧은뜨기 12코 (12)'));
  expect(parsed.parts[0].rounds[2].ops).toEqual([{ kind: 'stitch', stitch: 'sc', times: 12, mod: 'BLO' }]);
  expect(parsed.parts[0].rounds[3].ops).toEqual([{ kind: 'stitch', stitch: 'sc', times: 12, mod: 'BLO' }]);
});

test('starRepeatMoreTimes', () => {
  const { counts: c } = counts(lines('Rnd 1: 6 sc in MR (6)', 'Rnd 2: inc around (12)', 'Rnd 3: *sc in next st, 2 sc in next st; repeat from * 5 more times (18)'));
  expect(c[0]).toEqual([6, 12, 18]);
});

test('repeatTimesWords', () => {
  const { counts: c, r } = counts(lines('Rnd 1: 6 sc in MR (6)', 'Rnd 2: inc around (12)', 'Rnd 3: (sc 1, inc 1) repeat 6 times (18)', 'Rnd 4: (짧2, 늘1)을 6회 반복 (24)'));
  expect(c[0]).toEqual([6, 12, 18, 24]);
  expect(r.lines.flatMap((l) => l.messages).join()).not.toContain('⟪');
});

test('knit', () => {
  expect(detectCraft('CO 24\nRnd 1: k2, p2 around')).toBe('knit');
  const { counts: c, r, parsed } = counts(lines('Cast on 24 sts', 'Rnd 1: k2, p2 around', 'Rnd 2: (k4, k2tog) x4 (20)'));
  expect(r.craft).toBe('knit');
  expect(parsed.parts[0].start).toEqual({ type: 'castOn', count: 24 });
  expect(c[0]).toEqual([24, 20]);
});

test('ocrDigits', () => {
  const { counts: c, r } = counts(lines('Rnd 1: 6 sc in MR (6)', 'Rnd 2: inc around (l2)', 'Rnd 3:(sc, inc) x 6 (l8)'));
  expect(c[0]).toEqual([6, 12, 18]);
  expect(r.warnCount).toBe(0);
});

test('ocrKoAsTwo', () => {
  const { counts: c, r } = counts(lines('1단 : 매직링에짧은뜨기 62 (6)', '2단 : 늘려뜨기 6번 (12)', '3단 : 짧은뜨기 12코 (12)'));
  expect(c[0]).toEqual([6, 12, 12]);
  expect(r.lines[0].messages.join()).toContain("'62'를 6코로");
  expect(r.lines[2].messages).toEqual([]); // a real 12 stays 12
});

test('aroundOnFirstRound', () => {
  const { counts: c } = counts('Rnd 1: sc around (6)');
  expect(c[0]).toEqual([6]);
});

test('unknownLine', () => {
  const { r } = counts(lines('Rnd 1: 6 sc in MR (6)', 'Rnd 2: frobnicate wildly'));
  const l = r.lines.find((x) => x.source.startsWith('Rnd 2'))!;
  expect(l.status).toBe('warn');
  expect(l.output).toBeUndefined();
  expect(r.text).toContain('// Rnd 2: frobnicate wildly');
});

test('chainStart', () => {
  const { counts: c } = counts('Rnd 1: ch 2, 6 sc in 2nd ch from hook (6)');
  expect(c[0]).toEqual([6]);
});

test('roundTripsCanonical', () => {
  const { counts: c, parsed } = counts(CANONICAL.replace(' #실:B', ''));
  expect(parsed.parts[0].name).toBe('머리');
  expect(c[0]).toEqual([6, 12, 18, 18, 18, 18, 18, 18, 12]);
});

test('emptyInput', () => {
  const r = convertPattern('   \n');
  expect(r.roundCount).toBe(0);
  expect(r.lines).toEqual([]);
});

test('numberedMaterialsAreProse', () => {
  const { r, parsed } = counts(lines('MATERIALS', '1. Worsted weight yarn', '2. 4mm hook', 'BODY', 'R1: MR 6 [6]', 'R2: 2sc in each st [12]'));
  expect(parsed.parts.map((p) => p.name)).toEqual(['BODY']);
  expect(r.notes).toContain('2. 4mm hook');
  expect(r.warnCount).toBe(0);
});

test('tallStitchIncreaseApproximated', () => {
  const { r, counts: c, parsed } = counts(lines(
    'Rnd 1: Ch 2, work 8 hdc in 2nd ch from hook, join (8)',
    'Rnd 2: Ch 1, 2 hdc in each st around, join with sl st (16)',
  ));
  expect(parsed.parts[0].joinMode).toBe('joined');
  expect(c[0]).toEqual([8, 16]);
  expect(r.lines[1].messages.join()).toContain('짧은뜨기 늘림(V)');
  expect(r.lines.flatMap((l) => l.messages).join()).not.toContain('⟪');
});

test('japaneseVerbsIgnored', () => {
  const { r } = counts(lines('1段目：わの作り目に細編み6目編み入れる（6目）', '2段目：増し目を6回（12目）', '3～5段目：増減なし（12目）'));
  expect(r.lines.every((l) => l.messages.length === 0)).toBe(true);
});
