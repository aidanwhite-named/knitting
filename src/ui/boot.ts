import { newPattern, type Pattern } from '../model/types';
import { listPatterns, loadPattern, savePattern } from '../store/storage';

/** Pattern to open at startup: the newest stored one that loads, else a fresh crochet pattern. */
export function bootPattern(): Pattern {
  try {
    for (const entry of listPatterns()) {
      const p = loadPattern(entry.id);
      if (p) return p;
    }
  } catch {
    // unreadable storage: fall through to a new pattern
  }
  const p = newPattern('crochet');
  try { savePattern(p); } catch { /* storage full or blocked */ }
  return p;
}
