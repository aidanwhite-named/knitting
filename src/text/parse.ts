import { aliasesByLength } from '../model/stitches';
import {
  newId, newPart, type Craft, type Op, type Part, type Round, type StartSpec, type StitchOp, type Yarn,
} from '../model/types';
import { normalizeText } from './normalize';

export interface LineError { line: number; message: string }
export interface ParseResult { parts: Part[]; errors: LineError[] }

export const OVAL_START_MESSAGE = '타원 시작은 아직 지원하지 않아요(다음 버전 예정)';

class BodyError extends Error {}

const ROUND_RE = /^(?:(\d+)(?:\s*단)?(?:\s*[~-]\s*(\d+))?\s*단|R(?:nd)?\s*(\d+)(?:\s*-\s*(\d+))?)\s*[:.]?\s*(.*)$/i;

/** Parses pattern text into parts. Lines with errors are dropped; the rest stays usable. */
export function parsePattern(text: string, craft: Craft, yarns: Yarn[]): ParseResult {
  const lines = normalizeText(text).split('\n');
  const parts: Part[] = [];
  const errors: LineError[] = [];
  let current: Part | null = null;
  let sawStart = false;
  // Next round number the text should use; advances past failed lines too,
  // so one bad line does not make every later line look misnumbered.
  let nextNo = 1;

  const ensurePart = (): Part => {
    if (!current) {
      current = newPart(craft, '파츠 1');
      parts.push(current);
      sawStart = false;
      nextNo = 1;
    }
    return current;
  };

  lines.forEach((raw, idx) => {
    const lineNo = idx + 1;
    const line = stripComment(raw).trim();
    if (!line) return;

    const header = /^\[(.+)\]$/.exec(line);
    if (header) {
      current = newPart(craft, headerName(header[1]));
      parts.push(current);
      sawStart = false;
      nextNo = 1;
      return;
    }

    if (/^(사슬\s*기초코|기초코)/.test(line)) {
      errors.push({ line: lineNo, message: OVAL_START_MESSAGE });
      return;
    }

    const start = parseStart(line);
    if (start) {
      const part = ensurePart();
      if (sawStart || part.rounds.length > 0) {
        errors.push({ line: lineNo, message: '시작 방법은 파츠마다 한 번, 단보다 먼저 적어 주세요' });
        return;
      }
      part.start = start;
      sawStart = true;
      return;
    }

    if (line === '나선형' || line === '맺음형') {
      ensurePart().joinMode = line === '나선형' ? 'spiral' : 'joined';
      return;
    }

    const m = ROUND_RE.exec(line);
    if (!m) {
      errors.push({ line: lineNo, message: '이 줄을 이해하지 못했어요' });
      return;
    }
    const part = ensurePart();
    const from = Number(m[1] ?? m[3]);
    const toRaw = m[2] ?? m[4];
    const to = toRaw !== undefined ? Number(toRaw) : from;
    const expectedNo = nextNo;
    nextNo = Math.max(from, to) + 1;
    try {
      const soft: string[] = [];
      const proto = parseRoundBody(m[5], craft, yarns, soft);
      for (const message of soft) errors.push({ line: lineNo, message });
      if (to < from) throw new BodyError('단 범위가 거꾸로 되어 있어요');
      for (let i = from; i <= to; i++) {
        part.rounds.push({ ...structuredClone(proto), id: newId() });
      }
      if (from !== expectedNo) {
        errors.push({ line: lineNo, message: `단 번호가 순서와 달라요 (${expectedNo}단 예상)` });
      }
    } catch (e) {
      if (e instanceof BodyError) errors.push({ line: lineNo, message: e.message });
      else throw e;
    }
  });

  if (parts.length === 0) ensurePart();
  return { parts, errors };
}

function stripComment(line: string): string {
  const i = line.indexOf('//');
  return i >= 0 ? line.slice(0, i) : line;
}

function headerName(inner: string): string {
  const t = inner.trim();
  const m = /^파츠\s*:?\s*(.+)$/.exec(t);
  if (m && !/^\d+$/.test(m[1].trim())) return m[1].trim();
  return t;
}

function parseStart(line: string): StartSpec | null {
  let m = /^(원형코|매직링)(?:\s*(\d+)\s*코?)?$/.exec(line);
  if (m) return m[2] !== undefined ? { type: 'magicRing', count: Number(m[2]) } : { type: 'magicRing' };
  m = /^사슬\s*고리(?:\s*(\d+)\s*코?)?$/.exec(line);
  if (m) return m[1] !== undefined ? { type: 'chainRing', count: Number(m[1]) } : { type: 'chainRing' };
  m = /^(?:코\s*잡기|cast\s*on)\s*(\d+)\s*코?$/i.exec(line);
  if (m) return { type: 'castOn', count: Number(m[1]) };
  return null;
}

type Body = Omit<Round, 'id'>;

/** Parses a round body. Fatal problems throw BodyError; non-fatal ones go to `soft` and the round is kept. */
function parseRoundBody(body: string, craft: Craft, yarns: Yarn[], soft: string[]): Body {
  let rest = body;
  const round: Body = { ops: [] };

  const memo = /#메모:(.*)$/.exec(rest);
  if (memo) {
    round.note = memo[1].trim();
    rest = rest.slice(0, memo.index);
  }
  const yarnTag = /#(?:실|색):\s*(\S+)/.exec(rest);
  if (yarnTag) {
    const label = yarnTag[1];
    const y = yarns.find((yy) => yy.label === label)
      ?? yarns.find((yy) => yy.label === label.replace(/실$/, ''))
      ?? yarns.find((yy) => yy.name !== '' && yy.name === label);
    if (y) round.yarnId = y.id;
    else soft.push(`실 ${label}를 실 목록에서 찾을 수 없어요`);
    rest = rest.slice(0, yarnTag.index) + rest.slice(yarnTag.index + yarnTag[0].length);
  }
  rest = rest.trim();
  const expected = /(?:\[\s*(\d+)\s*\]|\(\s*(\d+)\s*코?\s*\))$/.exec(rest);
  if (expected) {
    round.expectedCount = Number(expected[1] ?? expected[2]);
    rest = rest.slice(0, expected.index).trim();
  }
  if (!rest) throw new BodyError('단 내용이 비어 있어요');

  const parser = new OpParser(rest, craft);
  round.ops = parser.parseAll();
  const ordered: Body = { ops: round.ops };
  if (round.yarnId !== undefined) ordered.yarnId = round.yarnId;
  if (round.note !== undefined) ordered.note = round.note;
  if (round.expectedCount !== undefined) ordered.expectedCount = round.expectedCount;
  return ordered;
}

type Tok =
  | { t: 'num'; v: number }
  | { t: 'st'; op: StitchOp }
  | { t: 'group'; op: Op };

class OpParser {
  private i = 0;
  private readonly aliases: { alias: string; norm: string; stitch: StitchOp['stitch'] }[];

  constructor(private readonly s: string, craft: Craft) {
    this.aliases = aliasesByLength(craft).map((a) => ({
      alias: a.alias, norm: a.alias.normalize('NFKC').toLowerCase(), stitch: a.stitch.id,
    })).sort((a, b) => b.norm.length - a.norm.length);
  }

  parseAll(): Op[] {
    const ops = this.parseSeq();
    this.skipWs();
    if (this.i < this.s.length) {
      if (this.s[this.i] === ')') throw new BodyError('괄호 짝이 맞지 않아요');
      throw new BodyError(`'${this.word()}'은(는) 모르는 기호예요`);
    }
    return ops;
  }

  /** seq := item (',' item)* — stops at ')' or end. */
  private parseSeq(): Op[] {
    const ops: Op[] = [];
    for (;;) {
      ops.push(...this.parseItem());
      this.skipWs();
      if (this.s[this.i] === ',') { this.i++; continue; }
      return ops;
    }
  }

  /** item := sequence of numbers, stitches and groups, folded into ops. */
  private parseItem(): Op[] {
    const toks: Tok[] = [];
    for (;;) {
      this.skipWs();
      const c = this.s[this.i];
      if (c === undefined || c === ',' || c === ')') break;
      if (c === '(') {
        this.i++;
        const inner = this.parseSeq();
        this.skipWs();
        if (this.s[this.i] !== ')') throw new BodyError('괄호 짝이 맞지 않아요');
        this.i++;
        const times = this.repeatSuffix();
        if (inner.length === 0) throw new BodyError('괄호 안이 비어 있어요');
        toks.push({ t: 'group', op: { kind: 'repeat', ops: inner, times } });
        continue;
      }
      const num = /^\d+/.exec(this.s.slice(this.i));
      if (num) {
        this.i += num[0].length;
        this.skipWs();
        if (this.s[this.i] === '코') this.i++;
        toks.push({ t: 'num', v: Number(num[0]) });
        continue;
      }
      if ((c === '×' || c === '*') && toks.length > 0) { this.i++; continue; }
      // "늘x6", "inc x 6": a lowercase x right after a stitch and before a number is "times".
      if (c === 'x' && toks[toks.length - 1]?.t === 'st' && /^x\s*\d/.test(this.s.slice(this.i))) { this.i++; continue; }
      const st = this.stitch();
      if (st) { toks.push({ t: 'st', op: st }); continue; }
      throw new BodyError(`'${this.word()}'은(는) 모르는 기호예요`);
    }
    return fold(toks);
  }

  private repeatSuffix(): number {
    const rest = this.s.slice(this.i);
    const m = /^\s*(?:[×*x]\s*(\d+)|(\d+)\s*회)/i.exec(rest);
    if (!m) throw new BodyError('괄호 뒤에 반복 횟수를 적어 주세요 (예: ×6)');
    this.i += m[0].length;
    return Number(m[1] ?? m[2]);
  }

  private stitch(): StitchOp | null {
    let mod: StitchOp['mod'];
    const rest = this.s.slice(this.i);
    const pre = /^(?:(뒤|앞)(?:\s*:\s*|\s+)|(blo|flo)\s+)/i.exec(rest);
    let offset = 0;
    if (pre) {
      mod = (pre[1] === '뒤' || pre[2]?.toLowerCase() === 'blo') ? 'BLO' : 'FLO';
      offset = pre[0].length;
    }
    const tail = rest.slice(offset).toLowerCase();
    for (const a of this.aliases) {
      if (!tail.startsWith(a.norm)) continue;
      // Latin aliases must not run into further latin letters (e.g. "sc" in "scx").
      const next = tail[a.norm.length];
      if (/[a-z]$/.test(a.norm) && next !== undefined && /[a-z]/.test(next)) {
        // allow "x6"-style numbers, but not words
        continue;
      }
      this.i += offset + a.norm.length;
      const op: StitchOp = { kind: 'stitch', stitch: a.stitch, times: 1 };
      if (mod) op.mod = mod;
      return op;
    }
    return null;
  }

  private word(): string {
    const m = /^[^\s,()\d]+/.exec(this.s.slice(this.i));
    return m ? m[0] : this.s[this.i];
  }

  private skipWs(): void {
    while (this.s[this.i] === ' ') this.i++;
  }
}

function fold(toks: Tok[]): Op[] {
  const ops: Op[] = [];
  for (let k = 0; k < toks.length; k++) {
    const a = toks[k];
    const b = toks[k + 1];
    if (a.t === 'st') {
      if (b?.t === 'num') { ops.push({ ...a.op, times: b.v }); k++; } else ops.push(a.op);
    } else if (a.t === 'num') {
      if (b?.t === 'st') { ops.push({ ...b.op, times: a.v }); k++; } else throw new BodyError(`숫자 ${a.v} 앞이나 뒤에 기호를 적어 주세요`);
    } else {
      ops.push(a.op);
    }
  }
  return ops;
}
