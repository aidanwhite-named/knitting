import { STITCHES } from '../model/stitches';
import type { StitchId } from '../model/types';

const S = 'fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"';

/** Symbol drawing in a 20×20 box centred on the origin; "up" (the direction the stitch grows) is −y. */
const SHAPES: Record<StitchId, string> = {
  ch: `<ellipse cx="0" cy="0" rx="6" ry="4" ${S}/>`,
  slst: `<ellipse cx="0" cy="0" rx="3.5" ry="3.5" fill="currentColor" stroke="none"/>`,
  sc: `<path d="M-6,-6 L6,6 M6,-6 L-6,6" ${S}/>`,
  hdc: `<path d="M-6,-8 L6,-8 M0,-8 L0,8" ${S}/>`,
  dc: `<path d="M-6,-8 L6,-8 M0,-8 L0,8 M-3,-2 L3,1" ${S}/>`,
  tr: `<path d="M-6,-8 L6,-8 M0,-8 L0,8 M-3,-4 L3,-1 M-3,1 L3,4" ${S}/>`,
  inc: `<path d="M-6,-7 L0,7 L6,-7" ${S}/>`,
  dec: `<path d="M-6,7 L0,-7 L6,7" ${S}/>`,
  invdec: `<path d="M-6,7 L0,-7 L6,7 M-4,-9 L0,-11 L4,-9" ${S}/>`,
  k: `<path d="M0,-7 L0,7" ${S}/>`,
  p: `<path d="M-7,0 L7,0" ${S}/>`,
  m1r: `<path d="M-6,6 L4,-4 M4,-4 L4,2 M4,-4 L-2,-4" ${S}/>`,
  m1l: `<path d="M6,6 L-4,-4 M-4,-4 L-4,2 M-4,-4 L2,-4" ${S}/>`,
  kfb: `<path d="M-5,-7 L0,7 L5,-7 M-7,-7 L7,-7" ${S}/>`,
  k2tog: `<path d="M-6,7 L6,-7" ${S}/>`,
  ssk: `<path d="M6,7 L-6,-7" ${S}/>`,
  yo: `<circle cx="0" cy="0" r="5.5" ${S}/>`,
};

export function symbolSvg(id: StitchId): string {
  return SHAPES[id];
}

export function escapeXml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/** Legend rows: symbol + Korean name. */
export function renderLegend(ids: StitchId[]): string {
  const rowH = 28;
  const unique = [...new Set(ids)];
  const h = Math.max(rowH, unique.length * rowH);
  const rows = unique.map((id, i) => {
    const y = i * rowH + rowH / 2;
    return `<g transform="translate(16,${y})" color="#333">${symbolSvg(id)}</g>`
      + `<text x="36" y="${y + 5}" font-size="14" fill="#333">${escapeXml(STITCHES[id].name)}</text>`;
  }).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" class="legend" width="240" height="${h}" viewBox="0 0 240 ${h}">${rows}</svg>`;
}
