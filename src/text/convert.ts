/**
 * Lenient converter for patterns written elsewhere (blogs, books, English/UK/Japanese
 * patterns, OCR output). It turns each source line into the app's canonical text, which
 * the strict parser (parse.ts) then reads. When a phrase can be read more than one way,
 * the reading that fits the stitch counts (previous round used up, stated count matched)
 * wins. Nothing here is trusted blindly: every round line carries a status for review.
 */
import { countedStitches, expandOps } from '../model/counts';
import { STITCHES } from '../model/stitches';
import type { Craft, Op, StartSpec, StitchId } from '../model/types';
import { formatOps, formatStart } from './format';
import { normalizeText } from './normalize';

export type LineStatus = 'ok' | 'warn' | 'info' | 'skip';

export interface ConvertedLine {
  line: number;
  source: string;
  output?: string;
  status: LineStatus;
  messages: string[];
  prev?: number;
  produced?: number;
}

export interface ConvertResult {
  text: string;
  craft: Craft;
  title?: string;
  notes: string;
  lines: ConvertedLine[];
  roundCount: number;
  partCount: number;
  warnCount: number;
}

type Mod = 'BLO' | 'FLO';

// ---------------------------------------------------------------- vocabulary

interface Word { w: string; id: StitchId; cs?: boolean }

const CROCHET: [StitchId, string[]][] = [
  ['sc', ['single crochet', 'sc', '짧은뜨기', '짧은', '짧뜨', '짧', '細編み', '細編', 'こま編み']],
  ['inc', ['increase', 'inc', '늘려뜨기', '늘리기', '늘림', '짧늘', '늘', '増し目', '増目']],
  ['dec', ['decrease', 'sc2tog', 'dec', '모아뜨기', '줄이기', '줄임', '짧모', '줄', '減らし目', '減目']],
  ['invdec', ['invisible decrease', 'invisible dec', 'inv dec', 'invdec', '투명줄임', '투명 줄임', '투줄', 'Â']],
  ['hdc', ['half double crochet', 'hdc', '긴뜨기', '긴', '中長編み']],
  ['dc', ['double crochet', 'dc', '한길긴뜨기', '한길', '장', '長編み']],
  ['tr', ['treble crochet', 'triple crochet', 'treble', 'tr', '두길긴뜨기', '두길', '장장', '長々編み']],
  ['ch', ['chain', 'ch', '사슬뜨기', '사슬', '사', '鎖編み', 'くさり', '○']],
  ['slst', ['slip stitch', 'sl st', 'sl-st', 'slst', 'ss', '빼뜨기', '빼', '引き抜き編み', '引き抜き', '●']],
];
const CROCHET_SYMBOLS: [StitchId, string][] = [['sc', 'X'], ['inc', 'V'], ['dec', 'A'], ['hdc', 'T']];

const KNIT: [StitchId, string[]][] = [
  ['k2tog', ['knit 2 together', 'knit two together', 'k2tog', 'p2tog', '왼코겹치기', '왼코 겹치기', '왼겹', '左上2目一度', '⋌']],
  ['ssk', ['ssk', '오른코겹치기', '오른코 겹치기', '오겹', '右上2目一度', '⋋']],
  ['m1r', ['m1r', '오른코 늘리기', '오른코늘리기', '오른늘림']],
  ['m1l', ['make one', 'make 1', 'm1l', 'm1', '왼코 늘리기', '왼코늘리기', '왼늘림']],
  ['kfb', ['kfb', '앞뒤 늘리기', '앞뒤늘리기', '앞뒤늘림']],
  ['yo', ['yarn over', 'yo', '바늘비우기', '걸기코', 'かけ目']],
  ['k', ['knit', 'k', '겉뜨기', '겉', '表目', 'ㅣ']],
  ['p', ['purl', 'p', '안뜨기', '안', '裏目', 'ㅡ']],
];

function vocab(craft: Craft): Word[] {
  const words: Word[] = [];
  for (const [id, list] of craft === 'crochet' ? CROCHET : KNIT) for (const w of list) words.push({ w, id });
  if (craft === 'crochet') for (const [id, w] of CROCHET_SYMBOLS) words.push({ w, id, cs: true });
  return words.sort((a, b) => b.w.length - a.w.length);
}

const DEFAULTS: Record<Craft, { plain: StitchId; inc: StitchId; dec: StitchId }> = {
  crochet: { plain: 'sc', inc: 'inc', dec: 'dec' },
  knit: { plain: 'k', inc: 'kfb', dec: 'k2tog' },
};

const EN_FILLER = /^(?:in|into|the|next|st|sts|stitch|stitches|each|of|same|work|working|from|to|a|an|on|more|times|time|sp|space|rnd|rnds|round|rounds|row|rows|total|then|and|with|both|first|last|remaining|rem|following|it|is|are|you|now|loops?|onto)(?![a-z])/i;
const KO_FILLER = /^(?:編み入れる|編み入れ|編む|編み|으로|에서|에|를|을|로|씩|코|번|개|회|다음|각|하기|뜨기|합니다|해요|한다|하고|하여|해서|다시|반복|と|に|を|で|の|目|回|段|繰り返す)/;

// ---------------------------------------------------------------- craft detection

export function detectCraft(raw: string): Craft {
  const t = raw.toLowerCase();
  const knit = (t.match(/\b(?:k\d+|p\d+|knit|purl|k2tog|ssk|cast\s*on|co\s*\d+|m1[lr]?|kfb)\b|겉뜨기|안뜨기|코\s*잡기|겉\d|안\d|表目|裏目/g) ?? []).length;
  const crochet = (t.match(/\b(?:sc|hdc|dc|tr|inc|dec|ch|sl\s*st|magic\s*ring|mr|crochet)\b|짧|늘|줄임|매직\s*링|원형\s*코|사슬|細編み|増し目/g) ?? []).length;
  return knit > crochet ? 'knit' : 'crochet';
}

// ---------------------------------------------------------------- line-level regexes

const LABEL = new RegExp(
  '^(?:'
  + '(?:rnds?|rounds?|rows?|r)\\.?\\s*(\\d+)(?:\\s*(?:-|~|to|&)\\s*(?:(?:rnds?|rounds?|rows?|r)\\.?\\s*)?(\\d+))?'
  + '|(\\d+)\\s*(?:단|段|r|rnds?|rounds?)?\\s*(?:[-~]\\s*(\\d+)\\s*)?(?:단|段|r(?![a-z])|rnds?(?![a-z])|rounds?(?![a-z])|rows?(?![a-z]))'
  + '|(\\d+)(?:\\s*[-~]\\s*(\\d+))?\\s*(?=[).:])'
  + ')\\s*(?:\\(\\s*\\d+\\s*(?:rnds?|rounds?|rows?|단|段)\\s*\\))?\\s*[:.)\\-=]?\\s*',
  'i',
);

interface Label { from: number; to: number; body: string; bare: boolean }

function matchLabel(line: string): Label | null {
  const m = LABEL.exec(line);
  if (!m) return null;
  const from = Number(m[1] ?? m[3] ?? m[5]);
  const toRaw = m[2] ?? m[4] ?? m[6];
  return { from, to: toRaw !== undefined ? Number(toRaw) : from, body: line.slice(m[0].length), bare: m[5] !== undefined };
}

function matchStart(line: string): StartSpec | null {
  const l = line.replace(/[.。]$/, '').trim();
  let m = /^(?:make\s+(?:a\s+)?|start\s+with\s+(?:a\s+)?)?(?:magic\s*(?:ring|circle|loop)|adjustable\s*ring|mr|매직\s*링|원형\s*코|輪の作り目|わの作り目)(?:\s*(?:을|를)?\s*(?:만들기|만든다|만들어요|만들고))?\s*[:,]?\s*(?:(?:with\s+)?(\d+)\s*(?:sc|코|sts?|目)?)?$/i.exec(l);
  if (m) return m[1] !== undefined ? { type: 'magicRing', count: Number(m[1]) } : { type: 'magicRing' };
  if (/^(?:ch(?:ain)?\s*\d+\s*,?\s*(?:and\s+)?(?:join|sl\s*st).*(?:ring|circle)|사슬\s*\d+\s*코?.*(?:원|고리))/i.test(l)
    || /^사슬\s*고리/.test(l)) {
    return { type: 'chainRing' };
  }
  m = /^(?:cast\s*on|co)\s*:?\s*(\d+)\s*(?:sts?|stitches)?$/i.exec(l)
    ?? /^(\d+)\s*(?:sts?|stitches)?\s*cast\s*on$/i.exec(l)
    ?? /^(?:일반\s*)?코\s*잡기\s*:?\s*(\d+)\s*코?$/.exec(l)
    ?? /^(\d+)\s*코\s*(?:를\s*)?(?:만들기|잡기|만들어요|잡아요|잡는다)$/.exec(l)
    ?? /^作り目\s*(\d+)\s*目?$/.exec(l);
  if (m) return { type: 'castOn', count: Number(m[1]) };
  return null;
}

function explicitHeader(line: string): string | null {
  let m = /^\[([^\]]*[^\d\s\]][^\]]*)\]$/.exec(line);
  if (m) return m[1].trim().replace(/^파츠\s*:?\s*/, '') || m[1].trim();
  m = /^[【〈《<]\s*(.+?)\s*[】〉》>]\s*(.*)$/.exec(line);
  if (m) return (m[2] ? `${m[1]} ${m[2]}` : m[1]).trim();
  m = /^#{1,6}\s+(.+)$/.exec(line);
  if (m) return m[1].trim();
  m = /^[■□◆◇▶▷★☆◎♥♡❤◼▪]\s*(.+)$/.exec(line);
  if (m && m[1].length <= 20 && !m[1].includes(':')) return m[1].trim();
  return null;
}

function fixOcr(s: string): string {
  return s
    .replace(/(?<=\b(?:rnds?|rounds?|r)\s*)[lI|](?=\s*[:.)\-~])/gi, '1')
    .replace(/(?<![a-z])[lI|](?=\d)/gi, '1')
    .replace(/(?<=\d)[lI|](?![a-z])/g, '1')
    .replace(/(?<![a-z])[Oo](?=\d)/g, '0')
    .replace(/(?<=\d)[Oo](?![a-z])/g, '0');
}

// ---------------------------------------------------------------- body rewrites

const S = { AR: ' ⟪AR⟫ ', JOIN: ' ⟪JOIN⟫ ', MR: ' ⟪MR⟫ ', BLO: ' ⟪BLO⟫ ', FLO: ' ⟪FLO⟫ ', PLUS1: ' ⟪+1⟫ ', APPROX: ' ⟪APPROX⟫ ' };
const rep = (n: number) => ` ⟪REP:${n}⟫ `;

function ukToUs(s: string): string {
  return s.replace(/\b(?:double treble|treble crochet|half treble|double crochet|dtr|htr|tr|dc)\b/gi, (w) => {
    const k = w.toLowerCase();
    if (k === 'dtr' || k === 'double treble') return 'tr';
    if (k === 'htr' || k === 'half treble') return 'hdc';
    if (k === 'tr' || k === 'treble crochet') return 'dc';
    return 'sc';
  });
}

function rewrite(body: string, uk: boolean): string {
  let s = ` ${body} `;
  if (uk) s = ukToUs(s);
  s = s
    // magic ring first, so the chain-start rule below can emit the MR marker safely
    .replace(/(?:\b(?:in(?:to)?|on)\s+(?:a\s+|the\s+)?)?(?:magic\s*(?:ring|circle|loop)|adjustable\s*ring|\bmr\b)/gi, S.MR)
    // chain start: "ch 2, 6 sc in 2nd ch from hook" works like a magic ring
    .replace(/(?:ch\s*\d+|사슬\s*\d+\s*코?)\s*[,.]?\s*(?:work\s+)?(\d+)\s*(sc|hdc|dc|tr)\s+in(?:to)?\s+(?:the\s+)?(?:2nd|second|3rd|third|4th|fourth)\s+ch(?:ain)?\s+from\s+(?:the\s+)?hook/gi, `${S.MR} $2 $1 `)
    .replace(/(?:매직\s*링|원형\s*코|輪の作り目|わの作り目)\s*(?:안에|에|으로|に|の中に)?/g, S.MR)
    .replace(/,?\s*(?:join(?:ed)?(?:\s+with\s+(?:a\s+)?(?:sl\s*st|slip\s*stitch|ss))?(?:\s+(?:to|in|into)\s+[^,;()⟪]*)?|(?:sl\s*st|slip\s*stitch|ss)\s+(?:to|in|into)\s+(?:the\s+)?(?:first|1st|top|beg\w*)[^,;()⟪]*)/gi, S.JOIN)
    .replace(/(?:첫\s*코에?\s*)?빼뜨기\s*(?:로|하여|해서|해)?\s*(?:연결|맺기|맺음|마무리|이어)[^,;()⟪]*/g, S.JOIN)
    .replace(/引き抜き編みで?(?:つなぐ|閉じる)/g, S.JOIN)
    // taller stitches worked twice in one stitch: the model only has the sc increase (V)
    .replace(/\b2\s*(?:hdc|dc|tr)\s+in(?:to)?\s+(?:the\s+)?(?:each|every)\s+(?:st|stitch|sc|hdc|dc)\w*(?:\s+around)?/gi, ` inc${S.AR}${S.APPROX}`)
    .replace(/\b(?:2\s*(?:hdc|dc|tr)|(?:hdc|dc|tr)\s*2)\s+in(?:to)?\s+(?:the\s+)?(?:same|next|one|1|following)\s+(?:st|stitch|sc|hdc|dc)\w*/gi, ` inc${S.APPROX}`)
    .replace(/\b2\s*sc\s+in(?:to)?\s+(?:the\s+)?(?:each|every)\s+(?:st|stitch|sc)\w*(?:\s+around)?/gi, ` inc${S.AR}`)
    .replace(/\b(?:2\s*sc|sc\s*2)\s+in(?:to)?\s+(?:the\s+)?(?:same|next|one|1|following)\s+(?:st|stitch|sc)\w*/gi, ' inc ')
    .replace(/한\s*코에\s*(?:짧은뜨기\s*|짧\s*)?2\s*(?:코|번)?(?:\s*(?:뜨기|씩))?/g, ' 늘림 ')
    .replace(/\b(?:in(?:to)?\s+)?(?:the\s+)?(?:each|every)\s+(?:st|stitch|sc)(?:es)?\b(?:\s+around)?/gi, S.AR)
    .replace(/\bin(?:to)?\s+(?:each\s+of\s+)?(?:the\s+)?next\s+(\d+)\s*(?:sts?|stitches|sc)?\b/gi, ' $1 ')
    .replace(/\bin(?:to)?\s+(?:the\s+)?(?:next|same|following)\s+(?:st|stitch|sc)\b/gi, ' ')
    .replace(/\b(?:all\s+)?around\b|\bto\s+(?:the\s+)?end(?:\s+of\s+(?:the\s+)?(?:rnd|round|row))?\b|\bacross\b|\beven\b/gi, S.AR)
    .replace(/무늬\s*없이|증감\s*없이|늘림\s*없이|늘림이나\s*줄임\s*없이|한\s*바퀴|모든\s*코에?|전체에?|끝까지|각\s*코에|増減なし/g, S.AR)
    .replace(/\b(?:in(?:to)?\s+)?(?:the\s+)?back\s+loops?(?:\s+only)?\b|\(?\bblo\b\)?/gi, S.BLO)
    .replace(/\b(?:in(?:to)?\s+)?(?:the\s+)?front\s+loops?(?:\s+only)?\b|\(?\bflo\b\)?/gi, S.FLO)
    .replace(/뒷\s*고리(?:만|로|에만|에)?|뒷?\s*이랑(?:만|에)?|뒤\s*:/g, S.BLO)
    .replace(/앞\s*고리(?:만|로|에만|에)?|앞\s*이랑(?:만|에)?|앞\s*:/g, S.FLO)
    // "(sc, inc)*6" — an asterisk right after a group is "times"
    .replace(/([)\]}])\s*\*\s*(\d+)/g, '$1 ×$2');
  // star groups
  s = s
    .replace(/\*\s*([^*]+?)\s*[;,.]?\s*rep(?:eat)?\s+from\s+\*\s*(\d+)\s*more\s+times?/gi, (_m, g: string, n: string) => ` (${g}) ×${Number(n) + 1} `)
    .replace(/\*\s*([^*]+?)\s*[;,.]?\s*rep(?:eat)?\s+from\s+\*\s*(\d+)\s*times?(\s+more)?/gi,
      (_m, g: string, n: string, more?: string) => (more ? ` (${g}) ×${Number(n) + 1} ` : ` (${g}) ×${n}${S.PLUS1}`))
    .replace(/\*\s*([^*]+?)\s*[;,.]?\s*rep(?:eat)?\s+from\s+\*\s*(?:⟪AR⟫)?/gi, (_m, g: string) => ` (${g})${S.AR}`)
    .replace(/\*\s*([^*]+?)\s*\*/g, ' ($1) ')
    .replace(/\*(?!\s*\d)/g, ' ');
  return s
    .replace(/\brep(?:eat)?\s+(\d+)\s*(more\s+)?times?\b/gi, (_m, n: string, more?: string) => rep(Number(n) + (more ? 1 : 0)))
    .replace(/(\d+)\s*(?:번|회)\s*반복(?:하기|해요|합니다|한다)?/g, (_m, n: string) => rep(Number(n)))
    .replace(/(\d+)\s*回\s*繰り返す/g, (_m, n: string) => rep(Number(n)))
    .replace(/(?<!⟪)\brep(?:eat)?\b/gi, ' ⟪REP⟫ ');
}

// ---------------------------------------------------------------- tokenizer

type Tok =
  | { t: 'num'; v: number } | { t: 'st'; id: StitchId } | { t: 'open' } | { t: 'close' } | { t: 'sep' }
  | { t: 'times'; v: number } | { t: 'rep'; v?: number } | { t: 'around' } | { t: 'join' } | { t: 'mr' }
  | { t: 'mod'; m: Mod } | { t: 'plus1' } | { t: 'approx' };

function tokenize(s: string, words: Word[], unknown: string[]): Tok[] {
  const toks: Tok[] = [];
  let i = 0;
  let junk = '';
  const flush = () => { if (junk.trim()) unknown.push(junk.trim()); junk = ''; };
  const push = (t: Tok) => { flush(); toks.push(t); };
  const lastIsItem = () => { const l = toks[toks.length - 1]; return l?.t === 'st' || l?.t === 'close' || l?.t === 'num'; };
  while (i < s.length) {
    const rest = s.slice(i);
    const c = s[i];
    if (c === ' ') { flush(); i++; continue; }
    const sentinel = /^⟪(AR|JOIN|MR|BLO|FLO|APPROX|\+1|REP(?::(\d+))?)⟫/.exec(rest);
    if (sentinel) {
      const k = sentinel[1];
      if (k === 'AR') push({ t: 'around' });
      else if (k === 'JOIN') push({ t: 'join' });
      else if (k === 'MR') push({ t: 'mr' });
      else if (k === 'BLO' || k === 'FLO') push({ t: 'mod', m: k });
      else if (k === '+1') push({ t: 'plus1' });
      else if (k === 'APPROX') push({ t: 'approx' });
      else push(sentinel[2] !== undefined ? { t: 'rep', v: Number(sentinel[2]) } : { t: 'rep' });
      i += sentinel[0].length;
      continue;
    }
    if ('([{'.includes(c)) { push({ t: 'open' }); i++; continue; }
    if (')]}'.includes(c)) { push({ t: 'close' }); i++; continue; }
    if (',;/+、&.:='.includes(c) || c === '-') { push({ t: 'sep' }); i++; continue; }
    const times = /^([×x*]|X(?=\s*\d))\s*(\d+)/.exec(rest);
    if (times && lastIsItem() && (times[1] !== 'X' || toks[toks.length - 1]?.t === 'close')) {
      push({ t: 'times', v: Number(times[2]) });
      i += times[0].length;
      continue;
    }
    const num = /^(\d+)(?:st|nd|rd|th)?\s*(?:코|目|sts?(?![a-z])|stitches|번|개|회|times?(?![a-z])|x(?![a-z\d]))?/i.exec(rest);
    if (num) {
      if (/^\d+(?:st|nd|rd|th)/i.test(rest)) { junk += num[0]; i += num[0].length; continue; }
      push({ t: 'num', v: Number(num[1]) });
      i += num[0].length;
      continue;
    }
    if (/^(?:and|then)(?![a-z])/i.test(rest)) { push({ t: 'sep' }); i += rest.match(/^\w+/)![0].length; continue; }
    const lower = rest.toLowerCase();
    const w = words.find((x) => {
      if (x.cs ? !rest.startsWith(x.w) : !lower.startsWith(x.w)) return false;
      const next = rest[x.w.length];
      if (/[a-z]$/i.test(x.w) && next !== undefined && /[a-z]/i.test(next)) return false;
      return true;
    });
    if (w) { push({ t: 'st', id: w.id }); i += w.w.length; continue; }
    const filler = EN_FILLER.exec(rest) ?? KO_FILLER.exec(rest);
    if (filler) { flush(); i += filler[0].length; continue; }
    if (/['"!?~()]/.test(c)) { flush(); i++; continue; }
    const word = /^[a-z]+/i.exec(rest);
    if (word) { junk += word[0]; i += word[0].length; continue; }
    junk += c;
    i++;
  }
  flush();
  return toks;
}

// ---------------------------------------------------------------- folding

interface Item {
  kind: 'st' | 'group';
  id?: StitchId;
  mod?: Mod;
  inner?: Item[];
  times: number;
  hasNum: boolean;
  around: boolean;
  ambig?: { v: number; base: number };
  plus1?: boolean;
}

interface Folded {
  items: Item[];
  aroundDefault: boolean;
  join: boolean;
  mr: boolean;
  roundMod?: Mod;
  orphans: number[];
  approx: boolean;
}

function fold(toks: Tok[]): Folded {
  let i = 0;
  const out: Folded = { items: [], aroundDefault: false, join: false, mr: false, orphans: [], approx: false };

  const level = (depth: number): { items: Item[]; aroundDefault: boolean } => {
    let items: Item[] = [];
    let sep = true;
    let sawSep = false;
    let pendingNum: number | null = null;
    let pendingMod: Mod | null = null;
    let repPending = false;
    let aroundDefault = false;
    const wrapAll = (times: number, around: boolean) => {
      items = [{ kind: 'group', inner: items, times, hasNum: !around, around }];
    };
    const add = (it: Item) => {
      if (pendingNum !== null) { it.times = pendingNum; it.hasNum = true; pendingNum = null; }
      items.push(it);
      sep = false;
    };
    while (i < toks.length) {
      const tok = toks[i++];
      const last = items[items.length - 1];
      if (tok.t === 'close') { if (depth > 0) break; continue; }
      switch (tok.t) {
        case 'open': {
          const inner = level(depth + 1);
          if (inner.items.length) add({ kind: 'group', inner: inner.items, times: 1, hasNum: false, around: false });
          break;
        }
        case 'st': {
          const it: Item = { kind: 'st', id: tok.id, times: 1, hasNum: false, around: false };
          if (pendingMod) { it.mod = pendingMod; pendingMod = null; }
          add(it);
          break;
        }
        case 'num':
          if (last && !sep && !last.hasNum) { last.times = tok.v; last.hasNum = true; } else {
            if (pendingNum !== null) out.orphans.push(pendingNum);
            pendingNum = tok.v;
          }
          break;
        case 'times':
          if (last) {
            if (last.kind === 'st' && items.length > 1 && sawSep) last.ambig = { v: tok.v, base: last.times };
            last.times = last.hasNum ? last.times * tok.v : tok.v;
            last.hasNum = true;
          }
          break;
        case 'rep':
          if (tok.v === undefined) { repPending = true; break; }
          if (items.length > 1) wrapAll(tok.v, false);
          else if (last) {
            last.times = last.kind === 'group' || !last.hasNum ? tok.v : last.times * tok.v;
            last.hasNum = true;
          }
          break;
        case 'around':
          if (repPending || (items.length > 1 && last?.hasNum && last.kind === 'st')) {
            if (items.length > 1) wrapAll(1, true); else if (last) last.around = true;
            repPending = false;
          } else if (last) last.around = true;
          else aroundDefault = true;
          break;
        case 'mod': {
          const next = toks[i];
          if (next?.t === 'st') pendingMod = tok.m; else out.roundMod = tok.m;
          break;
        }
        case 'join': out.join = true; break;
        case 'mr': out.mr = true; break;
        case 'plus1': if (last) last.plus1 = true; break;
        case 'approx': out.approx = true; break;
        case 'sep': sep = true; sawSep = true; break;
      }
    }
    if (repPending) {
      if (items.length > 1) wrapAll(1, true); else if (items[0]) items[0].around = true;
    }
    if (pendingNum !== null) out.orphans.push(pendingNum);
    return { items, aroundDefault };
  };

  const top = level(0);
  out.items = top.items;
  out.aroundDefault = top.aroundDefault;
  return out;
}

// ---------------------------------------------------------------- counting helpers

function itemOp(it: Item): Op {
  if (it.kind === 'group') return { kind: 'repeat', ops: it.inner!.map(itemOp), times: it.times };
  return it.mod ? { kind: 'stitch', stitch: it.id!, times: it.times, mod: it.mod }
    : { kind: 'stitch', stitch: it.id!, times: it.times };
}

function rawCounts(ops: Op[]): { consumed: number; produced: number } {
  let consumed = 0;
  let produced = 0;
  for (const s of expandOps(ops)) { consumed += STITCHES[s.stitch].consumes; produced += STITCHES[s.stitch].produces; }
  return { consumed, produced };
}

function roundCounts(ops: Op[], joined: boolean): { consumed: number; produced: number } {
  let consumed = 0;
  let produced = 0;
  for (const s of countedStitches({ id: '', ops }, joined ? 'joined' : 'spiral')) {
    consumed += STITCHES[s.stitch].consumes;
    produced += STITCHES[s.stitch].produces;
  }
  return { consumed, produced };
}

/** Turns items into ops, filling an "around" item from the previous round's count. */
function resolve(items: Item[], prev: number, expected: number | undefined): Op[] {
  const ops = items.map(itemOp);
  const idx = items.findIndex((it) => it.around);
  if (idx < 0) return ops;
  const others = ops.filter((_, k) => k !== idx);
  const unit = rawCounts([{ ...ops[idx], times: 1 }]);
  const used = rawCounts(others);
  let times = 1;
  if (prev > 0 && unit.consumed > 0) times = Math.floor((prev - used.consumed) / unit.consumed);
  else if (expected !== undefined && unit.produced > 0) times = Math.floor((expected - used.produced) / unit.produced);
  ops[idx] = { ...ops[idx], times: Math.max(1, times) };
  return ops;
}

function flatten(ops: Op[]): Op[] {
  return ops.flatMap((op) => {
    if (op.kind !== 'repeat') return [op];
    const inner = flatten(op.ops);
    return op.times === 1 ? inner : [{ ...op, ops: inner }];
  });
}

function applyMod(ops: Op[], mod: Mod): Op[] {
  return ops.map((op) => {
    if (op.kind === 'repeat') return { ...op, ops: applyMod(op.ops, mod) };
    if (op.stitch === 'ch' || op.stitch === 'slst' || op.mod) return op;
    return { ...op, mod };
  });
}

/** Builds a round from counts alone: spread increases/decreases evenly. */
function fromCounts(prev: number, n: number, craft: Craft): Op[] | null {
  const d = DEFAULTS[craft];
  const st = (id: StitchId, times: number): Op => ({ kind: 'stitch', stitch: id, times });
  if (prev <= 0 || n === prev) return [st(d.plain, n > 0 ? n : prev)];
  if (n > prev) {
    const inc = n - prev;
    if (inc > prev) return null;
    if (prev % inc === 0) {
      const k = prev / inc - 1;
      return k > 0 ? [{ kind: 'repeat', ops: [st(d.plain, k), st(d.inc, 1)], times: inc }] : [st(d.inc, inc)];
    }
    return [st(d.inc, inc), st(d.plain, prev - inc)];
  }
  const dec = prev - n;
  const rest = prev - 2 * dec;
  if (rest < 0) return null;
  if (rest === 0) return [st(d.dec, dec)];
  if (rest % dec === 0) return [{ kind: 'repeat', ops: [st(d.plain, rest / dec), st(d.dec, 1)], times: dec }];
  return [st(d.dec, dec), st(d.plain, rest)];
}

// ---------------------------------------------------------------- round interpretation

interface RoundCtx { prev: number; craft: Craft; joined: boolean; uk: boolean; words: Word[] }

interface RoundResult {
  ops?: Op[];
  expected?: number;
  memo: string[];
  messages: string[];
  join: boolean;
  mr: boolean;
  estimated: boolean;
  fromWords: boolean;
}

const COUNT_RES = [
  /[([{<]\s*(?:총\s*|total\s*|=\s*)?(\d+)\s*(?:sts?|stitches|코|目|sc|st)?\.?\s*[)\]}>]\s*[.。]?\s*$/i,
  /(?:^|\s|,|;)(?:=|-|→|>)\s*(?:총\s*)?(\d+)\s*(?:sts?|stitches|코|目)?\s*[.。]?\s*$/i,
  /(?:총|total|計)\s*(\d+)\s*(?:sts?|stitches|코|目)?\s*[.。]?\s*$/i,
  /^\s*(\d+)\s*(?:sts?|stitches|코|目)\s*[.。]?\s*$/i,
];

function takeCount(s: string): { rest: string; count?: number } {
  for (const re of COUNT_RES) {
    const m = re.exec(s);
    if (m) return { rest: s.slice(0, m.index) + s.slice(m.index + m[0].length), count: Number(m[1]) };
  }
  return { rest: s };
}

function interpretRound(body: string, ctx: RoundCtx): RoundResult {
  const res: RoundResult = { memo: [], messages: [], join: false, mr: false, estimated: false, fromWords: false };
  let s = body;
  const memoTag = /#메모:(.*)$/.exec(s);
  if (memoTag) { res.memo.push(memoTag[1].trim()); s = s.slice(0, memoTag.index); }
  const yarnTag = /#(?:실|색):\s*(\S+)/.exec(s);
  if (yarnTag) { res.memo.push(`실 ${yarnTag[1]}`); s = s.replace(yarnTag[0], ' '); }
  s = fixOcr(s).replace(/\(\s*\d+\s*(?:rnds?|rounds?|rows?|단|段)\s*\)/gi, ' ').trim();

  const unknown: string[] = [];
  const all: Folded = { items: [], aroundDefault: false, join: false, mr: false, orphans: [], approx: false };
  for (const sentence of s.split(/(?<=[.!?。])\s+/)) {
    const { rest, count } = takeCount(sentence.trim());
    const localUnknown: string[] = [];
    const f = fold(tokenize(rewrite(rest.replace(/[.。]\s*$/, ''), ctx.uk), ctx.words, localUnknown));
    const meaningful = f.items.length > 0 || f.aroundDefault || f.mr || (f.orphans.length > 0 && count === undefined);
    if (!meaningful && count === undefined) {
      if (sentence.trim()) res.memo.push(sentence.trim());
      continue;
    }
    if (count !== undefined) res.expected = count;
    unknown.push(...localUnknown);
    all.items.push(...f.items);
    all.aroundDefault ||= f.aroundDefault;
    all.join ||= f.join;
    all.mr ||= f.mr;
    all.roundMod ??= f.roundMod;
    all.approx ||= f.approx;
    all.orphans.push(...f.orphans);
  }
  res.join = all.join;
  res.mr = all.mr;
  res.fromWords = all.items.length > 0 && unknown.length === 0;
  if (all.approx) res.messages.push('긴뜨기·한길긴뜨기 늘림은 짧은뜨기 늘림(V)으로 바꿔 표시했어요');
  const joined = ctx.joined || all.join;
  const prev = ctx.prev;
  const d = DEFAULTS[ctx.craft];
  const plain = (around: boolean, times = 1): Item => ({ kind: 'st', id: d.plain, times, hasNum: !around, around });

  if (all.items.length === 0 && all.orphans.length === 1) {
    if (all.mr || prev === 0) all.items.push(plain(false, all.orphans[0]));
    else res.expected ??= all.orphans[0];
  } else if (all.items.length === 0 && all.aroundDefault) {
    all.items.push(plain(true));
  }
  if (unknown.length) res.messages.push(`'${unknown.join(' ')}' 부분은 무시했어요`);

  const finish = (ops: Op[]) => {
    let out = flatten(ops);
    if (all.roundMod) out = applyMod(out, all.roundMod);
    if (all.join) out = [...out, { kind: 'stitch', stitch: 'slst', times: 1 }];
    return out;
  };

  if (all.items.length === 0) {
    if (res.expected === undefined) return res;
    const ops = fromCounts(prev, res.expected, ctx.craft);
    if (!ops) return res;
    res.ops = finish(ops);
    res.estimated = true;
    res.messages.push('코 수만 보고 추정했어요');
    return res;
  }

  // Candidate readings; the first one is the literal reading and wins ties.
  const candidates: Item[][] = [all.items];
  const ambig = all.items.find((it) => it.ambig);
  if (ambig) {
    const inner = all.items.map((it) => (it === ambig ? { ...it, times: it.ambig!.base, hasNum: it.ambig!.base !== 1 } : it));
    candidates.push([{ kind: 'group', inner, times: ambig.ambig!.v, hasNum: true, around: false }]);
  }
  const only = all.items[0];
  if (all.items.length === 1 && only.kind === 'st' && !only.hasNum && !only.around) {
    candidates.push([{ ...only, around: true }]);
  }
  const plus = all.items.find((it) => it.plus1);
  if (plus) candidates.push(all.items.map((it) => (it === plus ? { ...it, times: it.times + 1 } : it)));
  if (prev > 0 && !all.items.some((it) => it.around)) {
    const c = rawCounts(resolve(all.items, prev, res.expected)).consumed;
    if (c > 0 && prev % c === 0 && prev / c > 1) {
      candidates.push([{ kind: 'group', inner: all.items, times: prev / c, hasNum: true, around: false }]);
    }
  }

  // Photo text often reads "6코" as "62" (코 looks like 2): offer the count without that 2.
  const ocrFix = new Map<Item[], string>();
  const misread = (it: Item) => it.kind === 'st' && it.hasNum && it.times >= 12 && it.times % 10 === 2;
  if (all.items.some(misread)) {
    const cand = all.items.map((it) => (misread(it) ? { ...it, times: (it.times - 2) / 10 } : it));
    ocrFix.set(cand, all.items.filter(misread).map((it) => `'${it.times}'를 ${(it.times - 2) / 10}코로 읽었어요(사진의 '코'가 2로 읽힌 것 같아요)`).join(', '));
    candidates.push(cand);
  }

  let best: Op[] = [];
  let bestScore = -1;
  let bestCand = candidates[0];
  for (const cand of candidates) {
    const ops = finish(resolve(cand, prev, res.expected));
    const { consumed, produced } = roundCounts(ops, joined);
    const score = (prev === 0 || consumed === prev ? 2 : 0)
      + (res.expected === undefined || produced === res.expected ? 1 : 0);
    if (score > bestScore) { best = ops; bestScore = score; bestCand = cand; }
  }
  res.ops = best;
  const fixMsg = ocrFix.get(bestCand);
  if (fixMsg) res.messages.push(fixMsg);
  return res;
}

// ---------------------------------------------------------------- whole pattern

interface PRound { line: ConvertedLine; label: string; ops?: Op[]; expected?: number; notes: string[] }

interface PPart {
  name: string;
  start?: StartSpec;
  joined: boolean;
  rounds: PRound[];
  prev: number;
  hasRounds: boolean;
}

function sanitizeMemo(s: string): string {
  return s.replace(/\/\//g, '/').replace(/\s+/g, ' ').trim();
}

export function convertPattern(raw: string, craftHint?: Craft): ConvertResult {
  const text = normalizeText(raw).replace(/[‐‑‒–—―−]/g, '-');
  const craft = craftHint ?? detectCraft(text);
  const uk = /\buk\s+(?:terms|terminology)\b|\(uk\)/i.test(text);
  const words = vocab(craft);
  const src = text.split('\n').map((l) => l.trim().replace(/^[-•·]\s+(?=\S)/, ''));

  const lines: ConvertedLine[] = [];
  const parts: PPart[] = [];
  const notes: string[] = [];
  let title: string | undefined;
  let current: PPart | null = null;

  const newPartNamed = (name: string): PPart => {
    const p: PPart = { name, joined: false, rounds: [], prev: 0, hasRounds: false };
    parts.push(p);
    current = p;
    return p;
  };
  const ensurePart = (): PPart => current ?? newPartNamed(`파츠 ${parts.length + 1}`);
  const nextMeaningful = (k: number): string | undefined => {
    for (let j = k + 1; j < src.length; j++) if (src[j]) return src[j];
    return undefined;
  };
  const opensPart = (l: string | undefined): boolean => {
    if (!l) return false;
    if (matchStart(l)) return true;
    const lab = matchLabel(fixOcr(l));
    return lab !== null && lab.from === 1 && !lab.bare;
  };

  src.forEach((line, k) => {
    if (!line) return;
    const entry: ConvertedLine = { line: k + 1, source: line, status: 'info', messages: [] };
    lines.push(entry);

    const header = explicitHeader(line);
    if (header) {
      newPartNamed(header);
      entry.messages.push(`파츠 「${header}」`);
      return;
    }

    if (line === '나선형' || line === '맺음형') {
      ensurePart().joined = line === '맺음형';
      entry.messages.push(line === '맺음형' ? '단마다 맺어요' : '나선형으로 떠요');
      return;
    }

    const label = matchLabel(fixOcr(line));
    if (label && !(label.bare && !/[a-z가-힣ぁ-んァ-ン一-龥XVAT×()[\]]/i.test(label.body))) {
      if (label.from === 1 && current?.hasRounds) newPartNamed(`파츠 ${parts.length + 1}`);
      const part = ensurePart();
      const r = interpretRound(label.body, { prev: part.prev, craft, joined: part.joined, uk, words });
      if (label.bare && !r.fromWords) {
        // "1. Materials..." — numbered prose, not a round
        entry.status = 'info';
      } else {
        const labelText = label.to !== label.from ? `${label.from}~${label.to}단` : `${label.from}단`;
        if (r.join) part.joined = true;
        if (!part.hasRounds && !part.start) {
          part.start = craft === 'knit'
            ? { type: 'castOn', count: r.ops ? (rawCounts(r.ops).consumed || r.expected) : r.expected }
            : { type: 'magicRing' };
          if (craft === 'knit' && part.start.count) part.prev = part.start.count;
          if (craft === 'knit' && r.ops === undefined && part.prev > 0) {
            Object.assign(r, interpretRound(label.body, { prev: part.prev, craft, joined: part.joined, uk, words }));
          }
        }
        const pr: PRound = { line: entry, label: labelText, ops: r.ops, expected: r.expected, notes: r.memo };
        part.rounds.push(pr);
        part.hasRounds = true;
        entry.messages.push(...r.messages);
        entry.prev = part.prev;
        if (r.ops) {
          const { consumed, produced } = roundCounts(r.ops, part.joined);
          entry.produced = produced;
          const ring = part.rounds.filter((x) => x.ops).length === 1 && part.start?.type !== 'castOn';
          const problems: string[] = [];
          if (!ring && consumed !== part.prev) problems.push(`앞 단은 ${part.prev}코인데 ${consumed}코를 사용해요`);
          if (r.expected !== undefined && produced !== r.expected) problems.push(`적힌 코 수 ${r.expected}와 계산한 ${produced}코가 달라요`);
          if (label.to < label.from) problems.push('단 범위가 거꾸로 되어 있어요');
          entry.messages.push(...problems);
          entry.status = problems.length || r.estimated ? 'warn' : 'ok';
          part.prev = produced;
          if (ring && part.start?.type === 'magicRing' && part.start.count === undefined) {
            part.start = { type: 'magicRing', count: produced };
          }
        } else {
          entry.status = 'warn';
          entry.messages.push('이 줄을 해석하지 못했어요. 원문을 고쳐 주세요');
        }
        return;
      }
    }

    const start = matchStart(line);
    if (start) {
      if (current?.hasRounds) newPartNamed(`파츠 ${parts.length + 1}`);
      const part = ensurePart();
      part.start = start;
      part.prev = start.type === 'castOn' ? start.count ?? 0 : 0;
      entry.messages.push(`시작: ${formatStart(start)}`);
      return;
    }

    if (/^(사슬\s*기초코|기초코)/.test(line)) {
      entry.status = 'warn';
      entry.messages.push('타원 시작은 아직 지원하지 않아요');
      return;
    }

    if (line.length <= 40 && !/[.:。]$/.test(line) && opensPart(nextMeaningful(k))) {
      const name = line.replace(/[:：]$/, '').trim();
      newPartNamed(name);
      entry.messages.push(`파츠 「${name}」`);
      return;
    }

    // prose
    const part: PPart | null = current;
    const lastRound = part?.rounds.filter((r) => r.ops).at(-1);
    if (lastRound) {
      lastRound.notes.push(line);
      entry.messages.push('앞 단 메모로 넣었어요');
    } else if (!part && title === undefined && line.length <= 60 && !line.includes(':')) {
      title = line;
      entry.status = 'skip';
      entry.messages.push('도안 이름');
    } else {
      notes.push(part ? `[${part.name}] ${line}` : line);
      entry.status = 'skip';
      entry.messages.push('도안 메모로 넣었어요');
    }
  });

  // emit
  const out: string[] = [];
  let roundCount = 0;
  const used = parts.filter((p) => p.hasRounds);
  for (const part of used) {
    if (out.length) out.push('');
    out.push(`[${part.name.replace(/[[\]]/g, '')}]`);
    out.push(formatStart(part.start ?? { type: 'magicRing' }));
    if (part.joined) out.push('맺음형');
    for (const r of part.rounds) {
      if (!r.ops) { out.push(`// ${r.line.source}`); continue; }
      const n = /^(\d+)(?:~(\d+))?/.exec(r.label)!;
      roundCount += Math.max(1, Number(n[2] ?? n[1]) - Number(n[1]) + 1);
      const produced = roundCounts(r.ops, part.joined).produced;
      let s = `${r.label}: ${formatOps(r.ops)} [${r.expected ?? produced}]`;
      const memo = r.notes.map(sanitizeMemo).filter(Boolean).join(' / ');
      if (memo) s += ` #메모:${memo}`;
      r.line.output = s;
      out.push(s);
    }
  }
  if (title === undefined && used.length === 1 && !/^파츠 \d+$/.test(used[0].name)) title = used[0].name;

  return {
    text: out.join('\n'),
    craft,
    title,
    notes: notes.join('\n'),
    lines,
    roundCount,
    partCount: used.length,
    warnCount: lines.filter((l) => l.status === 'warn').length,
  };
}
