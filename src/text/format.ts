import { countPart } from '../model/counts';
import { textToken } from '../model/stitches';
import type { Op, Part, Pattern, Round, StartSpec } from '../model/types';

export function formatOp(op: Op): string {
  if (op.kind === 'repeat') return `(${formatOps(op.ops)}) ×${op.times}`;
  const prefix = op.mod === 'BLO' ? '뒤:' : op.mod === 'FLO' ? '앞:' : '';
  const token = prefix + textToken(op.stitch);
  return op.times === 1 ? token : `${token} ${op.times}`;
}

export function formatOps(ops: Op[]): string {
  return ops.map(formatOp).join(', ');
}

export function formatStart(start: StartSpec): string {
  const n = start.count !== undefined ? ` ${start.count}` : '';
  if (start.type === 'magicRing') return `원형코${n}`;
  if (start.type === 'chainRing') return `사슬고리${n}`;
  return `코잡기${n}`;
}

function sameRound(a: Round, b: Round): boolean {
  return a.note === undefined && b.note === undefined
    && a.yarnId === b.yarnId
    && a.expectedCount === b.expectedCount
    && JSON.stringify(a.ops) === JSON.stringify(b.ops);
}

/** Formats one part: header, start, join mode and rounds (identical runs collapsed). */
export function formatPart(part: Part, pattern: Pick<Pattern, 'craft' | 'yarns'>): string {
  const lines = [`[${part.name}]`, formatStart(part.start)];
  if (part.joinMode === 'joined') lines.push('맺음형');
  const counts = countPart(part, pattern.craft);
  let i = 0;
  while (i < part.rounds.length) {
    let j = i;
    while (j + 1 < part.rounds.length && sameRound(part.rounds[i], part.rounds[j + 1])) j++;
    const r = part.rounds[i];
    const label = i === j ? `${i + 1}단` : `${i + 1}~${j + 1}단`;
    // Keep a declared count the user wrote, so a mismatch keeps warning instead of being silently 'fixed'.
    let line = `${label}: ${formatOps(r.ops)} [${r.expectedCount ?? counts[j].produced}]`;
    const yarn = r.yarnId ? pattern.yarns.find((y) => y.id === r.yarnId) : undefined;
    if (yarn) line += ` #실:${yarn.label}`;
    if (r.note) line += ` #메모:${r.note}`;
    lines.push(line);
    i = j + 1;
  }
  return lines.join('\n');
}

export function formatPattern(p: Pattern): string {
  return p.parts.map((part) => formatPart(part, p)).join('\n\n');
}
