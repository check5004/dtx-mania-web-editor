// ヘルプ（キーの一覧・この版で増えたこと・不具合や要望を送る）と、はじめの案内の状態。窓は src/ui/help/。
import { create } from 'zustand';
import { cmpVer, whatsNew } from '../help/whatsNew';
import { APP_VERSION } from './pwa';

export type HelpWindow = 'keys' | 'news' | 'report';

interface HelpState {
  /** 開いている窓 */
  open: HelpWindow | null;
  /** 更新のあとの知らせを出しているか */
  newsCard: boolean;
  /** 知らせに出す「前に見た版」 */
  seen: string | null;
}

const SEEN_KEY = 'dtxe.help.seenVersion';

function read(k: string): string | null {
  try {
    return localStorage.getItem(k);
  } catch {
    return null;
  }
}
function write(k: string, v: string) {
  try {
    localStorage.setItem(k, v);
  } catch {
    // 覚えられないブラウザでは、次も同じように出す
  }
}

/**
 * このブラウザを前から使っているか：起動した時に、アプリの覚えている物があるか（言語は、リンクの ?lang= でも付くので数えない）。
 * はじめの案内（はじめての人だけに出す）と、増えたことの知らせ（前からの人だけに出す）を分けるのに使う
 */
const USED_BEFORE = (() => {
  try {
    return Object.keys(localStorage).some((k) => k.startsWith('dtxe.') && k !== 'dtxe.lang' && !k.startsWith('dtxe.help.'));
  } catch {
    return false;
  }
})();

export const useHelp = create<HelpState>(() => ({ open: null, newsCard: false, seen: null }));

export function openHelp(w: HelpWindow) {
  if (w === 'news') markNewsSeen();
  useHelp.setState({ open: w, ...(w === 'news' ? { newsCard: false } : {}) });
}
export function closeHelp() {
  useHelp.setState({ open: null });
}

/** 起動したときに一度：はじめの案内を出しているかを覚える（次に開いたとき、前から使っている人にならないように） */
export function initHelp() {
  saveSteps(useSteps.getState());
}

/**
 * 前に見た版より新しい「増えたこと」があれば知らせを出す。はじめて使う人には出さない。起動して、更新の前に開いていた曲に戻るか
 * （src/app/resume.ts）が決まってから呼ぶ。知らせはホームに出し、エディタに戻ったときは次にホームに来てから。見るまでは「見た」にしない
 */
export function initNews() {
  const seen = read(SEEN_KEY);
  const news = !seen && !USED_BEFORE ? [] : whatsNew().filter((n) => n.items.length > 0 && cmpVer(n.v, APP_VERSION) <= 0 && (!seen || cmpVer(n.v, seen) > 0));
  if (news.length) useHelp.setState({ newsCard: true, seen });
  else markNewsSeen();
}
/** この版の「増えたこと」を見た（知らせを出した・窓を開いた）。次の版まで出さない */
export function markNewsSeen() {
  write(SEEN_KEY, APP_VERSION);
}
export function closeNewsCard() {
  useHelp.setState({ newsCard: false });
}

/** 前に見た版より新しい「増えたこと」（新しい順）。前からの人で覚えが無ければ、いちばん新しい版だけ */
export function unseenNews() {
  const seen = useHelp.getState().seen;
  const all = whatsNew().filter((n) => n.items.length > 0 && (APP_VERSION === 'dev' || cmpVer(n.v, APP_VERSION) <= 0));
  return seen ? all.filter((n) => cmpVer(n.v, seen) > 0) : all.slice(0, 1);
}

// ---- はじめの案内（4 つの手順） ---------------------------------------------------------

export type StepId = 'listen' | 'place' | 'more' | 'save';
export const STEP_IDS: readonly StepId[] = ['listen', 'place', 'more', 'save'];

interface StepsState {
  /** 出しているか */
  on: boolean;
  done: Partial<Record<StepId, true>>;
}

const STEPS_KEY = 'dtxe.help.firstSteps';

function loadSteps(): StepsState {
  const raw = read(STEPS_KEY);
  if (!raw) return { on: !USED_BEFORE, done: {} };
  if (raw === 'closed') return { on: false, done: {} };
  const done: StepsState['done'] = {};
  for (const id of STEP_IDS) if (raw.split(',').includes(id)) done[id] = true;
  return { on: true, done };
}

export const useSteps = create<StepsState>(() => loadSteps());

const saveSteps = (s: StepsState) => write(STEPS_KEY, s.on ? STEP_IDS.filter((id) => s.done[id]).join(',') || 'open' : 'closed');
useSteps.subscribe(saveSteps);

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
