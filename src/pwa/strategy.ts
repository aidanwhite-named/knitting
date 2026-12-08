export type FetchStrategy = 'network-first' | 'cache-first' | 'passthrough';

/**
 * Mirrors the rule in public/sw.js (kept in sync by tests/pwa/pwa.test.ts):
 * pages are network-first so a deploy shows up immediately and still open offline;
 * icons, the manifest and the OCR engine (ocr/) are cache-first; everything else is left to the network.
 */
export function strategyFor(url: URL, mode: string, scope: URL): FetchStrategy {
  if (url.origin !== scope.origin || !url.pathname.startsWith(scope.pathname)) return 'passthrough';
  if (mode === 'navigate') return 'network-first';
  const rel = url.pathname.slice(scope.pathname.length);
  if (rel.startsWith('icons/') || rel.startsWith('ocr/') || rel === 'manifest.webmanifest') return 'cache-first';
  return 'passthrough';
}
