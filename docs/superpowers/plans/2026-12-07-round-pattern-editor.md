# 원형뜨기 도안 에디터 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A single-HTML-file browser app for designing crochet and knit in-the-round patterns. You enter rounds by clicking or typing, and it checks stitch counts, previews the 3D shape live, generates symbol charts, and prints a Korean pattern ready for sale.

**Architecture:** Pure TypeScript domain modules (model, counts, text parser/formatter, profile simulation, chart SVG, storage, history) are fully unit-tested. On top of them sits a thin vanilla-DOM UI driven by one observable app state. Three.js renders the lathe-shaped preview. Vite with `vite-plugin-singlefile` inlines everything into `dist/index.html`.

**Tech Stack:** Node 22, Vite 6, TypeScript 5 (strict), Vitest 3 (+ happy-dom for DOM tests), Three.js (OrbitControls), vite-plugin-singlefile.

**Spec:** `docs/superpowers/specs/2026-12-07-round-pattern-editor-design.md`

## Global Constraints

- Every visible UI string and every printed string is **Korean**. English abbreviations are accepted only as text input.
- The start ring is shown as **"원형코"**. The parser accepts `원형코` and `매직링`.
- Default `joinMode` is **`'spiral'`**. `'joined'` is optional. In joined mode, the leading `ch` and trailing `slst` of a round are not counted, and the app tells the user so with this exact text (constant `JOINED_NOTE` in `src/model/stitches.ts`): `맺음형: 단 시작의 기둥 사슬과 끝의 맺음 빼뜨기는 코 수에 세지 않아요`. It appears next to the 나선형/맺음형 toggle whenever 맺음형 is selected, and at the top of that part's section in the printout.
- Oval start (사슬 기초코) is not supported in v1, and the app tells the user so:
  - The start menu shows a disabled item "타원 시작(사슬 기초코) — 다음 버전에서 지원 예정".
  - The parser reports "타원 시작은 아직 지원하지 않아요(다음 버전 예정)" on such lines.
- The yarn list and the hook/needle size are shown in the pattern-info header and in the printout's "재료" section.
- The app shows the note "3D 미리보기는 코 수 기반 근사치예요" next to the 3D view.
- The build output is one file, `dist/index.html`, that works when opened via `file://`. There is no server and no network at runtime.
- Persistence uses localStorage (keys prefixed `knit-editor:`) plus JSON export/import.
- Stitch counts must be correct. A wrong count is the top failure.

## Review Focus

1. **Empty part or zero rounds:** the 3D view, chart and print render an empty state without throwing. Tests are in Task 4 (`emptyPart`) and Task 5 (`emptyChart`).
2. **Pasted text with full-width characters or stray spacing** (`（X，V）×６`, `3단 ： …`, tabs, blank lines): it parses the same as the ASCII form. The test is in Task 3 (`normalizesFullWidth`).
3. **A middle round with a parse error:** the other rounds still parse. Counting continues from the last valid round, and the preview shows the valid rounds. Tests are in Task 3 (`keepsValidRoundsAroundError`) and Task 2 (count chain).
4. **A large pattern (100 rounds × 120 stitches):** the chart and profile compute in under 300 ms, so typing stays live. The test is in Task 5 (`largeChartFast`).
5. **Corrupt localStorage entry or invalid JSON import:** the app shows a Korean error and keeps running. The other patterns still load. Tests are in Task 6 (`importRejectsGarbage`, `listSkipsCorrupt`).

---

## File Structure

```
package.json, tsconfig.json, vite.config.ts, index.html
src/main.ts                    bootstraps UI
src/model/types.ts             all domain types
src/model/stitches.ts          stitch library + alias lookup
src/model/counts.ts            stitch-count engine
src/model/edit.ts              pure edit reducers used by click editor
src/text/normalize.ts          full-width → ASCII, whitespace
src/text/parse.ts              text → Pattern parts + line errors
src/text/format.ts             Pattern → canonical text
src/sim/profile.ts             rounds → (r,z) profile + dimensions
src/sim/viewer.ts              Three.js scene (not unit-tested)
src/chart/symbols.ts           SVG symbol paths per stitch
src/chart/radial.ts            concentric crochet chart SVG
src/chart/grid.ts              knit tube grid chart SVG
src/store/storage.ts           localStorage + JSON import/export
src/store/history.ts           undo/redo
src/ui/state.ts                observable app state
src/ui/*.ts                    DOM components (Tasks 7–9)
src/print/printView.ts         print page HTML
src/styles.css
tests/**/*.test.ts             mirrors src/
```

---

### Task 1: Scaffold, domain types, stitch library

**Files:**
- Create: `package.json`, `tsconfig.json`, `vite.config.ts`, `index.html`, `src/main.ts`, `src/model/types.ts`, `src/model/stitches.ts`, `.gitignore`
- Test: `tests/model/stitches.test.ts`

**Interfaces:**
- Produces (`src/model/types.ts`):
```ts
export type Craft = 'crochet' | 'knit';
export type StitchId = 'ch'|'slst'|'sc'|'hdc'|'dc'|'tr'|'inc'|'dec'|'invdec'
                     | 'k'|'p'|'m1r'|'m1l'|'kfb'|'k2tog'|'ssk'|'yo';
export interface Gauge { stitchesPer10cm: number; rowsPer10cm: number }
export interface Yarn { id: string; label: string; name: string; colorHex: string; weight?: string; amount?: string }
export interface StartSpec { type: 'magicRing' | 'chainRing' | 'castOn'; count?: number }
export interface StitchOp { kind: 'stitch'; stitch: StitchId; times: number; mod?: 'BLO' | 'FLO' }
export interface RepeatGroup { kind: 'repeat'; ops: Op[]; times: number }
export type Op = StitchOp | RepeatGroup;
export interface Round { id: string; ops: Op[]; yarnId?: string; note?: string; expectedCount?: number }
export interface Part { id: string; name: string; start: StartSpec; joinMode: 'spiral' | 'joined'; rounds: Round[] }
export interface Pattern { version: 1; id: string; name: string; craft: Craft; gauge: Gauge;
  yarns: Yarn[]; toolSize: string; tools: string; notes: string; parts: Part[];
  sourceText?: string; updatedAt: number }
export function newId(): string            // crypto.randomUUID()
export function newPattern(craft: Craft): Pattern  // name "새 도안", gauge 20/20 (knit) or 20/22 (crochet), one part "파츠 1", magicRing 6 (crochet) / castOn 20 (knit), yarn A "#e8b4b8"
```
- Produces (`src/model/stitches.ts`):
```ts
export interface StitchDef { id: StitchId; craft: Craft; name: string; symbol: string;
  aliases: string[]; consumes: number; produces: number; height: number }
export const STITCHES: Record<StitchId, StitchDef>
export function stitchesFor(craft: Craft): StitchDef[]
export function findStitch(token: string, craft: Craft): StitchDef | undefined // case-insensitive for latin, exact for Hangul; craft-scoped
export const JOINED_NOTE = '맺음형: 단 시작의 기둥 사슬과 끝의 맺음 빼뜨기는 코 수에 세지 않아요';
```

Stitch table (copy exactly; `symbol` is the display character for the palette and the text formatter; the first alias is canonical text output):

| id | craft | name | symbol | aliases | consumes→produces | height |
|---|---|---|---|---|---|---|
| ch | crochet | 사슬뜨기 | ○ | ○, 사슬, 사슬뜨기, 사, ch | 0→1 | 0.5 |
| slst | crochet | 빼뜨기 | ● | ●, 빼뜨기, 빼, sl st, slst, ss | 1→1 | 0.3 |
| sc | crochet | 짧은뜨기 | X | X, 짧은뜨기, 짧, sc | 1→1 | 1 |
| hdc | crochet | 긴뜨기 | T | T, 긴뜨기, 긴, hdc | 1→1 | 1.5 |
| dc | crochet | 한길긴뜨기 | 장 | 장, 한길긴뜨기, 한길, T̄, dc | 1→1 | 2 |
| tr | crochet | 두길긴뜨기 | 장장 | 장장, 두길긴뜨기, 두길, tr | 1→1 | 3 |
| inc | crochet | 짧은뜨기 늘려뜨기 | V | V, 늘림, 늘, 늘려뜨기, 짧은뜨기 늘려뜨기, inc | 1→2 | 1 |
| dec | crochet | 짧은뜨기 2코 모아뜨기 | A | A, 줄임, 줄, 모아뜨기, 짧은뜨기 2코 모아뜨기, dec, sc2tog | 2→1 | 1 |
| invdec | crochet | 투명줄임 | Â | Â, 투명줄임, 투줄, invdec | 2→1 | 1 |
| k | knit | 겉뜨기 | ㅣ | ㅣ, 겉뜨기, 겉, k | 1→1 | 1 |
| p | knit | 안뜨기 | ㅡ | ㅡ, 안뜨기, 안, p | 1→1 | 1 |
| m1r | knit | 오른코 늘리기 | M1R | M1R, 오른코 늘리기, 오른늘림, m1r | 0→1 | 1 |
| m1l | knit | 왼코 늘리기 | M1L | M1L, 왼코 늘리기, 왼늘림, m1l | 0→1 | 1 |
| kfb | knit | 앞뒤 늘리기 | KFB | KFB, 앞뒤 늘리기, 앞뒤늘림, kfb | 1→2 | 1 |
| k2tog | knit | 왼코 겹치기 | ⋌ | ⋌, 왼코 겹치기, 왼겹, k2tog | 2→1 | 1 |
| ssk | knit | 오른코 겹치기 | ⋋ | ⋋, 오른코 겹치기, 오겹, ssk | 2→1 | 1 |
| yo | knit | 바늘비우기 | ○ | ○, 바늘비우기, 걸기코, yo | 0→1 | 1 |

- [ ] **Step 1:** Run `git init`, `npm init -y`, then `npm i -D vite typescript vitest happy-dom vite-plugin-singlefile @types/three` and `npm i three`. Add scripts `dev`, `build` (`tsc --noEmit && vite build`), and `test` (`vitest run`). Configure `vite.config.ts` with `viteSingleFile()` and `test: { environment: 'happy-dom' }`, and set `tsconfig` to strict mode. `.gitignore`: `node_modules`, `dist`.
- [ ] **Step 2: Write the failing test** `tests/model/stitches.test.ts`:
```ts
test('findStitch resolves aliases per craft', () => {
  expect(findStitch('짧', 'crochet')?.id).toBe('sc');
  expect(findStitch('SC', 'crochet')?.id).toBe('sc');
  expect(findStitch('x', 'crochet')?.id).toBe('sc');
  expect(findStitch('○', 'crochet')?.id).toBe('ch');
  expect(findStitch('○', 'knit')?.id).toBe('yo');
  expect(findStitch('k2tog', 'crochet')).toBeUndefined();
  expect(findStitch('sl st', 'crochet')?.id).toBe('slst');
});
test('inc and dec counts', () => {
  expect([STITCHES.inc.consumes, STITCHES.inc.produces]).toEqual([1, 2]);
  expect([STITCHES.dec.consumes, STITCHES.dec.produces]).toEqual([2, 1]);
});
test('newPattern defaults', () => {
  const p = newPattern('crochet');
  expect(p.parts[0].start).toEqual({ type: 'magicRing', count: 6 });
  expect(p.parts[0].joinMode).toBe('spiral');
});
```
- [ ] **Step 3:** Run `npm test`. Expected: FAIL (modules missing).
- [ ] **Step 4:** Implement `types.ts` and `stitches.ts` per the Interfaces block and the table.
- [ ] **Step 5:** Run `npm test`. Expected: PASS. Run `npm run build`. Expected: `dist/index.html` is created.
- [ ] **Step 6:** Commit: `feat: scaffold project, domain types and stitch library`.

---

### Task 2: Stitch-count engine

**Files:** Create `src/model/counts.ts`. Test: `tests/model/counts.test.ts`.

**Interfaces:**
- Consumes: Task 1 types, `STITCHES`.
- Produces:
```ts
export function expandOps(ops: Op[]): StitchOp[]           // flattens repeats, each with times=1
export interface RoundCount { roundIndex: number /* 1-based */; prevCount: number;
  consumed: number; produced: number; warnings: string[] }
export function countPart(part: Part, craft: Craft): RoundCount[]
export function startCount(start: StartSpec): number        // magicRing/chainRing → 0, castOn → count
```

Rules:
- Round 1 after `magicRing`/`chainRing` skips the consumption check.
- `prevCount` of round n+1 = `produced` of round n.
- In joined mode, a first op `ch` and a last op `slst` are excluded from both consumed and produced.
- Warning text (exact):
  - consumed < prev: `이전 단 ${prev}코 중 ${consumed}코만 사용했어요`
  - consumed > prev: `이전 단은 ${prev}코인데 ${consumed}코를 사용했어요`
  - expectedCount ≠ produced: `표시된 코 수 [${expected}]와 계산 결과 ${produced}코가 달라요`

- [ ] **Step 1: Write failing tests:**
  - `ballCounts`: magicRing 6. The rounds are `sc×6`, `inc×6`, `(sc,inc)×6`, `sc×18`, `(sc,dec)×6`, `dec×6`. Produced must be `[6,12,18,18,12,6]` with no warnings.
  - `shortRoundWarns`: prev 12, round `sc×10`. Warnings must equal `['이전 단 12코 중 10코만 사용했어요']`.
  - `expectedMismatchWarns`: `inc×6` with expectedCount 18. The warning text must match exactly.
  - `joinedIgnoresChAndSlst`: joined part, magicRing. Round 1 is `[ch, sc×6, slst]` and must produce 6. Round 2 is `[ch, inc×6, slst]` and must consume 6 and produce 12.
  - `castOnTube`: knit castOn 20 with 3 rounds of `k×20`. Every round must have prev 20, produced 20, and no warnings.
  - `nestedRepeats`: `((sc, inc)×2, sc)×3` must consume 9 and produce 15.
- [ ] **Step 2:** Run `npx vitest run tests/model/counts.test.ts`. Expected: FAIL.
- [ ] **Step 3:** Implement `counts.ts`.
- [ ] **Step 4:** Run tests. Expected: PASS.
- [ ] **Step 5:** Commit: `feat: stitch count engine with Korean warnings`.

---

### Task 3: Text parser and formatter

**Files:** Create `src/text/normalize.ts`, `src/text/parse.ts`, `src/text/format.ts`. Test: `tests/text/parse.test.ts`, `tests/text/format.test.ts`.

**Interfaces:**
- Consumes: Task 1 (`findStitch`, types, `newId`).
- Produces:
```ts
export function normalizeText(s: string): string   // NFKC, full-width parens/colon/×/digits → ASCII, tabs → space, trims line ends
export interface LineError { line: number /* 1-based */; message: string }
export interface ParseResult { parts: Part[]; errors: LineError[] }
export function parsePattern(text: string, craft: Craft, yarns: Yarn[]): ParseResult
export function formatPattern(p: Pattern): string
```

Grammar (line-based; blank lines ignored; `//` starts a comment):
- `[파츠 이름]` or `[이름]` starts a new part. Text before any header goes into a part named `파츠 1`.
- Start lines:
  - `원형코 N` / `매직링 N` / `원형코` (count optional) → magicRing.
  - `사슬고리 N` → chainRing.
  - `코잡기 N` / `cast on N` → castOn.
  - `사슬 기초코…` / `기초코 N` → error `타원 시작은 아직 지원하지 않아요(다음 버전 예정)`.
- `나선형` / `맺음형` set joinMode.
- Round lines: `^(?:(\d+)(?:\s*[~-]\s*(\d+))?\s*단|R(?:nd)?\s*(\d+)(?:\s*-\s*(\d+))?)\s*:?\s*(.*)$`.
  - A range `4~8단` expands to identical rounds (fresh ids).
  - Round numbers are informational. Rounds are taken in line order. A number that doesn't match its position produces a warning error `단 번호가 순서와 달라요 (n단 예상)`, but the round is still parsed.
- Round body suffixes:
  - `[N]` or `(N코)` at the end → expectedCount.
  - `#실:A` or `#색:A` → yarnId of the yarn whose label is `A`. An unknown label gives the error `실 A를 실 목록에서 찾을 수 없어요`.
  - `#메모:…` → note.
- Body items are split by top-level commas.
  - A group is `( … )` followed by `×N` | `xN` | `*N` | ` N회`.
  - Inside an item, a stitch token may have a count before or after it (`X 6`, `X6`, `6X`, `X×6`, `짧6`, `짧은뜨기 6코`).
  - A space-separated sequence without counts (`X V`) becomes several ops.
  - Prefixes `뒤:` / `blo ` → mod BLO, and `앞:` / `flo ` → mod FLO.
  - Stitch tokens resolve by longest-alias match via `findStitch`. An unknown token gives the error `'${tok}'은(는) 모르는 기호예요`.
- A round line with an error is **dropped** (not added). The rest of the text continues.

Formatter output (canonical, exact):
```
[머리]
원형코 6
1단: X 6 [6]
2단: V 6 [12]
3단: (X, V) ×6 [18]
4~8단: X 18 [18]
9단: (X, A) ×6 [12] #실:B
```
- Rules:
  - A single op prints as `SYMBOL N`. If N = 1, it prints `SYMBOL` alone.
  - A repeat prints as `(…) ×N`.
  - Consecutive rounds with equal ops/yarn/expected and no note collapse into a range.
  - `[N]` always prints the computed produced count.
  - A joined part adds a `맺음형` line after the start line.
  - BLO/FLO prints as `뒤:X` / `앞:X`.
  - Parts are separated by one blank line.

- [ ] **Step 1: Write failing tests** (`tests/text/parse.test.ts`):
  - `parsesBall`: the canonical sample above must give 9 rounds in part `머리` with yarnId of B on the last round.
  - `acceptsVariants`: `1단: 짧6`, `1단: 6X`, `1단: X×6`, `1단: 짧은뜨기 6코`, `1단: sc 6` must each give `[{kind:'stitch',stitch:'sc',times:6}]`. `2단: (X 2, V) 6회` must give a repeat of times 6.
  - `normalizesFullWidth`: `3단：（X，V）×６ ［18］` must equal the ASCII parse.
  - `magicRingAlias`: `매직링 6` must give `{type:'magicRing',count:6}`.
  - `ovalStartRejected`: `사슬 기초코 10` must give an error with the exact message at line 1.
  - `keepsValidRoundsAroundError`: three round lines where the middle is `2단: Q 6`. It must give 2 rounds and 1 error at line 2 with message `'Q'은(는) 모르는 기호예요`.
  - `bloPrefix`: `뒤:X 6` must give mod `'BLO'`.
- [ ] **Step 2: Write failing tests** (`tests/text/format.test.ts`):
  - `formatsCanonical`: format a constructed pattern; it must equal the canonical sample string exactly.
  - `roundTrip`: `stripIds(parsePattern(formatPattern(p)).parts)` must deep-equal `stripIds(p.parts)` for the ball pattern and for a joined knit tube.
- [ ] **Step 3:** Run tests. Expected: FAIL.
- [ ] **Step 4:** Implement `normalize.ts`, `parse.ts`, `format.ts`.
- [ ] **Step 5:** Run tests. Expected: PASS.
- [ ] **Step 6:** Commit: `feat: Korean pattern text parser and canonical formatter`.

---

### Task 4: 3D profile simulation

**Files:** Create `src/sim/profile.ts`. Test: `tests/sim/profile.test.ts`.

**Interfaces:**
- Consumes: `countPart`, `expandOps`, `STITCHES`.
- Produces:
```ts
export interface ProfilePoint { r: number; z: number; roundIndex: number }  // cm; roundIndex 0 = start
export interface Profile { points: ProfilePoint[]; heightCm: number; maxDiameterCm: number; warnings: string[] }
export function computeProfile(part: Part, craft: Craft, gauge: Gauge): Profile
```

Algorithm (spec 5.4):
- w = 10 / stitchesPer10cm.
- Round height hᵢ = (10 / rowsPer10cm) × max height of the round's stitches.
- Start point: r₀ = startCount × w / 2π (0 for rings), z₀ = 0.
- rᵢ = producedᵢ × w / 2π, Δr = rᵢ − rᵢ₋₁.
- If |Δr| ≥ hᵢ: Δz = 0 and push warning `${i}단: 늘림이 급해서 물결이 생길 수 있어요` (only when Δr > 0).
- Otherwise Δz = √(hᵢ² − Δr²).
- Output `heightCm` = last z and `maxDiameterCm` = 2 × max r. Round both to 0.1 for display only (keep the raw numbers in the profile).

- [ ] **Step 1: Write failing tests:**
  - `cylinder`: knit castOn 20 with 10 rounds of k20 at gauge 20/20. Every r ≈ 1.5915 (toBeCloseTo 3), heightCm ≈ 5.0, and there are no warnings.
  - `ballClosesAtTop`: the Task 2 ball at gauge 20/22. The first and last points have r ≈ 0.477 (6 sts), z is strictly increasing, and maxDiameterCm ≈ 2 × 18 × 0.5 / 2π.
  - `flatWarning`: magicRing with round `inc×6` after `sc×6`, at rowsPer10cm 100. It must give warning `2단: 늘림이 급해서 물결이 생길 수 있어요` and Δz 0 for that round.
  - `emptyPart`: a part with zero rounds. It must give exactly one point and heightCm 0, without throwing.
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run. Expected: PASS.
- [ ] **Step 5:** Commit: `feat: lathe profile simulation from stitch counts`.

---

### Task 5: Chart SVG (radial crochet + knit grid)

**Files:** Create `src/chart/symbols.ts`, `src/chart/radial.ts`, `src/chart/grid.ts`. Test: `tests/chart/chart.test.ts`.

**Interfaces:**
- Consumes: `expandOps`, `countPart`, `STITCHES`, types.
- Produces:
```ts
export function symbolSvg(id: StitchId): string   // <g> content in a 20×20 box, stroke="currentColor", origin center, "up" = −y
export interface ChartOptions { highlightRound?: number; yarns?: Yarn[] }
export function renderRadialChart(part: Part, opts?: ChartOptions): string  // full <svg> string
export function renderGridChart(part: Part, opts?: ChartOptions): string
export function renderLegend(ids: StitchId[]): string                       // <svg> with symbol + Korean name rows
```

Radial layout:
- Ring k has radius `40 + k × 28` (SVG units).
- Each expanded stitch op occupies `produces` slots (ops producing 0 occupy one slot).
- The op's angle is `−π/2 + 2π × (slotStart + span/2) / totalSlots`.
- The symbol is rotated so that its "up" points outward.
- Every symbol element carries `data-round` and `data-stitch` attributes.
- The round number label `n` sits just outside the ring at angle −π/2.
- A start marker sits at the center: a small circle labeled "원형코".
- The highlighted round's ring stroke gets class `hl`.
- viewBox is centered and sized to the outer ring + 30.

Grid layout:
- Columns = max produced over all rounds, cell 20 px.
- Round 1 is the bottom row.
- Each row's stitches are centered. Empty cells are gray rects with `data-nostitch`.
- The round number is on the right.

- [ ] **Step 1: Write failing tests:**
  - `radialSymbolCount`: for the ball pattern, the number of `data-stitch=` matches must equal the total expanded ops (6+6+12+18+12+6 = 60), and the output contains `>6<` (a round label).
  - `radialHighlight`: with `highlightRound: 3`, the SVG contains `class="hl"` exactly once.
  - `gridNoStitch`: a knit part with castOn 20, round `k×20`, round `(k2tog,k×3)×4` (16) must give 4 `data-nostitch` cells in row 2.
  - `emptyChart`: a part with zero rounds; both renderers return an `<svg` string without throwing.
  - `largeChartFast`: 100 rounds of `sc×120`; `renderRadialChart` must finish in under 300 ms (`performance.now()`).
  - `legendKorean`: `renderLegend(['sc','inc'])` contains `짧은뜨기` and `짧은뜨기 늘려뜨기`.
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement. The symbol shapes follow the Korean/Japanese standard (X cross, V, A, T, T with a bar for 장, ○ open circle, ● filled). The exact paths are the implementer's choice.
- [ ] **Step 4:** Run. Expected: PASS.
- [ ] **Step 5:** Commit: `feat: radial and grid symbol charts with legend`.

---

### Task 6: Storage, import/export, undo history

**Files:** Create `src/store/storage.ts`, `src/store/history.ts`. Test: `tests/store/storage.test.ts`, `tests/store/history.test.ts`.

**Interfaces:**
- Produces:
```ts
export class PatternImportError extends Error {}           // message is Korean
export function savePattern(p: Pattern): void              // key `knit-editor:pattern:${id}`, updates index `knit-editor:index` (string[] of ids)
export function loadPattern(id: string): Pattern | null    // null on missing or corrupt
export function listPatterns(): { id: string; name: string; updatedAt: number }[]  // skips corrupt entries, newest first
export function deletePattern(id: string): void
export function exportJson(p: Pattern): string             // pretty JSON
export function importJson(text: string): Pattern          // validates version===1 and shape; assigns new id; throws PatternImportError('도안 파일을 읽을 수 없어요: …')
export class History<T> { constructor(initial: T, limit = 200); get current(): T; push(s: T): void; undo(): T | null; redo(): T | null; get canUndo(): boolean; get canRedo(): boolean }
```
- History stores `structuredClone` snapshots. `push` clears the redo stack.

- [ ] **Step 1: Write failing tests:**
  - `saveLoadRoundTrip`
  - `listSkipsCorrupt`: write `'{oops'` under a pattern key that is in the index; `listPatterns` returns only the valid entry.
  - `importRejectsGarbage`: `importJson('hello')` and `importJson('{"version":2}')` both throw `PatternImportError` with message starting `도안 파일을 읽을 수 없어요`.
  - `importAssignsNewId`
  - `historyUndoRedo`: push a, b, c; undo → b; undo → a; redo → b; push d; canRedo false.
  - `historyLimit`
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run. Expected: PASS.
- [ ] **Step 5:** Commit: `feat: local storage, JSON import/export, undo history`.

---

### Task 7: App state, edit reducers, layout, pattern info, click editor

**Files:** Create `src/model/edit.ts`, `src/ui/state.ts`, `src/ui/layout.ts`, `src/ui/patternInfo.ts`, `src/ui/partTabs.ts`, `src/ui/clickEditor.ts`, `src/styles.css`. Modify `src/main.ts`, `index.html`. Test: `tests/model/edit.test.ts`, `tests/ui/clickEditor.test.ts`.

**Interfaces:**
- Produces (`src/model/edit.ts`). All functions are pure and return a new Pattern:
```ts
addRound(p, partId, afterRoundId?: string): Pattern                 // new round copies previous round's yarnId, empty ops
deleteRound(p, partId, roundId): Pattern
appendStitch(p, partId, roundId, stitch: StitchId): Pattern       // if last op is same stitch without mod, times+1
removeLastOp(p, partId, roundId): Pattern
groupRepeat(p, partId, roundId, fromIdx: number, toIdx: number, times: number): Pattern  // wraps ops[from..to] into RepeatGroup
setRoundYarn(p, partId, roundId, yarnId?: string): Pattern
addPart(p, name: string): Pattern; renamePart(p, partId, name): Pattern; deletePart(p, partId): Pattern
setStart(p, partId, start: StartSpec): Pattern; setJoinMode(p, partId, mode): Pattern
upsertYarn(p, yarn: Yarn): Pattern; deleteYarn(p, yarnId): Pattern  // clears yarnId refs
setMeta(p, patch: Partial<Pick<Pattern,'name'|'toolSize'|'tools'|'notes'|'gauge'>>): Pattern
```
- Produces (`src/ui/state.ts`):
```ts
export interface AppState { pattern: Pattern; partId: string; roundId: string | null; leftTab: 'click' | 'text'; rightTab: '3d' | 'chart'; textErrors: LineError[] }
export const store: { get(): AppState; set(patch: Partial<AppState>): void; commit(p: Pattern): void /* pushes history, autosaves, notifies */; undo(): void; redo(): void; subscribe(fn: (s: AppState) => void): () => void }
```
- Layout follows spec 5.6:
  - Top bar: pattern name, part tabs, buttons `저장`, `내보내기`, `가져오기`, `인쇄`, `새 도안`, and a pattern list dropdown.
  - Pattern-info strip: yarn chips (label, color swatch, name) with `+ 실 추가` and the field `바늘 호수` (placeholder `예: 코바늘 4/0호`).
  - Left: tabs `클릭 편집 | 텍스트`. Right: tabs `3D 미리보기 | 기호 차트`.
- Click editor:
  - Palette of `stitchesFor(craft)` buttons (symbol + name tooltip).
  - Round list rows: `n단`, formatted ops, `[count]`, then ✓ or ⚠ with the warning tooltip.
  - Clicking a row selects it (state.roundId). Palette clicks append to the selected round.
  - Buttons: `단 추가`, `단 삭제`, `마지막 코 지우기`, `반복 묶기…` (asks for the range and times with `prompt`, Korean), and a yarn selector per round.
- Start menu options: `원형코`, `사슬고리`, `코잡기(대바늘)`, plus the disabled `타원 시작(사슬 기초코) — 다음 버전에서 지원 예정`. A `나선형/맺음형` toggle sits next to it.
- Keyboard: Ctrl+Z / Ctrl+Y (also Ctrl+Shift+Z).

- [ ] **Step 1: Write failing tests** `tests/model/edit.test.ts`:
  - `appendMerges`: appending `sc` twice gives `[{sc,times:2}]`.
  - `groupRepeatWraps`: ops `[sc, inc]` → `groupRepeat(0,1,6)` gives one RepeatGroup with times 6.
  - `deleteYarnClearsRefs`
  - `addRoundCopiesYarn`
- [ ] **Step 2: Write failing test** `tests/ui/clickEditor.test.ts` (happy-dom): mount the click editor on a new crochet pattern, select round 1, and click the palette button `X` 6 times. The round row text contains `[6]`, and the start menu contains a disabled option whose text includes `다음 버전에서 지원 예정`. `joinedNoteToggles`: `JOINED_NOTE` is absent in 나선형, appears after switching the toggle to 맺음형, and disappears again after switching back.
- [ ] **Step 3:** Run. Expected: FAIL.
- [ ] **Step 4:** Implement the reducers, store and components. On load, `main.ts` opens the most recent pattern from `listPatterns()`, or `newPattern('crochet')`.
- [ ] **Step 5:** Run tests. Expected: PASS. Run `npm run dev`, open the page, and confirm that adding stitches updates counts.
- [ ] **Step 6:** Commit: `feat: app shell, pattern info, click editor`.

---

### Task 8: Text editor with two-way sync

**Files:** Create `src/ui/textEditor.ts`, `src/ui/textSync.ts`. Test: `tests/ui/textSync.test.ts`.

**Interfaces:**
- Consumes: `parsePattern`, `formatPattern`, store.
- Produces:
```ts
export function applyText(p: Pattern, text: string): { pattern: Pattern; errors: LineError[] }
  // sets pattern.sourceText = text and replaces parts with the parsed (valid-rounds-only) parts
export function textFor(p: Pattern): string   // p.sourceText if set and parsing it yields errors, else formatPattern(p)
```
- Decision: preview stays live with the valid rounds, so parts are always replaced by the parse result. `sourceText` keeps the raw text. `textFor` returns `sourceText` while it has errors; otherwise it returns the canonical text.
- Editor: a `<textarea>` with a line-number gutter and an error list under it (`n번째 줄: message`). Error lines are highlighted in the gutter.
- Input is debounced 200 ms → `applyText` → `store.commit`.
- On blur with zero errors, the textarea is replaced by the canonical text. While focused, the store never rewrites the textarea.

- [ ] **Step 1: Write failing tests:**
  - `validTextReplacesParts`
  - `errorTextKeepsSource`: text with an unknown symbol; `textFor(applyText(p, t).pattern) === t`, and the error count is 1.
  - `validTextCanonicalizes`: `1단: 짧6` → `textFor` contains `1단: X 6 [6]`.
  - `clickEditThenText`: after `appendStitch`, `textFor` reflects the new count. A click edit clears `sourceText`; `store.commit` from the click editor sets `sourceText = undefined`.
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run. Expected: PASS. In the dev server, typing in the text tab updates the click tab and vice versa.
- [ ] **Step 5:** Commit: `feat: text pattern editor with two-way sync`.

---

### Task 9: 3D viewer and chart panel

**Files:** Create `src/sim/viewer.ts`, `src/ui/previewPanel.ts`. Test: `tests/ui/previewPanel.test.ts`.

**Interfaces:**
- Consumes: `computeProfile`, `renderRadialChart`, `renderGridChart`, store.
- Produces:
```ts
export class Viewer { constructor(container: HTMLElement); update(profile: Profile, roundColors: string[], highlightRound?: number): void; dispose(): void }
```
- Viewer:
  - `LatheGeometry` from `points.map(p => new Vector2(p.r, p.z))` with 48 segments.
  - Vertex colors per round band come from the yarn `colorHex` (default `#e8b4b8`). Thin dark lines (`LineLoop`) sit at each round boundary.
  - The highlighted round's ring is drawn thicker in accent color.
  - The camera auto-fits on the first render and when the bounding size changes by more than 30%. OrbitControls are on.
  - `DoubleSide` material with soft hemisphere + directional light.
  - Resizes with `ResizeObserver`.
- Panel text under the 3D view: `높이 ${h}cm · 최대 지름 ${d}cm`, profile warnings, and the fixed note `3D 미리보기는 코 수 기반 근사치예요`.
- Chart tab: crochet → radial, knit → grid, with the legend of used stitches below. Buttons `SVG 저장` and `PNG 저장` (canvas rasterization, 2× scale).
- Updates are batched with `requestAnimationFrame` after each store change.

- [ ] **Step 1: Write failing test** (happy-dom, Viewer mocked via `vi.mock('../../src/sim/viewer')`): the panel with the ball pattern shows text containing `높이` and `근사치`. Switching to the chart tab inserts an `<svg` with `data-stitch`.
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run tests. Expected: PASS. In the dev server, the ball pattern shows a rotatable ball, and selecting a round highlights it in the 3D view and the chart.
- [ ] **Step 5:** Commit: `feat: live 3D preview and chart panel`.

---

### Task 10: Print view

**Files:** Create `src/print/printView.ts`. Modify the top-bar `인쇄` button. Test: `tests/print/printView.test.ts`.

**Interfaces:**
- Produces: `export function buildPrintHtml(p: Pattern, snapshots: Record<string, string /* dataURL */>): string`
- Sections, in this order:
  - Title (pattern name).
  - `재료`: each yarn as `A실 — 이름 (색상 견본, 굵기, 분량)` plus `바늘 호수: …` and `tools`.
  - `게이지`: `10cm = ${s}코 × ${r}단`.
  - `기호 설명` (legend).
  - Per part: `## 파츠명`, then `JOINED_NOTE` if that part is 맺음형, the 3D snapshot image, the chart SVG, and the written pattern (`formatPattern` text of that part, one round per line).
  - `메모` (notes).
- Print CSS: A4, part sections `break-inside: avoid` where possible.
- The `인쇄` button grabs a snapshot per part with `renderer.domElement.toDataURL()` after rendering each part off-screen. It then opens the HTML in a hidden iframe and calls `print()`.

- [ ] **Step 1: Write failing test** `printIncludesMaterials`: the pattern has yarn A "코튼실" and toolSize "코바늘 4/0호". The output contains `재료`, `A실`, `코튼실`, `바늘 호수: 코바늘 4/0호`, `기호 설명`, and `1단: X 6 [6]`. `printJoinedNote`: a 맺음형 part's section contains `JOINED_NOTE`, and a 나선형 part's section does not.
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run. Expected: PASS.
- [ ] **Step 5:** Commit: `feat: Korean printable pattern page`.

---

### Task 11: Single-file build and end-to-end check

**Files:** Modify `vite.config.ts` (if needed). Create `README.md` (Korean: how to open, back up and print).

- [ ] **Step 1:** Run `npm test`. Expected: all tests pass.
- [ ] **Step 2:** Run `npm run build`. Expected: exactly one file, `dist/index.html`, with no external `src=`/`href=` references (`grep -E 'src="(http|/)' dist/index.html` returns nothing).
- [ ] **Step 3:** Open `file:///D:/develope/knitting/dist/index.html` in the browser pane and walk through this script:
  1. On a new crochet pattern, paste the canonical ball text into the text tab. The 3D view shows a ball with no warnings.
  2. Select round 3 in the click tab. It is highlighted in 3D and in the chart.
  3. Add yarn B in blue and assign it to rounds 4–8. The 3D band turns blue.
  4. Type `2단: Q 6`. The error shows, and the other rounds still preview.
  5. Undo and redo work.
  6. Reload the page. The pattern is still there.
  7. Export JSON, import it again, and confirm a second pattern appears in the list.
  8. Print preview shows the 재료 section with the yarns and 바늘 호수.
  9. The start menu shows the disabled 타원 시작 item.
- [ ] **Step 4:** Commit: `chore: single-file build and README`.
