import { readFileSync } from 'node:fs';

describe('GitHub Pages workflow', () => {
  const yml = readFileSync('.github/workflows/deploy.yml', 'utf8');
  it('tests, builds and deploys dist', () => {
    for (const s of ['npm test', 'npm run build', 'path: dist', 'actions/deploy-pages', 'branches: [master]']) {
      expect(yml).toContain(s);
    }
  });
});
