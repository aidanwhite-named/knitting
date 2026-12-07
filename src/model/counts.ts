import { STITCHES } from './stitches';
import type { Craft, Op, Part, Round, StartSpec, StitchOp } from './types';

export interface RoundCount {
  roundIndex: number; // 1-based
  prevCount: number;
  consumed: number;
  produced: number;
  warnings: string[];
}

export function expandOps(ops: Op[]): StitchOp[] {
  const out: StitchOp[] = [];
  for (const op of ops) {
    const times = Math.max(0, Math.floor(op.times));
    if (op.kind === 'stitch') {
      for (let i = 0; i < times; i++) {
        out.push(op.mod ? { kind: 'stitch', stitch: op.stitch, times: 1, mod: op.mod }
          : { kind: 'stitch', stitch: op.stitch, times: 1 });
      }
    } else {
      const inner = expandOps(op.ops);
      for (let i = 0; i < times; i++) out.push(...inner);
    }
  }
  return out;
}

export function startCount(start: StartSpec): number {
  return start.type === 'castOn' ? Math.max(0, start.count ?? 0) : 0;
}

/** Stitches that count toward the round, honoring joined-mode exclusions. */
export function countedStitches(round: Round, joinMode: Part['joinMode']): StitchOp[] {
  const flat = expandOps(round.ops);
  if (joinMode !== 'joined') return flat;
  let from = 0;
  let to = flat.length;
  if (flat[0]?.stitch === 'ch') from = 1;
  if (to > from && flat[to - 1]?.stitch === 'slst') to -= 1;
  return flat.slice(from, to);
}

export function countPart(part: Part, _craft: Craft): RoundCount[] {
  const results: RoundCount[] = [];
  let prev = startCount(part.start);
  const isRing = part.start.type !== 'castOn';
  part.rounds.forEach((round, i) => {
    const sts = countedStitches(round, part.joinMode);
    let consumed = 0;
    let produced = 0;
    for (const s of sts) {
      consumed += STITCHES[s.stitch].consumes;
      produced += STITCHES[s.stitch].produces;
    }
    const warnings: string[] = [];
    const skipCheck = i === 0 && isRing;
    if (!skipCheck) {
      if (consumed < prev) warnings.push(`이전 단 ${prev}코 중 ${consumed}코만 사용했어요`);
      else if (consumed > prev) warnings.push(`이전 단은 ${prev}코인데 ${consumed}코를 사용했어요`);
    }
    if (round.expectedCount !== undefined && round.expectedCount !== produced) {
      warnings.push(`표시된 코 수 [${round.expectedCount}]와 계산 결과 ${produced}코가 달라요`);
    }
    results.push({ roundIndex: i + 1, prevCount: prev, consumed, produced, warnings });
    prev = produced;
  });
  return results;
}
