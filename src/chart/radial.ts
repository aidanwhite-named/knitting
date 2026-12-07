import { expandOps } from '../model/counts';
import { STITCHES } from '../model/stitches';
import type { Op, Part, StitchId, StitchOp, Yarn } from '../model/types';
import { escapeXml, symbolSvg } from './symbols';

export interface ChartOptions { highlightRound?: number; yarns?: Yarn[] }

export interface PlacedStitch { stitch: StitchId; mod?: StitchOp['mod']; angle: number; slots: number }

const RING0 = 40;
const RING_GAP = 28;
const LBL = 'font-size="11" font-family="sans-serif" fill="#666" text-anchor="middle"';
const f = (n: number) => (Math.round(n * 100) / 100).toString();

/** Angles for each expanded stitch of a round: each takes max(1, produces) slots, first slot starts at the top. */
export function roundLayout(ops: Op[] | StitchOp[]): PlacedStitch[] {
  const flat = expandOps(ops as Op[]);
  const spans = flat.map((s) => Math.max(1, STITCHES[s.stitch].produces));
  const total = spans.reduce((a, b) => a + b, 0) || 1;
  let slot = 0;
  return flat.map((s, i) => {
    const angle = -Math.PI / 2 + (2 * Math.PI * (slot + spans[i] / 2)) / total;
    slot += spans[i];
    return { stitch: s.stitch, mod: s.mod, angle, slots: spans[i] };
  });
}

export function renderRadialChart(part: Part, opts: ChartOptions = {}): string {
  const n = part.rounds.length;
  const outer = RING0 + Math.max(n, 1) * RING_GAP + 30;
  const out: string[] = [];
  out.push(`<svg xmlns="http://www.w3.org/2000/svg" class="chart radial" viewBox="${-outer} ${-outer} ${outer * 2} ${outer * 2}" width="${outer * 2}" height="${outer * 2}">`);

  // centre: start marker
  const startLabel = part.start.type === 'chainRing' ? '사슬고리' : '원형코';
  out.push(`<circle cx="0" cy="0" r="10" fill="none" stroke="#888" stroke-width="1.5"/>`);
  out.push(`<text class="lbl" ${LBL} x="0" y="${RING0 - 18}">${startLabel}</text>`);

  part.rounds.forEach((round, i) => {
    const k = i + 1;
    const R = RING0 + i * RING_GAP;
    const yarn = round.yarnId ? opts.yarns?.find((y) => y.id === round.yarnId) : undefined;
    if (yarn) {
      out.push(`<circle cx="0" cy="0" r="${R}" fill="none" stroke="${escapeXml(yarn.colorHex)}" stroke-opacity="0.35" stroke-width="${RING_GAP - 4}"/>`);
    }
    out.push(opts.highlightRound === k
      ? `<circle class="hl" cx="0" cy="0" r="${R}" fill="none" stroke="#e0742c" stroke-width="3"/>`
      : `<circle class="ring" cx="0" cy="0" r="${R}" fill="none" stroke="#ddd" stroke-width="1"/>`);
    const placed = roundLayout(round.ops);
    const total = placed.reduce((a, p) => a + p.slots, 0) || 1;
    const scale = Math.max(0.35, Math.min(1, (2 * Math.PI * R) / total / 22));
    for (const p of placed) {
      const x = R * Math.cos(p.angle);
      const y = R * Math.sin(p.angle);
      const rot = (p.angle * 180) / Math.PI + 90;
      let modMark = '';
      if (p.mod === 'BLO') modMark = '<path d="M-6,10 L6,10" stroke="currentColor" stroke-width="1.6"/>';
      if (p.mod === 'FLO') modMark = '<path d="M-6,-12 L6,-12" stroke="currentColor" stroke-width="1.6"/>';
      out.push(`<g data-round="${k}" data-stitch="${p.stitch}" color="#222" transform="translate(${f(x)},${f(y)}) rotate(${f(rot)}) scale(${f(scale)})">${symbolSvg(p.stitch)}${modMark}</g>`);
    }
    // round number at the top, between the last and first stitch
    out.push(`<text class="lbl" ${LBL} x="0" y="${f(-R + 4)}" paint-order="stroke" stroke="#fff" stroke-width="3">${k}</text>`);
  });

  if (part.joinMode === 'joined' && n > 0) {
    out.push(`<line class="seam" stroke="#c0392b" stroke-width="1.5" stroke-dasharray="4 3" x1="0" y1="${-RING0 + RING_GAP / 2}" x2="0" y2="${-(RING0 + (n - 1) * RING_GAP + RING_GAP / 2)}"/>`);
  }
  out.push('</svg>');
  return out.join('');
}
