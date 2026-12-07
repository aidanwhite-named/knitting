import { countPart, expandOps, startCount } from '../model/counts';
import { STITCHES } from '../model/stitches';
import type { Part } from '../model/types';
import type { ChartOptions } from './radial';
import { escapeXml, symbolSvg } from './symbols';

const CELL = 20;
const MARGIN = 10;
const LABEL_W = 34;

/** Knit tube chart: the round opened flat, round 1 at the bottom, each row centred, empty cells grey. */
export function renderGridChart(part: Part, opts: ChartOptions = {}): string {
  const counts = countPart(part, 'knit');
  const rows = part.rounds.map((round) => {
    const flat = expandOps(round.ops);
    return flat.map((s) => ({ stitch: s.stitch, span: Math.max(1, STITCHES[s.stitch].produces) }));
  });
  const cols = Math.max(1, startCount(part.start), ...counts.map((c) => c.produced),
    ...rows.map((r) => r.reduce((a, c) => a + c.span, 0)));
  const n = rows.length;
  const w = MARGIN * 2 + cols * CELL + LABEL_W;
  const h = MARGIN * 2 + Math.max(n, 1) * CELL;
  const out: string[] = [];
  out.push(`<svg xmlns="http://www.w3.org/2000/svg" class="chart grid" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">`);

  rows.forEach((cells, i) => {
    const k = i + 1;
    const y = MARGIN + (n - 1 - i) * CELL;
    const used = cells.reduce((a, c) => a + c.span, 0);
    const left = Math.floor((cols - used) / 2);
    const yarn = part.rounds[i].yarnId ? opts.yarns?.find((yy) => yy.id === part.rounds[i].yarnId) : undefined;
    const fill = yarn ? `fill="${escapeXml(yarn.colorHex)}" fill-opacity="0.35"` : 'fill="#fff"';
    for (let c = 0; c < cols; c++) {
      if (c < left || c >= left + used) {
        out.push(`<rect class="ns" fill="#bbb" stroke="#ccc" data-nostitch data-round="${k}" x="${MARGIN + c * CELL}" y="${y}" width="${CELL}" height="${CELL}"/>`);
      }
    }
    let c = left;
    for (const cell of cells) {
      const x = MARGIN + c * CELL;
      out.push(`<rect class="cell" ${fill} stroke="#ccc" x="${x}" y="${y}" width="${cell.span * CELL}" height="${CELL}"/>`);
      out.push(`<g data-round="${k}" data-stitch="${cell.stitch}" color="#222" transform="translate(${x + (cell.span * CELL) / 2},${y + CELL / 2}) scale(0.8)">${symbolSvg(cell.stitch)}</g>`);
      c += cell.span;
    }
    if (opts.highlightRound === k) {
      out.push(`<rect class="hl" fill="none" stroke="#e0742c" stroke-width="3" x="${MARGIN}" y="${y}" width="${cols * CELL}" height="${CELL}"/>`);
    }
    out.push(`<text class="lbl" font-size="11" font-family="sans-serif" fill="#666" x="${MARGIN + cols * CELL + 6}" y="${y + 14}">${k}</text>`);
  });
  out.push('</svg>');
  return out.join('');
}
