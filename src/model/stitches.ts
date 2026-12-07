import type { Craft, StitchId } from './types';

export interface StitchDef {
  id: StitchId;
  craft: Craft;
  name: string;
  symbol: string;
  aliases: string[];
  consumes: number;
  produces: number;
  height: number;
}

export const JOINED_NOTE = '맺음형: 단 시작의 기둥 사슬과 끝의 맺음 빼뜨기는 코 수에 세지 않아요';

function def(
  id: StitchId, craft: Craft, name: string, symbol: string, aliases: string[],
  consumes: number, produces: number, height: number,
): StitchDef {
  return { id, craft, name, symbol, aliases, consumes, produces, height };
}

export const STITCHES: Record<StitchId, StitchDef> = {
  ch: def('ch', 'crochet', '사슬뜨기', '○', ['○', '사슬', '사슬뜨기', '사', 'ch'], 0, 1, 0.5),
  slst: def('slst', 'crochet', '빼뜨기', '●', ['●', '빼뜨기', '빼', 'sl st', 'slst', 'ss'], 1, 1, 0.3),
  sc: def('sc', 'crochet', '짧은뜨기', 'X', ['X', '짧은뜨기', '짧', 'sc'], 1, 1, 1),
  hdc: def('hdc', 'crochet', '긴뜨기', 'T', ['T', '긴뜨기', '긴', 'hdc'], 1, 1, 1.5),
  dc: def('dc', 'crochet', '한길긴뜨기', '장', ['장', '한길긴뜨기', '한길', 'T̄', '₸', 'dc'], 1, 1, 2),
  tr: def('tr', 'crochet', '두길긴뜨기', '장장', ['장장', '두길긴뜨기', '두길', 'tr'], 1, 1, 3),
  inc: def('inc', 'crochet', '짧은뜨기 늘려뜨기', 'V',
    ['V', '늘림', '늘', '늘려뜨기', '짧은뜨기 늘려뜨기', 'inc'], 1, 2, 1),
  dec: def('dec', 'crochet', '짧은뜨기 2코 모아뜨기', 'A',
    ['A', '줄임', '줄', '모아뜨기', '짧은뜨기 2코 모아뜨기', 'dec', 'sc2tog'], 2, 1, 1),
  invdec: def('invdec', 'crochet', '투명줄임', 'Â', ['Â', '투명줄임', '투줄', 'invdec'], 2, 1, 1),
  k: def('k', 'knit', '겉뜨기', 'ㅣ', ['겉', 'ㅣ', '겉뜨기', 'k'], 1, 1, 1),
  p: def('p', 'knit', '안뜨기', 'ㅡ', ['안', 'ㅡ', '안뜨기', 'p'], 1, 1, 1),
  m1r: def('m1r', 'knit', '오른코 늘리기', 'M1R', ['오른늘림', 'M1R', '오른코 늘리기', 'm1r'], 0, 1, 1),
  m1l: def('m1l', 'knit', '왼코 늘리기', 'M1L', ['왼늘림', 'M1L', '왼코 늘리기', 'm1l'], 0, 1, 1),
  kfb: def('kfb', 'knit', '앞뒤 늘리기', 'KFB', ['앞뒤늘림', 'KFB', '앞뒤 늘리기', 'kfb'], 1, 2, 1),
  k2tog: def('k2tog', 'knit', '왼코 겹치기', '⋌', ['왼겹', '⋌', '왼코 겹치기', 'k2tog'], 2, 1, 1),
  ssk: def('ssk', 'knit', '오른코 겹치기', '⋋', ['오겹', '⋋', '오른코 겹치기', 'ssk'], 2, 1, 1),
  yo: def('yo', 'knit', '바늘비우기', '○', ['걸기코', '○', '바늘비우기', 'yo'], 0, 1, 1),
};

export function stitchesFor(craft: Craft): StitchDef[] {
  return Object.values(STITCHES).filter((s) => s.craft === craft);
}

function key(s: string): string {
  return s.trim().toLowerCase();
}

export function findStitch(token: string, craft: Craft): StitchDef | undefined {
  const k = key(token);
  if (!k) return undefined;
  return stitchesFor(craft).find((s) => s.aliases.some((a) => key(a) === k));
}

/** Canonical token used when formatting text: the first alias. */
export function textToken(id: StitchId): string {
  return STITCHES[id].aliases[0];
}

/** All aliases for a craft, longest first — used by the parser for longest-match tokenizing. */
export function aliasesByLength(craft: Craft): { alias: string; stitch: StitchDef }[] {
  return stitchesFor(craft)
    .flatMap((s) => s.aliases.map((alias) => ({ alias, stitch: s })))
    .sort((a, b) => b.alias.length - a.alias.length);
}
