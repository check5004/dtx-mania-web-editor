// はじめの案内（聴く・置く・続きを入れる・保存の 4 つの手順）の状態。画面は src/ui/help/FirstSteps.tsx。
// ほかの store（assist など）からも見るので、アプリのほかの所は読み込まない。
import { create } from 'zustand';

/** ヘルプまわりの覚え（localStorage の dtxe.help.〜）。覚えられないブラウザでは、次も同じように出す */
export function readHelp(k: string): string | null {
  try {
    return localStorage.getItem(k);
  } catch {
    return null;
  }
}
export function writeHelp(k: string, v: string) {
  try {
    localStorage.setItem(k, v);
  } catch {
    // 覚えられなくても、出すだけ
  }
}

/**
 * このブラウザを前から使っているか：起動した時に、アプリの覚えている物があるか（言語は、リンクの ?lang= でも付くので数えない）。
 * はじめの案内（はじめての人だけに出す）と、増えたことの知らせ（前からの人だけに出す。store/help.ts）を分けるのに使う
 */
export const USED_BEFORE = (() => {
  try {
    return Object.keys(localStorage).some((k) => k.startsWith('dtxe.') && k !== 'dtxe.lang' && !k.startsWith('dtxe.help.'));
  } catch {
    return false;
  }
})();

export type StepId = 'listen' | 'place' | 'more' | 'save';
export const STEP_IDS: readonly StepId[] = ['listen', 'place', 'more', 'save'];

interface StepsState {
  /** 出しているか */
  on: boolean;
  done: Partial<Record<StepId, true>>;
}

const STEPS_KEY = 'dtxe.help.firstSteps';

function loadSteps(): StepsState {
  const raw = readHelp(STEPS_KEY);
  if (!raw) return { on: !USED_BEFORE, done: {} };
  if (raw === 'closed') return { on: false, done: {} };
  const done: StepsState['done'] = {};
  for (const id of STEP_IDS) if (raw.split(',').includes(id)) done[id] = true;
  return { on: true, done };
}

export const useSteps = create<StepsState>(() => loadSteps());

const saveSteps = (s: StepsState) => writeHelp(STEPS_KEY, s.on ? STEP_IDS.filter((id) => s.done[id]).join(',') || 'open' : 'closed');
useSteps.subscribe(saveSteps);

/** 起動したときに一度：案内を出しているかを覚える（次に開いたとき、前から使っている人にならないように） */
export function initSteps() {
  saveSteps(useSteps.getState());
}

/** 案内の途中か（まだの手順がある）。急がない知らせは重ねず、終わるか閉じるまで待つ */
export function inFirstSteps(): boolean {
  const s = useSteps.getState();
  return s.on && STEP_IDS.some((id) => !s.done[id]);
}

export function doneStep(id: StepId) {
  const s = useSteps.getState();
  if (!s.on || s.done[id]) return;
  useSteps.setState({ done: { ...s.done, [id]: true } });
}
export function closeSteps() {
  useSteps.setState({ on: false });
}
/** ヘルプ ›「はじめの案内」：はじめから出し直す */
export function restartSteps() {
  useSteps.setState({ on: true, done: {} });
}
