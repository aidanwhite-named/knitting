import { newPattern, type Craft } from '../model/types';
import { ocrAvailable, recognizeImages, type OcrFn, type OcrLang } from '../import/ocr';
import { savePattern } from '../store/storage';
import { convertPattern, type ConvertResult } from '../text/convert';
import { h } from './dom';
import type { Store } from './state';
import { applyText } from './textSync';

export interface ImportDeps {
  ocr?: OcrFn;
  /** Whether photo reading can run here (false on file://). */
  available?: boolean;
  debounceMs?: number;
}

const PLACEHOLDER = [
  '예)',
  'Rnd 1: 6 sc in magic ring (6)',
  'Rnd 2: inc in each st around (12)',
  'Rnd 3: *sc, inc; rep from * around (18)',
  '4~8단: 무늬없이 (18)',
].join('\n');

const CHART_HINT = '단 정보를 찾지 못했어요. 기호 차트(그림) 도안은 읽을 수 없어요. 단마다 "1단: (6)", "2단: (12)"처럼 코 수만 적어도 모양을 추정해요.';
const LANGS_KEY = 'knit-ocr-langs';

function readyLangs(): string[] {
  try { return JSON.parse(localStorage.getItem(LANGS_KEY) ?? '[]'); } catch { return []; }
}

/**
 * "도안 가져오기": paste text or pick photos, review each converted line, then create a new
 * pattern from it. Resolves true when a pattern was created.
 */
export function openImportDialog(store: Store, deps: ImportDeps = {}): Promise<boolean> {
  const ocr = deps.ocr ?? recognizeImages;
  const available = deps.available ?? ocrAvailable();
  const debounceMs = deps.debounceMs ?? 250;

  return new Promise((resolve) => {
    const craftSel = h('select', { 'aria-label': '뜨개 종류' },
      h('option', { value: 'auto' }, '종류 자동'),
      h('option', { value: 'crochet' }, '코바늘'),
      h('option', { value: 'knit' }, '대바늘'));
    const jpn = h('input', { type: 'checkbox' });
    const photoInput = h('input', { type: 'file', accept: 'image/*', multiple: true, hidden: true });
    const txtInput = h('input', { type: 'file', accept: '.txt,text/plain', hidden: true });
    const photoBtn = h('button', { type: 'button', 'data-photo': true, disabled: !available }, '사진·이미지 선택');
    const txtBtn = h('button', { type: 'button', 'data-txt': true }, '.txt 파일');
    const progress = h('progress', { max: 1, value: 0 });
    const progressText = h('span', {});
    const progressBox = h('div', { class: 'import-progress', hidden: true }, progress, progressText);
    const ta = h('textarea', { spellcheck: 'false', wrap: 'off', placeholder: PLACEHOLDER, 'aria-label': '가져올 도안' });
    const hint = h('p', { class: 'import-hint', hidden: true });
    const summary = h('div', { class: 'import-summary' });
    const tbody = h('tbody', {});
    const table = h('table', { class: 'import-table' },
      h('thead', {}, h('tr', {}, h('th', {}, '원문'), h('th', {}, '해석'), h('th', {}, '코 수'), h('th', {}, '확인'))),
      tbody);
    const createBtn = h('button', { type: 'button', class: 'primary', 'data-create': true, disabled: true }, '새 도안으로 만들기');
    const cancelBtn = h('button', { type: 'button', 'data-cancel': true }, '취소');

    const dlg = h('dialog', { class: 'import' },
      h('h3', {}, '도안 가져오기'),
      h('p', { class: 'hint' }, '블로그·책·외국 도안을 붙여 넣거나 사진을 고르세요. 읽은 결과를 단마다 확인한 뒤 새 도안으로 만들어요. 한국어·영어(US/UK)·일본어 용어를 알아들어요.'),
      h('div', { class: 'import-inputs' },
        photoBtn, txtBtn,
        h('label', { class: 'import-jpn' }, jpn, ' 사진에 일본어 포함'),
        craftSel, photoInput, txtInput),
      available ? null : h('p', { class: 'import-unavailable' }, '사진 읽기는 웹 주소나 설치된 앱에서만 돼요. 글자는 그대로 붙여 넣을 수 있어요.'),
      progressBox,
      ta,
      hint,
      summary,
      h('div', { class: 'import-table-wrap' }, table),
      h('div', { class: 'ask-actions' }, cancelBtn, createBtn));

    let result: ConvertResult | null = null;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let done = false;

    const craft = (): Craft | undefined => (craftSel.value === 'auto' ? undefined : craftSel.value as Craft);

    const render = () => {
      timer = undefined;
      const text = ta.value;
      result = text.trim() ? convertPattern(text, craft()) : null;
      tbody.replaceChildren(...(result?.lines ?? []).map((l) => {
        const count = l.produced !== undefined ? `${l.prev ?? 0}→${l.produced}` : '';
        const mark = l.status === 'ok' ? '✓' : l.status === 'warn' ? '⚠' : '';
        return h('tr', { class: l.status, 'data-line': l.line },
          h('td', { class: 'src' }, l.source),
          h('td', { class: 'out' }, l.output ?? (l.status === 'warn' ? '—' : '')),
          h('td', { class: 'cnt' }, count),
          h('td', { class: 'msg' }, [mark, ...l.messages].filter(Boolean).join(' ')));
      }));
      if (!result) summary.textContent = '';
      else if (result.roundCount === 0) summary.textContent = '읽은 단이 없어요';
      else {
        summary.textContent = `${result.craft === 'knit' ? '대바늘' : '코바늘'} · 파츠 ${result.partCount}개 · ${result.roundCount}단`
          + (result.warnCount ? ` · 확인 필요 ${result.warnCount}곳` : ' · 모두 확인됨');
      }
      summary.classList.toggle('has-warn', !!result?.warnCount);
      createBtn.disabled = !result || result.roundCount === 0;
    };
    const schedule = () => {
      if (timer) clearTimeout(timer);
      if (debounceMs <= 0) render(); else timer = setTimeout(render, debounceMs);
    };
    const append = (text: string) => {
      const t = text.trim();
      if (!t) return;
      ta.value = ta.value.trim() ? `${ta.value.trimEnd()}\n\n${t}` : t;
      render();
    };
    const showHint = (msg: string | null) => {
      hint.hidden = msg === null;
      hint.textContent = msg ?? '';
    };

    const finish = (created: boolean) => {
      if (done) return;
      done = true;
      if (timer) clearTimeout(timer);
      if (typeof dlg.close === 'function' && dlg.open) dlg.close();
      dlg.remove();
      resolve(created);
    };

    ta.addEventListener('input', schedule);
    craftSel.addEventListener('change', render);
    tbody.addEventListener('click', (e) => {
      const tr = (e.target as Element).closest('tr');
      const n = Number(tr?.getAttribute('data-line'));
      if (!n) return;
      const lines = ta.value.split('\n');
      const start = lines.slice(0, n - 1).reduce((a, l) => a + l.length + 1, 0);
      ta.focus();
      ta.setSelectionRange(start, start + (lines[n - 1]?.length ?? 0));
    });
    photoBtn.addEventListener('click', () => { photoInput.value = ''; photoInput.click(); });
    txtBtn.addEventListener('click', () => { txtInput.value = ''; txtInput.click(); });
    txtInput.addEventListener('change', async () => {
      const f = txtInput.files?.[0];
      if (f) append(await f.text());
    });
    photoInput.addEventListener('change', async () => {
      const files = Array.from(photoInput.files ?? []);
      if (!files.length) return;
      const langs: OcrLang[] = jpn.checked ? ['eng', 'kor', 'jpn'] : ['eng', 'kor'];
      const fresh = langs.filter((l) => !readyLangs().includes(l));
      photoBtn.disabled = true;
      progressBox.hidden = false;
      progress.value = 0;
      progressText.textContent = fresh.length ? '처음 한 번 언어 데이터(언어마다 몇 MB)를 받아요…' : '준비 중…';
      showHint(null);
      try {
        const text = await ocr(files, langs, (p) => {
          progress.value = p.progress;
          progressText.textContent = p.status;
        });
        try { localStorage.setItem(LANGS_KEY, JSON.stringify([...new Set([...readyLangs(), ...langs])])); } catch { /* ignore */ }
        if (!text.trim()) {
          showHint(`사진에서 글자를 찾지 못했어요. ${CHART_HINT}`);
        } else {
          append(text);
          if (convertPattern(text, craft()).roundCount === 0) showHint(CHART_HINT);
        }
      } catch {
        showHint(fresh.length
          ? '사진을 읽지 못했어요. 처음 사진을 읽을 때는 언어 데이터를 받기 위해 인터넷이 필요해요.'
          : '사진을 읽지 못했어요. 다른 사진으로 다시 해 보세요.');
      } finally {
        photoBtn.disabled = !available;
        progressBox.hidden = true;
      }
    });

    cancelBtn.addEventListener('click', () => finish(false));
    dlg.addEventListener('cancel', (e) => { e.preventDefault(); finish(false); });
    createBtn.addEventListener('click', () => {
      if (timer) { clearTimeout(timer); render(); }
      const r = result;
      if (!r || r.roundCount === 0) return;
      if (r.warnCount > 0 && !window.confirm(`확인이 필요한 줄이 ${r.warnCount}곳 있어요. 그래도 새 도안으로 만들까요? (만든 뒤에도 텍스트 탭에서 고칠 수 있어요)`)) return;
      const base = newPattern(r.craft);
      base.name = r.title ?? '가져온 도안';
      base.notes = r.notes;
      const { pattern } = applyText(base, r.text);
      store.load(pattern);
      savePattern(pattern);
      finish(true);
    });

    document.body.append(dlg);
    if (typeof dlg.showModal === 'function') {
      try { dlg.showModal(); } catch { dlg.setAttribute('open', ''); }
    } else {
      dlg.setAttribute('open', '');
    }
    render();
    ta.focus();
  });
}
