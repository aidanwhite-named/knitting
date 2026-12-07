import type { Pattern } from '../model/types';
import { formatPattern } from '../text/format';
import { parsePattern, type LineError } from '../text/parse';

/**
 * Applies typed text: parts are replaced by the parse result (valid rounds only, so the
 * preview stays live) and the raw text is kept as sourceText. Ids are reused by position
 * so the selected part/round survives each keystroke.
 */
export function applyText(p: Pattern, text: string): { pattern: Pattern; errors: LineError[] } {
  const { parts, errors } = parsePattern(text, p.craft, p.yarns);
  parts.forEach((part, i) => {
    const old = p.parts[i];
    if (!old) return;
    part.id = old.id;
    part.rounds.forEach((r, j) => {
      if (old.rounds[j]) r.id = old.rounds[j].id;
    });
  });
  return { pattern: { ...structuredClone(p), parts, sourceText: text }, errors };
}

/** Errors in the text the user typed (empty once the text has been canonicalized away). */
export function errorsFor(p: Pattern): LineError[] {
  return p.sourceText !== undefined ? parsePattern(p.sourceText, p.craft, p.yarns).errors : [];
}

/** Text to show: the user's raw text while it still has errors, otherwise the canonical form. */
export function textFor(p: Pattern): string {
  if (errorsFor(p).length) return p.sourceText!;
  return formatPattern(p);
}
