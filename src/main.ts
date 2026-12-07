import './styles.css';
import { newPattern } from './model/types';
import { mountClickEditor } from './ui/clickEditor';
import { mountTextEditor } from './ui/textEditor';
import { mountPreview } from './ui/previewPanel';
import { buildLayout } from './ui/layout';
import { mountPartTabs } from './ui/partTabs';
import { mountPatternInfo } from './ui/patternInfo';
import { createStore } from './ui/state';
import { mountTopBar } from './ui/topBar';
import { printPattern } from './print/print';
import { printIssues } from './print/printIssues';
import { bootPattern } from './ui/boot';
import { registerSW } from './pwa/register';

const store = (() => {
  try {
    return createStore(bootPattern());
  } catch {
    return createStore(newPattern('crochet'));
  }
})();
const L = buildLayout(document.getElementById('app')!, store);
mountTopBar(L.top, store, {
  print: () => {
    const p = store.get().pattern;
    const n = printIssues(p);
    if (n > 0 && !window.confirm(`코 수 경고나 텍스트 오류가 ${n}개 있어요. 그래도 인쇄할까요?`)) return;
    printPattern(p);
  },
});
mountPatternInfo(L.info, store);
mountPartTabs(L.parts, store);
mountClickEditor(L.click, store);
mountTextEditor(L.text, store);
mountPreview(L.preview3d, L.chart, store);

document.addEventListener('keydown', (e) => {
  if (!(e.ctrlKey || e.metaKey)) return;
  const tag = (e.target as HTMLElement).tagName;
  if (tag === 'TEXTAREA' || (tag === 'INPUT' && (e.target as HTMLInputElement).type === 'text')) return;
  const k = e.key.toLowerCase();
  if (k === 'z' && !e.shiftKey) { e.preventDefault(); store.undo(); }
  else if (k === 'y' || (k === 'z' && e.shiftKey)) { e.preventDefault(); store.redo(); }
});

registerSW();
