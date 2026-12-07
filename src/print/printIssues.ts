import { countPart } from '../model/counts';
import type { Pattern } from '../model/types';
import { errorsFor } from '../ui/textSync';

/** Number of stitch-count warnings plus text errors — checked before printing a sale copy. */
export function printIssues(p: Pattern): number {
  const warnings = p.parts.reduce((n, part) => n + countPart(part, p.craft).reduce((m, r) => m + r.warnings.length, 0), 0);
  return warnings + errorsFor(p).length;
}
