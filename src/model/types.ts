export type Craft = 'crochet' | 'knit';

export type StitchId =
  | 'ch' | 'slst' | 'sc' | 'hdc' | 'dc' | 'tr' | 'inc' | 'dec' | 'invdec'
  | 'k' | 'p' | 'm1r' | 'm1l' | 'kfb' | 'k2tog' | 'ssk' | 'yo';

export interface Gauge { stitchesPer10cm: number; rowsPer10cm: number }

export interface Yarn {
  id: string;
  label: string;
  name: string;
  colorHex: string;
  weight?: string;
  amount?: string;
}

export interface StartSpec { type: 'magicRing' | 'chainRing' | 'castOn'; count?: number }

export interface StitchOp { kind: 'stitch'; stitch: StitchId; times: number; mod?: 'BLO' | 'FLO' }
export interface RepeatGroup { kind: 'repeat'; ops: Op[]; times: number }
export type Op = StitchOp | RepeatGroup;

export interface Round {
  id: string;
  ops: Op[];
  yarnId?: string;
  note?: string;
  expectedCount?: number;
}

export interface Part {
  id: string;
  name: string;
  start: StartSpec;
  joinMode: 'spiral' | 'joined';
  rounds: Round[];
}

export interface Pattern {
  version: 1;
  id: string;
  name: string;
  craft: Craft;
  gauge: Gauge;
  yarns: Yarn[];
  toolSize: string;
  tools: string;
  notes: string;
  parts: Part[];
  sourceText?: string;
  updatedAt: number;
}

let fallbackCounter = 0;
export function newId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  fallbackCounter += 1;
  return `id-${Date.now().toString(36)}-${fallbackCounter}`;
}

export function newPart(craft: Craft, name: string): Part {
  return {
    id: newId(),
    name,
    start: craft === 'crochet' ? { type: 'magicRing', count: 6 } : { type: 'castOn', count: 20 },
    joinMode: 'spiral',
    rounds: [],
  };
}

export function newPattern(craft: Craft): Pattern {
  return {
    version: 1,
    id: newId(),
    name: '새 도안',
    craft,
    gauge: craft === 'knit'
      ? { stitchesPer10cm: 20, rowsPer10cm: 20 }
      : { stitchesPer10cm: 20, rowsPer10cm: 22 },
    yarns: [{ id: newId(), label: 'A', name: '', colorHex: '#e8b4b8' }],
    toolSize: '',
    tools: '',
    notes: '',
    parts: [newPart(craft, '파츠 1')],
    updatedAt: Date.now(),
  };
}
