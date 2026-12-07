import { computeProfile } from '../../src/sim/profile';
import { ballPart, part, round, st } from '../helpers';

test('cylinder', () => {
  const p = part(Array.from({ length: 10 }, () => round([st('k', 20)])), { type: 'castOn', count: 20 });
  const prof = computeProfile(p, 'knit', { stitchesPer10cm: 20, rowsPer10cm: 20 });
  expect(prof.points).toHaveLength(11);
  for (const pt of prof.points) expect(pt.r).toBeCloseTo(1.5915, 3);
  expect(prof.heightCm).toBeCloseTo(5.0, 6);
  expect(prof.warnings).toEqual([]);
});

test('ballClosesAtTop', () => {
  const prof = computeProfile(ballPart(), 'crochet', { stitchesPer10cm: 20, rowsPer10cm: 22 });
  expect(prof.points[0]).toEqual({ r: 0, z: 0, roundIndex: 0 });
  expect(prof.points[1].r).toBeCloseTo(0.477, 3);
  expect(prof.points.at(-1)!.r).toBeCloseTo(0.477, 3);
  for (let i = 1; i < prof.points.length; i++) expect(prof.points[i].z).toBeGreaterThanOrEqual(prof.points[i - 1].z);
  expect(prof.heightCm).toBeGreaterThan(0.4);
  expect(prof.maxDiameterCm).toBeCloseTo((2 * 18 * 0.5) / (2 * Math.PI), 6);
  expect(prof.warnings).toEqual([]);
});

test('flatWarning', () => {
  const p = part([round([st('sc', 6)]), round([st('inc', 6)])]);
  const prof = computeProfile(p, 'crochet', { stitchesPer10cm: 20, rowsPer10cm: 100 });
  expect(prof.warnings).toEqual(['2단: 늘림이 급해서 물결이 생길 수 있어요']);
  expect(prof.points[2].z).toBe(prof.points[1].z);
});

test('round 1 from a ring never warns', () => {
  const p = part([round([st('sc', 12)])]);
  expect(computeProfile(p, 'crochet', { stitchesPer10cm: 20, rowsPer10cm: 100 }).warnings).toEqual([]);
});

test('taller stitches raise the round', () => {
  const g = { stitchesPer10cm: 20, rowsPer10cm: 20 };
  const sc = computeProfile(part([round([st('sc', 6)]), round([st('sc', 6)])]), 'crochet', g);
  const dc = computeProfile(part([round([st('sc', 6)]), round([st('dc', 6)])]), 'crochet', g);
  expect(dc.heightCm - dc.points[1].z).toBeCloseTo(2 * (sc.heightCm - sc.points[1].z), 6);
});

test('emptyPart', () => {
  const prof = computeProfile(part([]), 'crochet', { stitchesPer10cm: 20, rowsPer10cm: 22 });
  expect(prof.points).toHaveLength(1);
  expect(prof.heightCm).toBe(0);
  expect(prof.maxDiameterCm).toBe(0);
});
