import { STITCHES } from '../model/stitches';
import { newId, type Pattern } from '../model/types';

const PREFIX = 'knit-editor:';
const INDEX_KEY = `${PREFIX}index`;
const patternKey = (id: string) => `${PREFIX}pattern:${id}`;

export class PatternImportError extends Error {
  constructor(detail: string) {
    super(`도안 파일을 읽을 수 없어요: ${detail}`);
    this.name = 'PatternImportError';
  }
}

function readIndex(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(INDEX_KEY) ?? '[]');
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

function writeIndex(ids: string[]): void {
  localStorage.setItem(INDEX_KEY, JSON.stringify([...new Set(ids)]));
}

export function savePattern(p: Pattern): void {
  localStorage.setItem(patternKey(p.id), JSON.stringify(p));
  const idx = readIndex();
  if (!idx.includes(p.id)) writeIndex([...idx, p.id]);
}

export function loadPattern(id: string): Pattern | null {
  const raw = localStorage.getItem(patternKey(id));
  if (raw === null) return null;
  try {
    return validate(JSON.parse(raw));
  } catch {
    return null;
  }
}

export function listPatterns(): { id: string; name: string; updatedAt: number }[] {
  return readIndex()
    .map((id) => loadPattern(id))
    .filter((p): p is Pattern => p !== null)
    .map((p) => ({ id: p.id, name: p.name, updatedAt: p.updatedAt }))
    .sort((a, b) => b.updatedAt - a.updatedAt);
}

export function deletePattern(id: string): void {
  localStorage.removeItem(patternKey(id));
  writeIndex(readIndex().filter((x) => x !== id));
}

export function exportJson(p: Pattern): string {
  return JSON.stringify(p, null, 2);
}

export function importJson(text: string): Pattern {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new PatternImportError('JSON 형식이 아니에요');
  }
  const p = validate(data);
  return { ...p, id: newId(), updatedAt: Date.now() };
}

function isObj(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

/** Shape check for stored/imported patterns; throws PatternImportError on anything unusable. */
function validate(data: unknown): Pattern {
  if (!isObj(data)) throw new PatternImportError('도안 데이터가 아니에요');
  if (data.version !== 1) throw new PatternImportError('지원하지 않는 버전이에요');
  if (typeof data.name !== 'string' || (data.craft !== 'crochet' && data.craft !== 'knit')) {
    throw new PatternImportError('도안 이름이나 종류가 없어요');
  }
  if (!isObj(data.gauge) || typeof data.gauge.stitchesPer10cm !== 'number' || typeof data.gauge.rowsPer10cm !== 'number') {
    throw new PatternImportError('게이지 정보가 없어요');
  }
  if (!Array.isArray(data.parts) || !Array.isArray(data.yarns)) {
    throw new PatternImportError('파츠나 실 목록이 없어요');
  }
  if (data.parts.length === 0) throw new PatternImportError('파츠가 하나도 없어요');
  for (const part of data.parts) {
    if (!isObj(part) || typeof part.id !== 'string' || !Array.isArray(part.rounds) || !isObj(part.start)
      || !['magicRing', 'chainRing', 'castOn'].includes(part.start.type as string)) {
      throw new PatternImportError('파츠 정보가 올바르지 않아요');
    }
    for (const round of part.rounds) {
      if (!isObj(round) || typeof round.id !== 'string' || !validOps(round.ops)) {
        throw new PatternImportError('단 정보가 올바르지 않아요');
      }
    }
  }
  for (const y of data.yarns) {
    if (!isObj(y) || typeof y.id !== 'string' || typeof y.label !== 'string') {
      throw new PatternImportError('실 목록이 올바르지 않아요');
    }
  }
  return data as unknown as Pattern;
}

function validOps(ops: unknown): boolean {
  if (!Array.isArray(ops)) return false;
  return ops.every((op) => {
    if (!isObj(op) || typeof op.times !== 'number' || !Number.isFinite(op.times) || op.times < 0) return false;
    if (op.kind === 'stitch') return typeof op.stitch === 'string' && Object.hasOwn(STITCHES, op.stitch);
    if (op.kind === 'repeat') return validOps(op.ops);
    return false;
  });
}
