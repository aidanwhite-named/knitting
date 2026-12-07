import { renderGridChart } from '../chart/grid';
import { renderRadialChart } from '../chart/radial';
import { renderLegend } from '../chart/symbols';
import { expandOps } from '../model/counts';
import type { Part, Pattern, StitchId } from '../model/types';
import { computeProfile } from '../sim/profile';
import { Viewer } from '../sim/viewer';
import { h, on } from './dom';
import { currentPart, type Store } from './state';
import { safeFileName, toast } from './topBar';

export const APPROX_NOTE = '3D 미리보기는 코 수 기반 근사치예요';
const DEFAULT_COLOR = '#e8b4b8';

export function roundColors(p: Pattern, part: Part): string[] {
  const fallback = p.yarns[0]?.colorHex ?? DEFAULT_COLOR;
  return part.rounds.map((r) => p.yarns.find((y) => y.id === r.yarnId)?.colorHex ?? fallback);
}

export function usedStitches(part: Part): StitchId[] {
  return [...new Set(part.rounds.flatMap((r) => expandOps(r.ops).map((s) => s.stitch)))];
}

export function chartSvg(p: Pattern, part: Part, highlightRound?: number): string {
  const opts = { highlightRound, yarns: p.yarns };
  return p.craft === 'crochet' ? renderRadialChart(part, opts) : renderGridChart(part, opts);
}

const round1 = (n: number) => (Math.round(n * 10) / 10).toFixed(1);

export function mountPreview(
  threeEl: HTMLElement, chartEl: HTMLElement, store: Store,
  schedule: (fn: () => void) => void = (fn) => requestAnimationFrame(fn),
): void {
  threeEl.classList.add('preview-3d');
  chartEl.classList.add('preview-chart');
  const canvasBox = h('div', { class: 'canvas-box' });
  const empty = h('div', { class: 'empty-3d' }, '단을 추가하면 3D 모양이 보여요');
  const info = h('div', { class: 'dims' });
  threeEl.replaceChildren(canvasBox, empty, info);

  let viewer: Viewer | null = null;
  try {
    viewer = new Viewer(canvasBox);
  } catch {
    canvasBox.append(h('p', { class: 'note' }, '이 브라우저에서는 3D를 표시할 수 없어요 (WebGL 미지원).'));
  }

  const chartBody = h('div', { class: 'chart-body' });
  const legendBox = h('div', { class: 'legend-box' });
  chartEl.replaceChildren(
    h('div', { class: 'chart-actions' },
      h('button', { type: 'button', 'data-action': 'save-svg' }, 'SVG 저장'),
      h('button', { type: 'button', 'data-action': 'save-png' }, 'PNG 저장')),
    chartBody,
    h('h4', {}, '기호 설명'),
    legendBox,
  );

  let pending = false;
  const draw = () => {
    pending = false;
    const s = store.get();
    const part = currentPart(s);
    const idx = s.roundId ? part.rounds.findIndex((r) => r.id === s.roundId) : -1;
    const hl = idx >= 0 ? idx + 1 : undefined;

    if (s.rightTab === '3d') {
      const prof = computeProfile(part, s.pattern.craft, s.pattern.gauge);
      const has = part.rounds.length > 0;
      empty.hidden = has;
      viewer?.update(prof, roundColors(s.pattern, part), hl);
      const dims = has ? [h('div', { class: 'dim-line' }, `높이 ${round1(prof.heightCm)}cm · 최대 지름 ${round1(prof.maxDiameterCm)}cm`)] : [];
      info.replaceChildren(
        ...dims,
        ...prof.warnings.map((w) => h('div', { class: 'warn-text' }, `⚠ ${w}`)),
        h('div', { class: 'note' }, APPROX_NOTE),
      );
    } else {
      chartBody.innerHTML = chartSvg(s.pattern, part, hl);
      legendBox.innerHTML = renderLegend(usedStitches(part));
    }
  };
  const request = () => {
    if (pending) return;
    pending = true;
    schedule(draw);
  };

  on(chartEl, 'click', '[data-action="save-svg"]', () => {
    const s = store.get();
    const part = currentPart(s);
    downloadBlob(`${safeFileName(s.pattern.name)}-${safeFileName(part.name)}.svg`,
      new Blob([chartSvg(s.pattern, part)], { type: 'image/svg+xml' }));
  });
  on(chartEl, 'click', '[data-action="save-png"]', async () => {
    const s = store.get();
    const part = currentPart(s);
    try {
      const blob = await svgToPng(chartSvg(s.pattern, part), 2);
      downloadBlob(`${safeFileName(s.pattern.name)}-${safeFileName(part.name)}.png`, blob);
    } catch {
      toast('PNG로 저장하지 못했어요', 'error');
    }
  });

  store.subscribe(request);
  draw();
}

function downloadBlob(filename: string, blob: Blob): void {
  const url = URL.createObjectURL(blob);
  const a = h('a', { href: url, download: filename });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function svgToPng(svg: string, scale: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const m = /width="([\d.]+)" height="([\d.]+)"/.exec(svg);
    const w = m ? Number(m[1]) : 800;
    const hgt = m ? Number(m[2]) : 800;
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = Math.ceil(w * scale);
      canvas.height = Math.ceil(hgt * scale);
      const ctx = canvas.getContext('2d');
      if (!ctx) { reject(new Error('no canvas')); return; }
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('toBlob failed'))), 'image/png');
    };
    img.onerror = () => reject(new Error('svg load failed'));
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  });
}
