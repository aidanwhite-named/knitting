# PWA + Mobile Implementation Plan

> Inline execution (superpowers:executing-plans), TDD per task.

**Goal:** Installable, offline-capable PWA on GitHub Pages with a phone-friendly layout, without breaking file:// use or the desktop layout.

**Spec:** `docs/superpowers/specs/2026-12-07-pwa-mobile-design.md`

## Global Constraints
- All asset paths are relative (`./…`); the site lives under `/knitting/`.
- The service worker is registered only when `location.protocol` is `http:` or `https:`.
- The mobile breakpoint is `max-width: 767px`. The desktop layout at ≥768px is unchanged.
- UI strings are Korean.

## Review Focus
1. Stale cache after deploy: navigation must be network-first (tested on the `sw.js` fetch strategy helper).
2. file:// still works: no SW registration (`shouldRegisterSW('file:') === false`).
3. A dialog cancelled with Esc or the 취소 button resolves `null` and makes no edit.

### Task 1: PWA assets
- Create `scripts/make-icons.mjs` (pure Node + zlib PNG writer) → `public/icons/icon-192.png`, `icon-512.png`, `maskable-512.png`, `apple-touch-icon.png` (180).
- Create `public/manifest.webmanifest` and `public/sw.js` (exports nothing; uses `self`). Put the strategy decision in `src/pwa/strategy.ts`: `strategyFor(url: URL, mode: string, scope: URL): 'network-first' | 'cache-first' | 'passthrough'`. `sw.js` inlines the same rule: navigate → network-first, same-scope static (`/icons/`, `manifest.webmanifest`) → cache-first, anything else → passthrough.
- Create `src/pwa/register.ts`: `shouldRegisterSW(protocol: string): boolean` and `registerSW(): void`.
- Modify `index.html`: manifest link, theme-color, apple-touch-icon, apple meta.
- Tests `tests/pwa/pwa.test.ts`:
  - The manifest parses, has name/short_name/start_url `./`, display standalone, 192 & 512 icons, and a maskable icon.
  - Every icon file exists and starts with the PNG signature.
  - `shouldRegisterSW`: `http:`/`https:` → true, `file:` → false.
  - `strategyFor`: navigate → network-first; `icons/icon-192.png` → cache-first; cross-origin → passthrough.
  - `sw.js` contains the cache-name version and both strategies (guards against drift).
  - `index.html` links `./manifest.webmanifest` and `./icons/apple-touch-icon.png`.

### Task 2: In-app text dialog
- Create `src/ui/dialog.ts`: `askText(title: string, initial?: string, hint?: string): Promise<string | null>`, built on `<dialog>` with buttons 확인/취소; Enter confirms and Esc cancels.
- Replace `window.prompt` in `partTabs.ts` (add/rename) and `clickEditor.ts` (반복 묶기).
- Tests `tests/ui/dialog.test.ts`: confirm resolves the trimmed value, cancel resolves null, and the dialog element is removed afterwards. The add-part flow uses `askText` (no `prompt` calls).

### Task 3: Mobile layout
- AppState gains `mobilePane: 'edit' | 'preview'` (default `'edit'`).
- `layout.ts`: add `<nav class="mobile-nav">` with buttons `data-mobile="edit"` 편집 and `data-mobile="preview"` 미리보기, and set `data-mobile-pane` on `<main>`.
- `topBar.ts`: move secondary actions into `<details class="more"><summary>⋯</summary>…</details>`. On desktop, CSS shows them inline.
- `patternInfo.ts`: wrap the content in `<details class="info-details" open>`. On mobile, `main.ts` removes `open` at startup when `matchMedia('(max-width: 767px)')` matches.
- CSS media query for <768px: single column, show only the active pane, sticky bottom nav, 44px targets, 16px inputs, canvas `touch-action: none`.
- Tests `tests/ui/mobile.test.ts`: clicking 미리보기 sets `mobilePane` and `main[data-mobile-pane="preview"]`; the top-bar menu still contains export/import/save buttons inside `details.more`.

### Task 4: GitHub Pages workflow
- `.github/workflows/deploy.yml`: on push to master and workflow_dispatch. Permissions: pages write, id-token write. Steps: checkout → setup-node 22 + npm cache → `npm ci` → `npm test` → `npm run build` → upload-pages-artifact (dist) → deploy-pages.
- Test: the yaml text contains `npm test`, `npm run build`, `path: dist`, and `actions/deploy-pages`.

### Task 5: Verify
- `npm test`, `npm run build`. Check that dist contains manifest, sw.js and icons.
- Browser pane on `vite preview` at mobile 375×812: the bottom nav switches panes, the dialog works, and the SW registers on localhost. Desktop layout unchanged.
- README: install instructions (Windows/Android/iPhone).
