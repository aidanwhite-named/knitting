import {
  deletePattern, exportJson, importJson, listPatterns, loadPattern, PatternImportError, savePattern,
} from '../../src/store/storage';
import { newPattern } from '../../src/model/types';

beforeEach(() => localStorage.clear());

test('saveLoadRoundTrip', () => {
  const p = newPattern('crochet');
  p.name = '곰돌이';
  savePattern(p);
  expect(loadPattern(p.id)).toEqual(p);
  expect(listPatterns().map((x) => x.name)).toEqual(['곰돌이']);
});

test('listSkipsCorrupt', () => {
  const good = newPattern('crochet');
  savePattern(good);
  localStorage.setItem('knit-editor:pattern:bad', '{oops');
  localStorage.setItem('knit-editor:index', JSON.stringify([good.id, 'bad']));
  expect(listPatterns().map((x) => x.id)).toEqual([good.id]);
  expect(loadPattern('bad')).toBeNull();
});

test('list survives a corrupt index', () => {
  localStorage.setItem('knit-editor:index', 'nope');
  expect(listPatterns()).toEqual([]);
  savePattern(newPattern('knit'));
  expect(listPatterns()).toHaveLength(1);
});

test('newest first', () => {
  const a = newPattern('crochet'); a.updatedAt = 1; a.name = 'a';
  const b = newPattern('crochet'); b.updatedAt = 2; b.name = 'b';
  savePattern(a); savePattern(b);
  expect(listPatterns().map((x) => x.name)).toEqual(['b', 'a']);
});

test('delete', () => {
  const p = newPattern('crochet');
  savePattern(p);
  deletePattern(p.id);
  expect(loadPattern(p.id)).toBeNull();
  expect(listPatterns()).toEqual([]);
});

test('importRejectsGarbage', () => {
  for (const t of ['hello', '{"version":2}', '{"version":1}', '[]']) {
    expect(() => importJson(t), t).toThrow(PatternImportError);
    try { importJson(t); } catch (e) { expect((e as Error).message.startsWith('도안 파일을 읽을 수 없어요')).toBe(true); }
  }
});

test('importAssignsNewId', () => {
  const p = newPattern('crochet');
  const q = importJson(exportJson(p));
  expect(q.id).not.toBe(p.id);
  expect({ ...q, id: p.id, updatedAt: p.updatedAt }).toEqual(p);
});
