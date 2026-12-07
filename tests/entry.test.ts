import { readFileSync } from 'node:fs';

test('the source index.html tells file:// visitors which file to open', () => {
  const html = readFileSync('index.html', 'utf8');
  const app = /<div id="app">([\s\S]*?)<\/div>\s*<script/.exec(html)?.[1] ?? '';
  expect(app).toContain('dist/index.html');
  expect(app).toContain('개발용');
});
