import { existsSync, readFileSync } from 'node:fs';
import { shouldRegisterSW } from '../../src/pwa/register';
import { strategyFor } from '../../src/pwa/strategy';

const PNG_SIG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

test('manifest describes an installable standalone app', () => {
  const m = JSON.parse(readFileSync('public/manifest.webmanifest', 'utf8'));
  expect(m.name).toBe('원형뜨기 도안 에디터');
  expect(m.short_name).toBe('도안 에디터');
  expect(m.start_url).toBe('./');
  expect(m.scope).toBe('./');
  expect(m.display).toBe('standalone');
  expect(m.lang).toBe('ko');
  const sizes = m.icons.map((i: { sizes: string }) => i.sizes);
  expect(sizes).toContain('192x192');
  expect(sizes).toContain('512x512');
  expect(m.icons.some((i: { purpose?: string }) => i.purpose === 'maskable')).toBe(true);
  for (const icon of m.icons) {
    expect(icon.src.startsWith('./')).toBe(true);
    const file = `public/${icon.src.slice(2)}`;
    expect(existsSync(file), file).toBe(true);
    expect([...readFileSync(file).subarray(0, 8)]).toEqual(PNG_SIG);
  }
});

test('service worker registers only over http(s)', () => {
  expect(shouldRegisterSW('http:')).toBe(true);
  expect(shouldRegisterSW('https:')).toBe(true);
  expect(shouldRegisterSW('file:')).toBe(false);
});

test('fetch strategy: pages network-first, static assets cache-first, others passthrough', () => {
  const scope = new URL('https://aidanwhite-named.github.io/knitting/');
  expect(strategyFor(new URL('https://aidanwhite-named.github.io/knitting/'), 'navigate', scope)).toBe('network-first');
  expect(strategyFor(new URL('https://aidanwhite-named.github.io/knitting/icons/icon-192.png'), 'no-cors', scope)).toBe('cache-first');
  expect(strategyFor(new URL('https://aidanwhite-named.github.io/knitting/manifest.webmanifest'), 'cors', scope)).toBe('cache-first');
  expect(strategyFor(new URL('https://aidanwhite-named.github.io/knitting/ocr/worker.min.js'), 'cors', scope)).toBe('cache-first');
  expect(strategyFor(new URL('https://example.com/x.png'), 'no-cors', scope)).toBe('passthrough');
  expect(strategyFor(new URL('https://aidanwhite-named.github.io/other/'), 'navigate', scope)).toBe('passthrough');
});

test('sw.js implements the same strategies', () => {
  const sw = readFileSync('public/sw.js', 'utf8');
  expect(sw).toMatch(/const CACHE = 'knit-editor-v\d+'/);
  expect(sw).toContain("request.mode === 'navigate'");
  expect(sw).toContain('networkFirst');
  expect(sw).toContain('cacheFirst');
  expect(sw).toContain("rel.startsWith('ocr/')");
  // Pages sends max-age=600; navigations must revalidate or a deploy stays invisible for 10 min.
  expect(sw).toContain("cache: 'no-cache'");
});

test('index.html links the manifest and iOS icon', () => {
  const html = readFileSync('index.html', 'utf8');
  expect(html).toContain('<link rel="manifest" href="./manifest.webmanifest"');
  expect(html).toContain('<link rel="apple-touch-icon" href="./icons/apple-touch-icon.png"');
  expect(html).toContain('<meta name="theme-color" content="#c8643b"');
});
