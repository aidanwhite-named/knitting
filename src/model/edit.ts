import {
  newId, newPart, type Op, type Part, type Pattern, type Round, type StartSpec, type StitchId, type Yarn,
} from './types';

/** All reducers are pure: they return a new Pattern and never mutate the input. */

function clone(p: Pattern): Pattern {
  return structuredClone(p);
}

function withPart(p: Pattern, partId: string, fn: (part: Part) => void): Pattern {
  const next = clone(p);
  const part = next.parts.find((x) => x.id === partId);
  if (part) fn(part);
  return next;
}

function withRound(p: Pattern, partId: string, roundId: string, fn: (round: Round) => void): Pattern {
  return withPart(p, partId, (part) => {
    const r = part.rounds.find((x) => x.id === roundId);
    if (r) fn(r);
  });
}

export function addRound(p: Pattern, partId: string, afterRoundId?: string): Pattern {
  return withPart(p, partId, (part) => {
    const idx = afterRoundId ? part.rounds.findIndex((r) => r.id === afterRoundId) : part.rounds.length - 1;
    const prev = part.rounds[idx];
    const round: Round = { id: newId(), ops: [] };
    if (prev?.yarnId) round.yarnId = prev.yarnId;
    part.rounds.splice(idx + 1, 0, round);
  });
}

export function deleteRound(p: Pattern, partId: string, roundId: string): Pattern {
  return withPart(p, partId, (part) => {
    part.rounds = part.rounds.filter((r) => r.id !== roundId);
  });
}

export function appendStitch(p: Pattern, partId: string, roundId: string, stitch: StitchId): Pattern {
  return withRound(p, partId, roundId, (r) => {
    const last = r.ops[r.ops.length - 1];
    if (last?.kind === 'stitch' && last.stitch === stitch && !last.mod) last.times += 1;
    else r.ops.push({ kind: 'stitch', stitch, times: 1 });
    delete r.expectedCount;
  });
}

export function removeLastOp(p: Pattern, partId: string, roundId: string): Pattern {
  return withRound(p, partId, roundId, (r) => {
    const last = r.ops[r.ops.length - 1];
    if (!last) return;
    if (last.kind === 'stitch' && last.times > 1) last.times -= 1;
    else r.ops.pop();
    delete r.expectedCount;
  });
}

export function groupRepeat(
  p: Pattern, partId: string, roundId: string, fromIdx: number, toIdx: number, times: number,
): Pattern {
  return withRound(p, partId, roundId, (r) => {
    const from = Math.max(0, Math.min(fromIdx, toIdx));
    const to = Math.min(r.ops.length - 1, Math.max(fromIdx, toIdx));
    if (to < from || times < 1) return;
    const inner: Op[] = r.ops.slice(from, to + 1);
    r.ops.splice(from, to - from + 1, { kind: 'repeat', ops: inner, times: Math.floor(times) });
    delete r.expectedCount;
  });
}

export function setRoundYarn(p: Pattern, partId: string, roundId: string, yarnId?: string): Pattern {
  return withRound(p, partId, roundId, (r) => {
    if (yarnId) r.yarnId = yarnId;
    else delete r.yarnId;
  });
}

export function addPart(p: Pattern, name: string): Pattern {
  const next = clone(p);
  next.parts.push(newPart(p.craft, name));
  return next;
}

export function renamePart(p: Pattern, partId: string, name: string): Pattern {
  return withPart(p, partId, (part) => { part.name = name; });
}

export function deletePart(p: Pattern, partId: string): Pattern {
  if (p.parts.length <= 1) return clone(p);
  const next = clone(p);
  next.parts = next.parts.filter((x) => x.id !== partId);
  return next;
}

export function setStart(p: Pattern, partId: string, start: StartSpec): Pattern {
  return withPart(p, partId, (part) => { part.start = { ...start }; });
}

export function setJoinMode(p: Pattern, partId: string, mode: Part['joinMode']): Pattern {
  return withPart(p, partId, (part) => { part.joinMode = mode; });
}

export function upsertYarn(p: Pattern, yarn: Yarn): Pattern {
  const next = clone(p);
  const i = next.yarns.findIndex((y) => y.id === yarn.id);
  if (i >= 0) next.yarns[i] = { ...yarn };
  else next.yarns.push({ ...yarn });
  return next;
}

export function deleteYarn(p: Pattern, yarnId: string): Pattern {
  const next = clone(p);
  next.yarns = next.yarns.filter((y) => y.id !== yarnId);
  for (const part of next.parts) {
    for (const r of part.rounds) if (r.yarnId === yarnId) delete r.yarnId;
  }
  return next;
}

export function setMeta(
  p: Pattern, patch: Partial<Pick<Pattern, 'name' | 'toolSize' | 'tools' | 'notes' | 'gauge'>>,
): Pattern {
  return { ...clone(p), ...structuredClone(patch) };
}

/** Next free yarn label: A, B, C … */
export function nextYarnLabel(p: Pattern): string {
  const used = new Set(p.yarns.map((y) => y.label));
  for (let c = 65; c < 91; c++) {
    const l = String.fromCharCode(c);
    if (!used.has(l)) return l;
  }
  return `실${p.yarns.length + 1}`;
}
