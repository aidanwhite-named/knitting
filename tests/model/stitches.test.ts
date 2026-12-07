import { findStitch, STITCHES, JOINED_NOTE } from '../../src/model/stitches';
import { newPattern } from '../../src/model/types';

test('findStitch resolves aliases per craft', () => {
  expect(findStitch('짧', 'crochet')?.id).toBe('sc');
  expect(findStitch('SC', 'crochet')?.id).toBe('sc');
  expect(findStitch('x', 'crochet')?.id).toBe('sc');
  expect(findStitch('○', 'crochet')?.id).toBe('ch');
  expect(findStitch('○', 'knit')?.id).toBe('yo');
  expect(findStitch('k2tog', 'crochet')).toBeUndefined();
  expect(findStitch('sl st', 'crochet')?.id).toBe('slst');
});

test('inc and dec counts', () => {
  expect([STITCHES.inc.consumes, STITCHES.inc.produces]).toEqual([1, 2]);
  expect([STITCHES.dec.consumes, STITCHES.dec.produces]).toEqual([2, 1]);
});

test('newPattern defaults', () => {
  const p = newPattern('crochet');
  expect(p.parts[0].start).toEqual({ type: 'magicRing', count: 6 });
  expect(p.parts[0].joinMode).toBe('spiral');
  expect(newPattern('knit').parts[0].start).toEqual({ type: 'castOn', count: 20 });
});

test('joined note text', () => {
  expect(JOINED_NOTE).toBe('맺음형: 단 시작의 기둥 사슬과 끝의 맺음 빼뜨기는 코 수에 세지 않아요');
});
