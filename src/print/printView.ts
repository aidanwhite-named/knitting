import { escapeXml, renderLegend } from '../chart/symbols';
import { expandOps } from '../model/counts';
import { JOINED_NOTE } from '../model/stitches';
import type { Part, Pattern, StitchId } from '../model/types';
import { formatPart } from '../text/format';
import { chartSvg } from '../ui/previewPanel';

const esc = escapeXml;

const CSS = `
@page { size: A4; margin: 16mm; }
body { font-family: "Pretendard", "Apple SD Gothic Neo", "Malgun Gothic", sans-serif; color: #222; font-size: 11pt; line-height: 1.55; }
h1 { font-size: 20pt; margin: 0 0 8pt; }
h2 { font-size: 14pt; margin: 18pt 0 6pt; padding-bottom: 3pt; border-bottom: 1.5pt solid #c8643b; }
h3 { font-size: 11pt; margin: 10pt 0 4pt; color: #555; }
ul.materials { padding-left: 16pt; margin: 4pt 0; }
.swatch { display: inline-block; width: 10pt; height: 10pt; border-radius: 50%; border: .5pt solid #999; vertical-align: -1pt; margin-right: 3pt; }
.part { break-inside: avoid-page; }
.visuals { display: flex; gap: 12pt; align-items: flex-start; flex-wrap: wrap; }
.visuals img { width: 55mm; height: auto; border: .5pt solid #ddd; border-radius: 4pt; }
.visuals .chart svg { max-width: 110mm; height: auto; }
pre.written { font-family: inherit; white-space: pre-wrap; background: #faf7f2; padding: 6pt 8pt; border-radius: 4pt; margin: 6pt 0; }
.note { color: #555; background: #f5f1ea; padding: 4pt 8pt; border-radius: 4pt; }
.legend svg { max-width: 100%; }
`;

function usedStitches(p: Pattern): StitchId[] {
  return [...new Set(p.parts.flatMap((part) => part.rounds.flatMap((r) => expandOps(r.ops).map((s) => s.stitch))))];
}

/** Written rounds for print: the canonical part text without its [name] header and 맺음형 line. */
function writtenPattern(part: Part, p: Pattern): string {
  return formatPart(part, p).split('\n')
    .filter((l, i) => i !== 0 && l !== '맺음형')
    .map((l) => l.replace(/ #실:(\S+)/, ' ($1실)').replace(/ #메모:(.*)$/, ' — $1'))
    .join('\n');
}

export function buildPrintHtml(p: Pattern, snapshots: Record<string, string>): string {
  const yarns = p.yarns.map((y) => {
    const extra = [y.weight, y.amount].filter(Boolean).map((s) => esc(s!)).join(', ');
    return `<li><span class="swatch" style="background:${esc(y.colorHex)}"></span>${esc(y.label)}실 — ${esc(y.name || '(이름 없음)')}${extra ? ` (${extra})` : ''}</li>`;
  }).join('');
  const materials = [
    yarns,
    p.toolSize ? `<li>바늘 호수: ${esc(p.toolSize)}</li>` : '',
    p.tools ? `<li>부자재: ${esc(p.tools)}</li>` : '',
  ].join('');

  const parts = p.parts.map((part) => {
    const snap = snapshots[part.id];
    return `<section class="part"><h2>${esc(part.name)}</h2>`
      + (part.joinMode === 'joined' ? `<p class="note">${esc(JOINED_NOTE)}</p>` : '')
      + `<div class="visuals">${snap ? `<img src="${esc(snap)}" alt="${esc(part.name)} 3D 미리보기">` : ''}`
      + `<div class="chart">${chartSvg(p, part)}</div></div>`
      + `<pre class="written">${esc(writtenPattern(part, p))}</pre></section>`;
  }).join('');

  return '<!doctype html><html lang="ko"><head><meta charset="utf-8">'
    + `<title>${esc(p.name)}</title><style>${CSS}</style></head><body>`
    + `<h1>${esc(p.name)}</h1>`
    + `<h3>재료</h3><ul class="materials">${materials}</ul>`
    + `<h3>게이지</h3><p>10cm = ${p.gauge.stitchesPer10cm}코 × ${p.gauge.rowsPer10cm}단</p>`
    + `<h3>기호 설명</h3><div class="legend">${renderLegend(usedStitches(p))}</div>`
    + parts
    + (p.notes ? `<h3>메모</h3><p>${esc(p.notes).replace(/\n/g, '<br>')}</p>` : '')
    + '</body></html>';
}
