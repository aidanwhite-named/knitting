import './styles.css';
import { newPattern } from './model/types';
import { listPatterns, loadPattern, savePattern } from './store/storage';
import { mountClickEditor } from './ui/clickEditor';
import { mountTextEditor } from './ui/textEditor';
import { mountPreview } from './ui/previewPanel';
import { buildLayout } from './ui/layout';
import { mountPartTabs } from './ui/partTabs';
import { mountPatternInfo } from './ui/patternInfo';
import { createStore } from './ui/state';
import { mountTopBar, toast } from './ui/topBar';

function initialPattern() {
  for (const entry of listPatterns()) {
    const p = loadPattern(entry.id);
    if (p) return p;
  }
  const p = newPattern('crochet');
  savePattern(p);
  return p;
}

const store = createStore(initialPattern());
const L = buildLayout(document.getElementById('app')!, store);
mountTopBar(L.top, store, { print: () => toast('인쇄 기능을 준비 중이에요') });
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
