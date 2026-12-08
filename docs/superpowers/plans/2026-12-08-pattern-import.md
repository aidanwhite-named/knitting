# 외부 도안 가져오기 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 자유 형식 도안 글자·사진을 표준 텍스트로 바꾸고, 확인 표를 거쳐 새 도안으로 만든다.

**Architecture:** 순수 함수 변환기(`src/text/convert.ts`)가 원문 줄마다 표준 형식 줄과 상태를 만든다. 애매한 해석은 코 수 점수로 고른다. 대화상자(`src/ui/importDialog.ts`)가 입력 → 확인 표 → 새 도안 흐름을 맡는다. OCR(`src/import/ocr.ts`)은 tesseract.js를 동적으로 불러오는 얇은 래퍼이며, 테스트에서는 주입한다.

**Tech Stack:** TypeScript, vitest + happy-dom, tesseract.js 7 (엔진 파일은 `public/ocr/`로 복사).

**Spec:** `docs/superpowers/specs/2026-12-08-pattern-import-design.md`

## Global Constraints
- 사진은 외부로 보내지 않는다. 네트워크는 언어 데이터 다운로드만 허용한다.
- OCR 엔진은 사진을 고를 때만 불러온다(`import()`). 메인 번들에 엔진을 넣지 않는다.
- 변환 결과는 기존 `parsePattern`이 오류 없이 읽어야 한다. 해석하지 못한 줄은 `//` 주석으로 남긴다.
- 사용자에게 보이는 문구는 모두 한국어 해요체로 쓴다.
- `file://`에서는 사진 버튼을 비활성화하고 "사진 읽기는 웹 주소나 설치된 앱에서만 돼요"라고 안내한다.

## Review Focus
- 기존 표준 텍스트(CANONICAL)를 넣었을 때 같은 뜻으로 나와야 한다 → Task 1 `roundTripsCanonical`.
- 숫자도 기호도 없는 문장만 있는 줄이 단을 깨면 안 된다 → Task 1 `proseBecomesMemo`.
- `around`가 1단(앞 단 0코)에 나와도 무한 루프나 0코 단이 나오면 안 된다 → Task 1 `aroundOnFirstRound`.
- OCR 오타 `(l8)`, `Rnd 3:` 뒤 공백 없음 → Task 1 `ocrDigits`.
- 빈 입력에서 「새 도안으로 만들기」를 누르면 아무 일도 없어야 한다(버튼 비활성) → Task 3.

---

### Task 1: 변환기 `convertPattern`

**Files:**
- Create: `src/text/convert.ts`
- Test: `tests/text/convert.test.ts`

**Interfaces:**
- Produces:
  ```ts
  export type LineStatus = 'ok' | 'warn' | 'info' | 'skip';
  export interface ConvertedLine { line: number; source: string; output?: string; status: LineStatus; messages: string[]; prev?: number; produced?: number }
  export interface ConvertResult { text: string; craft: Craft; title?: string; notes: string; lines: ConvertedLine[]; roundCount: number; partCount: number; warnCount: number }
  export function detectCraft(raw: string): Craft
  export function convertPattern(raw: string, craftHint?: Craft): ConvertResult
  ```

- [ ] **Step 1: Write failing tests.** 예문마다 `convertPattern` → `parsePattern(result.text)`에 오류가 없는지 확인하고, 단별 코 수(`countPart`의 `produced`)를 검사한다.
  - `usTerms`: `Rnd 1: 6 sc in magic ring (6)` / `Rnd 2: inc in each st around (12)` / `Rnd 3: *sc, inc; rep from * around (18)` / `Rnd 4: [sc 2, inc] x 6 (24)` / `Rnds 5-8: sc around (24)` / `Rnd 9: (sc 2, dec) x6 (18)` → `[6,12,18,24,24,24,24,24,18]`, 시작은 원형코 6이다.
  - `koreanBlog`: `1단 : 매직링에 짧은뜨기 6코 = 6코` / `2단: 늘려뜨기 6번 (12)` / `3단) 짧1 늘1 (18)` / `4~6단 : 무늬없이 (18)` → `[6,12,18,18,18,18]`.
  - `ukTerms`: 첫 줄 `UK terms` + `R1: 6 dc in MR (6)` → sc 6.
  - `japanese`: `1段: 輪の作り目に細編み6目 (6)` / `2段: 増し目 6 (12)`.
  - `ambiguityByCount`: `Rnd 3: sc, inc x6 (18)` → `(X, V) ×6`.
  - `countOnlyFallback`: `Rnd 4: (24)` (앞 단 18) → 24코, status `warn`.
  - `proseBecomesMemo`: 단 뒤에 `Stuff firmly.` → 앞 단 출력에 `#메모:Stuff firmly.`가 붙는다.
  - `partsAndTitle`: `Bunny Amigurumi` / `Head` / `Rnd 1: ...` / `Arms (make 2)` / `Rnd 1: ...` → title `Bunny Amigurumi`, 파츠 이름 `Head`, `Arms (make 2)`.
  - `joinedRounds`: `Rnd 2: ch 1, 2 sc in each st around, join with sl st to first sc (12)` → 맺음형, 12코.
  - `blo`: `Rnd 5: sc in BLO around (18)` → `뒤:X 18`.
  - `knit`: `CO 24` / `Rnd 1: k2, p2 around` → craft knit, castOn 24, 24코.
  - `ocrDigits`: `Rnd 3:(sc, inc) x 6 (l8)` → 18코, 경고 없음.
  - `aroundOnFirstRound`: `Rnd 1: sc around (6)` → sc 6.
  - `unknownLine`: `Rnd 2: frobnicate` (코 수 없음) → output 없음, status `warn`, `text`에 `// ` 주석.
  - `roundTripsCanonical`: `CANONICAL`(tests/helpers)에서 `#실:B` 꼬리표를 뺀 것 → 코 수 `[6,12,18,18,18,18,18,18,12]`.
- [ ] **Step 2:** `npx vitest run tests/text/convert.test.ts` → FAIL (모듈 없음).
- [ ] **Step 3: Implement** 설계 §2대로 한다. 줄 분류 → 본문 문구 재작성(정규식) → 토큰화 → 그룹으로 접기 → 후보 생성 → 코 수 점수로 선택 → `formatOps`로 출력한다. 점수 = `(consumed==prev ? 2 : 0) + (expected 없음 또는 produced==expected ? 1 : 0)`이고, 같은 점수면 앞 후보(원문 그대로)를 고른다. 코 수로 추정하는 단: 늘림 d = n − prev는 `prev % d == 0`이면 `(X k, V) ×d`, 아니면 `V d, X (prev−d)`로 만들고, 줄임도 같은 방식으로 만든다.
- [ ] **Step 4:** 같은 명령 → PASS. 이어서 `npm test` 전체 → PASS.
- [ ] **Step 5:** Commit `feat: free-form pattern converter`.

### Task 2: OCR 래퍼 + 엔진 파일 호스팅

**Files:**
- Create: `src/import/ocr.ts`, `scripts/copy-ocr.mjs`
- Modify: `package.json` (`tesseract.js` 의존성 추가, `build` 앞에 `node scripts/copy-ocr.mjs`), `.gitignore` (`public/ocr/`), `public/sw.js` (`ocr/` 캐시 우선, CACHE v3), `.github/workflows/deploy.yml` (필요하면)
- Test: `tests/import/ocr.test.ts`

**Interfaces:**
- Produces:
  ```ts
  export type OcrLang = 'eng' | 'kor' | 'jpn';
  export interface OcrProgress { status: string; progress: number }
  export type OcrFn = (images: Blob[], langs: OcrLang[], onProgress: (p: OcrProgress) => void) => Promise<string>;
  export function ocrAvailable(loc?: Location): boolean   // false on file:
  export const recognizeImages: OcrFn                       // dynamic import('tesseract.js'), workerPath/corePath './ocr/...'
  ```
- [ ] **Step 1:** 테스트 `ocrAvailable`을 쓴다. `file:` → false, `https:` → true. sw 테스트(`tests/pwa/pwa.test.ts` 방식)에서 `ocr/`가 캐시 우선인지 확인한다.
- [ ] **Step 2:** FAIL을 확인한다.
- [ ] **Step 3:** 구현한다. 이미지를 긴 변 2000px로 줄이는 `downscale(blob)`은 `createImageBitmap` + canvas로 만든다. 여러 장의 결과는 빈 줄로 이어 붙인다.
- [ ] **Step 4:** `npm test`가 PASS하고 `npm run build`가 성공하며 `dist/ocr/`가 생기는지 확인한다.
- [ ] **Step 5:** Commit `feat: on-device OCR wrapper (tesseract.js, self-hosted engine)`.

### Task 3: 가져오기 대화상자 + 상단 메뉴

**Files:**
- Create: `src/ui/importDialog.ts`
- Modify: `src/ui/topBar.ts` (버튼 「도안 가져오기」, 기존 「가져오기」 → 「파일 가져오기(.json)」), `src/styles.css`, `README.md`
- Test: `tests/ui/importDialog.test.ts`

**Interfaces:**
- Consumes: `convertPattern` (Task 1), `OcrFn`, `ocrAvailable` (Task 2), `applyText` (`src/ui/textSync.ts`)
- Produces: `export function openImportDialog(store: Store, deps?: { ocr?: OcrFn; available?: boolean; debounceMs?: number }): Promise<boolean>` — 새 도안을 만들었으면 true.

- [ ] **Step 1: Failing tests**
  - `rendersReviewTable`: 텍스트 입력 후 `.import-table tbody tr`가 단 수만큼 생기고, ⚠ 줄에 `.warn` 클래스가 붙는다.
  - `createDisabledWhenEmpty`: 처음에는 `[data-create]`가 disabled다.
  - `createsPattern`: US 예문 입력 → 만들기 → `store.get().pattern.name`이 제목과 같고, 파츠의 단 수가 맞으며, `listPatterns()`에 있다.
  - `ocrFillsText`: 가짜 ocr가 `'Rnd 1: 6 sc in MR (6)'`를 돌려주면 파일 change 후 textarea에 그 글자가 들어간다.
  - `chartHint`: 가짜 ocr가 `'X X V\nA'`를 돌려주면 `.import-hint`에 "기호 차트" 문구가 보인다.
  - `fileProtocolDisablesPhoto`: `available:false` → 사진 버튼 disabled, 안내 문구가 보인다.
  - `topBarHasImportButton`: 상단 바에 `[data-action="import-pattern"]`이 있다.
- [ ] **Step 2:** FAIL을 확인한다.
- [ ] **Step 3:** 구현한다. 요소는 `dialog.import`(전체 폭, 휴대폰 전체 화면) 안에 둔다.
  - 입력부: 뜨개 종류 select(auto/crochet/knit), 일본어 체크박스, 사진 input(`accept="image/*" multiple`), .txt input, textarea, 진행 막대.
  - 요약: `파츠 N개 · N단 · 확인 필요 N곳`
  - 표: 원문 | 해석 | 코 수(`prev→produced`) | 상태 메시지
  - 버튼: 취소 / 새 도안으로 만들기
  - 만들기를 누르면 `newPattern(craft)`에 name, notes를 넣고 `applyText`를 적용한 뒤 `savePattern` → `store.load` 순서로 처리한다. warnCount > 0이면 `confirm`을 띄운다.
- [ ] **Step 4:** `npm test` → PASS.
- [ ] **Step 5:** Commit `feat: pattern import dialog with review table`.

### Task 4: 브라우저 확인
- [ ] `npm run build` 후 미리보기 서버에서 대화상자를 연다. US 예문을 붙여 넣고 3D가 나오는지 확인한다. 예시 이미지(글자 도안을 캔버스로 그린 PNG)로 OCR을 한 번 확인한다.
