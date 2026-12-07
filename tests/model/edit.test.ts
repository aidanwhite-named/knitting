import {
  addPart, addRound, appendStitch, deletePart, deleteRound, deleteYarn, groupRepeat, removeLastOp,
  renamePart, setJoinMode, setMeta, setRoundYarn, setStart, upsertYarn,
} from '../../src/model/edit';
import { newPattern, type Pattern } from '../../src/model/types';

function base(): { p: Pattern; partId: string } {
  const p = newPattern('crochet');
  return { p, partId: p.parts[0].id };
}
const rounds = (p: Pattern) => p.parts[0].rounds;

test('appendMerges', () => {
  let { p, partId } = base();
  p = addRound(p, partId);
  const rid = rounds(p)[0].id;
  p = appendStitch(p, partId, rid, 'sc');
  p = appendStitch(p, partId, rid, 'sc');
  expect(rounds(p)[0].ops).toEqual([{ kind: 'stitch', stitch: 'sc', times: 2 }]);
  p = appendStitch(p, partId, rid, 'inc');
  expect(rounds(p)[0].ops).toHaveLength(2);
});

test('reducers do not mutate input', () => {
  const { p, partId } = base();
  const before = JSON.stringify(p);
  addRound(p, partId);
  expect(JSON.stringify(p)).toBe(before);
});

test('groupRepeatWraps', () => {
  let { p, partId } = base();
  p = addRound(p, partId);
  const rid = rounds(p)[0].id;
  p = appendStitch(p, partId, rid, 'sc');
  p = appendStitch(p, partId, rid, 'inc');
  p = groupRepeat(p, partId, rid, 0, 1, 6);
  expect(rounds(p)[0].ops).toEqual([{ kind: 'repeat', times: 6, ops: [
    { kind: 'stitch', stitch: 'sc', times: 1 }, { kind: 'stitch', stitch: 'inc', times: 1 }] }]);
});

test('removeLastOp decrements then removes', () => {
  let { p, partId } = base();
  p = addRound(p, partId);
  const rid = rounds(p)[0].id;
  p = appendStitch(p, partId, rid, 'sc');
  p = appendStitch(p, partId, rid, 'sc');
  p = removeLastOp(p, partId, rid);
  expect(rounds(p)[0].ops).toEqual([{ kind: 'stitch', stitch: 'sc', times: 1 }]);
  p = removeLastOp(p, partId, rid);
  expect(rounds(p)[0].ops).toEqual([]);
});

test('addRound inserts after and copies yarn; deleteRound removes', () => {
  let { p, partId } = base();
  const ya = p.yarns[0].id;
  p = addRound(p, partId);
  const r1 = rounds(p)[0].id;
  p = setRoundYarn(p, partId, r1, ya);
  p = addRound(p, partId);
  expect(rounds(p)[1].yarnId).toBe(ya);
  p = addRound(p, partId, r1);
  expect(rounds(p)).toHaveLength(3);
  expect(rounds(p)[0].id).toBe(r1);
  p = deleteRound(p, partId, r1);
  expect(rounds(p)).toHaveLength(2);
});

test('deleteYarnClearsRefs', () => {
  let { p, partId } = base();
  p = upsertYarn(p, { id: 'yb', label: 'B', name: '흰색', colorHex: '#ffffff' });
  p = addRound(p, partId);
  p = setRoundYarn(p, partId, rounds(p)[0].id, 'yb');
  p = deleteYarn(p, 'yb');
  expect(p.yarns.map((y) => y.id)).not.toContain('yb');
  expect(rounds(p)[0].yarnId).toBeUndefined();
});

test('upsertYarn updates in place', () => {
  let { p } = base();
  const y = { ...p.yarns[0], name: '코튼' };
  p = upsertYarn(p, y);
  expect(p.yarns).toHaveLength(1);
  expect(p.yarns[0].name).toBe('코튼');
});

test('parts and meta', () => {
  let { p, partId } = base();
  p = addPart(p, '몸통');
  expect(p.parts.map((x) => x.name)).toEqual(['파츠 1', '몸통']);
  p = renamePart(p, partId, '머리');
  p = setStart(p, partId, { type: 'chainRing', count: 5 });
  p = setJoinMode(p, partId, 'joined');
  expect(p.parts[0]).toMatchObject({ name: '머리', start: { type: 'chainRing', count: 5 }, joinMode: 'joined' });
  p = deletePart(p, partId);
  expect(p.parts.map((x) => x.name)).toEqual(['몸통']);
  p = deletePart(p, p.parts[0].id);
  expect(p.parts).toHaveLength(1); // never zero parts
  p = setMeta(p, { name: '곰', toolSize: '코바늘 4/0호' });
  expect([p.name, p.toolSize]).toEqual(['곰', '코바늘 4/0호']);
});
