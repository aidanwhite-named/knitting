import { countPart } from '../model/counts';
import {
  addRound, appendStitch, deleteRound, groupRepeat, removeLastOp, setJoinMode, setRoundYarn, setStart,
} from '../model/edit';
import { JOINED_NOTE, stitchesFor } from '../model/stitches';
import type { StartSpec, StitchId } from '../model/types';
import { formatOps } from '../text/format';
import { errorsFor } from './textSync';
import { askText } from './dialog';
import { h, on } from './dom';
import { currentPart, type Store } from './state';

export const OVAL_OPTION_LABEL = '타원 시작(사슬 기초코) — 다음 버전에서 지원 예정';

const START_OPTIONS: { value: StartSpec['type']; label: string }[] = [
  { value: 'magicRing', label: '원형코' },
  { value: 'chainRing', label: '사슬고리' },
  { value: 'castOn', label: '코잡기(대바늘)' },
];

export function mountClickEditor(root: HTMLElement, store: Store): void {
  root.classList.add('click-editor');

  const render = () => {
    const s = store.get();
    const part = currentPart(s);
    const counts = countPart(part, s.pattern.craft);

    const startSel = h('select', { name: 'start', 'aria-label': '시작 방법' },
      ...START_OPTIONS.map((o) => h('option', { value: o.value, selected: part.start.type === o.value }, o.label)),
      h('option', { value: 'oval', disabled: true }, OVAL_OPTION_LABEL));
    const startCount = h('input', {
      type: 'number', name: 'start-count', min: 0, value: part.start.count ?? '', 'aria-label': '시작 코 수', class: 'num',
    });
    const join = h('div', { class: 'join' },
      h('label', {}, h('input', { type: 'radio', name: 'join', value: 'spiral', checked: part.joinMode === 'spiral' }), ' 나선형'),
      h('label', {}, h('input', { type: 'radio', name: 'join', value: 'joined', checked: part.joinMode === 'joined' }), ' 맺음형'),
    );
    const settings = h('div', { class: 'part-settings' },
      h('label', {}, '시작 ', startSel, ' ', startCount, '코'),
      join,
      part.joinMode === 'joined' ? h('p', { class: 'note joined-note' }, JOINED_NOTE) : null,
    );

    const palette = h('div', { class: 'palette', role: 'toolbar', 'aria-label': '기호 팔레트' },
      ...stitchesFor(s.pattern.craft).map((d) =>
        h('button', { type: 'button', 'data-stitch': d.id, title: d.name },
          h('span', { class: 'sym' }, d.symbol), h('span', { class: 'nm' }, d.name))));

    const actions = h('div', { class: 'actions' },
      h('button', { type: 'button', 'data-action': 'add-round' }, '단 추가'),
      h('button', { type: 'button', 'data-action': 'delete-round', disabled: !s.roundId }, '단 삭제'),
      h('button', { type: 'button', 'data-action': 'remove-last', disabled: !s.roundId }, '마지막 코 지우기'),
      h('button', { type: 'button', 'data-action': 'group', disabled: !s.roundId }, '반복 묶기…'),
    );

    const list = h('ol', { class: 'rounds' },
      ...part.rounds.map((r, i) => {
        const c = counts[i];
        const warn = c.warnings.join('\n');
        const yarnSel = h('select', { class: 'round-yarn', 'data-round-id': r.id, 'aria-label': `${i + 1}단 실` },
          h('option', { value: '' }, '실 -'),
          ...s.pattern.yarns.map((y) => h('option', { value: y.id, selected: r.yarnId === y.id }, `${y.label}실`)));
        const yarn = s.pattern.yarns.find((y) => y.id === r.yarnId);
        return h('li', { class: `round-row${s.roundId === r.id ? ' sel' : ''}`, 'data-round-id': r.id },
          h('span', { class: 'swatch', style: yarn ? `background:${yarn.colorHex}` : undefined }),
          h('span', { class: 'no' }, `${i + 1}단`),
          h('span', { class: 'ops' }, r.ops.length ? formatOps(r.ops) : '(비어 있음)'),
          h('span', { class: 'cnt' }, `[${c.produced}]`),
          warn ? h('span', { class: 'warn', title: warn }, '⚠') : h('span', { class: 'ok', title: '코 수가 맞아요' }, '✓'),
          yarnSel,
          warn ? h('span', { class: 'warn-text' }, warn) : null,
        );
      }));
    if (!part.rounds.length) list.append(h('li', { class: 'empty' }, '「단 추가」를 누르거나 텍스트 탭에 도안을 붙여 넣으세요.'));

    root.replaceChildren(settings, palette, actions, list);
  };

  /** Click edits re-canonicalize the text; if the typed text has error lines, those would vanish — ask first. */
  const okToEdit = (): boolean => {
    const n = errorsFor(store.get().pattern).length;
    if (n === 0) return true;
    const ok = window.confirm(`텍스트에 오류가 있는 줄이 ${n}개 있어요. 클릭으로 고치면 그 줄은 사라져요 (실행 취소로 되돌릴 수 있어요). 계속할까요?`);
    if (!ok) render();
    return ok;
  };

  const withPart = () => {
    const s = store.get();
    return { s, part: currentPart(s) };
  };

  on(root, 'click', 'button[data-stitch]', (el) => {
    if (!okToEdit()) return;
    const { s, part } = withPart();
    let p = s.pattern;
    let roundId = s.roundId;
    if (!roundId) {
      p = addRound(p, part.id);
      const rounds = p.parts.find((x) => x.id === part.id)!.rounds;
      roundId = rounds[rounds.length - 1].id;
    }
    // Commit first: selecting a round id that is not in the pattern yet would be reset to null.
    store.commit(appendStitch(p, part.id, roundId, el.dataset.stitch as StitchId));
    store.set({ roundId });
  });

  on(root, 'click', '[data-action]', (el) => {
    if (!okToEdit()) return;
    const { s, part } = withPart();
    const rid = s.roundId;
    switch (el.dataset.action) {
      case 'add-round': {
        const p = addRound(s.pattern, part.id, rid ?? undefined);
        const before = new Set(part.rounds.map((r) => r.id));
        const added = p.parts.find((x) => x.id === part.id)!.rounds.find((r) => !before.has(r.id))!;
        store.commit(p);
        store.set({ roundId: added.id });
        break;
      }
      case 'delete-round':
        if (rid) store.commit(deleteRound(s.pattern, part.id, rid));
        break;
      case 'remove-last':
        if (rid) store.commit(removeLastOp(s.pattern, part.id, rid));
        break;
      case 'group': {
        if (!rid) break;
        const round = part.rounds.find((r) => r.id === rid);
        if (!round?.ops.length) break;
        const list = round.ops.map((o, i) => `${i + 1}) ${formatOps([o])}`).join('  ');
        void askText('반복 묶기: 범위와 횟수 (예: 1-2 ×6)', `1-${round.ops.length} ×6`, list).then((ans) => {
          const m = ans ? /(\d+)\s*[-~]\s*(\d+)\s*[×x*]?\s*(\d+)/i.exec(ans) : null;
          if (m) store.commit(groupRepeat(store.get().pattern, part.id, rid, Number(m[1]) - 1, Number(m[2]) - 1, Number(m[3])));
        });
        break;
      }
    }
  });

  on(root, 'click', '.round-row', (el, ev) => {
    if ((ev.target as Element).closest('select')) return;
    store.set({ roundId: el.dataset.roundId ?? null });
  });

  on(root, 'change', 'select.round-yarn', (el) => {
    if (!okToEdit()) return;
    const { s, part } = withPart();
    const sel = el as HTMLSelectElement;
    store.commit(setRoundYarn(s.pattern, part.id, sel.dataset.roundId!, sel.value || undefined));
  });

  on(root, 'change', 'select[name="start"], input[name="start-count"]', () => {
    if (!okToEdit()) return;
    const { s, part } = withPart();
    const type = (root.querySelector('select[name="start"]') as HTMLSelectElement).value as StartSpec['type'];
    const raw = (root.querySelector('input[name="start-count"]') as HTMLInputElement).value;
    const start: StartSpec = raw === '' ? { type } : { type, count: Math.max(0, Number(raw)) };
    store.commit(setStart(s.pattern, part.id, start));
  });

  on(root, 'change', 'input[name="join"]', (el) => {
    if (!okToEdit()) return;
    const { s, part } = withPart();
    store.commit(setJoinMode(s.pattern, part.id, (el as HTMLInputElement).value as 'spiral' | 'joined'));
  });

  store.subscribe(render);
  render();
}
