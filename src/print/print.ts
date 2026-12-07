import type { Pattern } from '../model/types';
import { computeProfile } from '../sim/profile';
import { Viewer } from '../sim/viewer';
import { roundColors } from '../ui/previewPanel';
import { buildPrintHtml } from './printView';

/** Renders a 3D snapshot per part off-screen. Parts with no rounds get none. */
export function snapshotParts(p: Pattern): Record<string, string> {
  const out: Record<string, string> = {};
  const box = document.createElement('div');
  box.style.cssText = 'position:fixed;left:-10000px;top:0;width:600px;height:600px;';
  document.body.append(box);
  let viewer: Viewer | null = null;
  try {
    for (const part of p.parts) {
      if (!part.rounds.length) continue;
      viewer?.dispose();
      box.replaceChildren();
      viewer = new Viewer(box);
      viewer.update(computeProfile(part, p.craft, p.gauge), roundColors(p, part));
      out[part.id] = viewer.toDataURL();
    }
  } catch {
    // WebGL unavailable: print without 3D images.
  } finally {
    viewer?.dispose();
    box.remove();
  }
  return out;
}

/** Opens the browser print dialog for the pattern's print page (save as PDF from there). */
export function printPattern(p: Pattern): void {
  const html = buildPrintHtml(p, snapshotParts(p));
  const frame = document.createElement('iframe');
  frame.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;';
  frame.setAttribute('aria-hidden', 'true');
  document.body.append(frame);
  frame.addEventListener('load', () => {
    const w = frame.contentWindow;
    if (!w) return;
    w.focus();
    w.print();
    setTimeout(() => frame.remove(), 60_000);
  }, { once: true });
  frame.srcdoc = html;
}
