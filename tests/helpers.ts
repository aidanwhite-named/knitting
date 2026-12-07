import type { Op, Part, Round, StitchId, StartSpec } from '../src/model/types';

let n = 0;
export const st = (stitch: StitchId, times = 1, mod?: 'BLO' | 'FLO'): Op =>
  mod ? { kind: 'stitch', stitch, times, mod } : { kind: 'stitch', stitch, times };
export const rep = (times: number, ...ops: Op[]): Op => ({ kind: 'repeat', ops, times });
export const round = (ops: Op[], extra: Partial<Round> = {}): Round => ({ id: `r${++n}`, ops, ...extra });
export const part = (
  rounds: Round[],
  start: StartSpec = { type: 'magicRing', count: 6 },
  joinMode: 'spiral' | 'joined' = 'spiral',
  name = '파츠 1',
): Part => ({ id: `p${++n}`, name, start, joinMode, rounds });

/** The ball used across tests: 6,12,18,18,12,6 */
export const ballPart = (): Part => part([
  round([st('sc', 6)]),
  round([st('inc', 6)]),
  round([rep(6, st('sc'), st('inc'))]),
  round([st('sc', 18)]),
  round([rep(6, st('sc'), st('dec'))]),
  round([st('dec', 6)]),
]);

export function stripIds<T>(v: T): T {
  return JSON.parse(JSON.stringify(v, (k, val) => (k === 'id' ? undefined : val)));
}

export const CANONICAL = [
  '[머리]',
  '원형코 6',
  '1단: X 6 [6]',
  '2단: V 6 [12]',
  '3단: (X, V) ×6 [18]',
  '4~8단: X 18 [18]',
  '9단: (X, A) ×6 [12] #실:B',
].join('\n');
