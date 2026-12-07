/**
 * Normalizes pasted pattern text: full-width characters to ASCII (NFKC),
 * multiplication-sign variants to ×, tabs to spaces, trailing whitespace trimmed.
 */
export function normalizeText(s: string): string {
  return s
    .replace(/\r\n?/g, '\n')
    .normalize('NFKC')
    .replace(/[✕✖╳]/g, '×')
    .replace(/[~～〜]/g, '~')
    .replace(/[\t 　]/g, ' ')
    .split('\n')
    .map((line) => line.replace(/ {2,}/g, ' ').trimEnd())
    .join('\n');
}
