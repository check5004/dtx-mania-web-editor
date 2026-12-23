// ヘルプ（キーの一覧・この版で増えたこと・不具合や要望を送る）と、更新のあとの知らせの状態。窓は src/ui/help/。
// はじめの案内は store/firstSteps.ts。
import { create } from 'zustand';
import { cmpVer, whatsNew } from '../help/whatsNew';
import { readHelp, USED_BEFORE, writeHelp } from './firstSteps';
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

export const useHelp = create<HelpState>(() => ({ open: null, newsCard: false, seen: null }));

export function openHelp(w: HelpWindow) {
  if (w === 'news') markNewsSeen();
  useHelp.setState({ open: w, ...(w === 'news' ? { newsCard: false } : {}) });
}
export function closeHelp() {
  useHelp.setState({ open: null });
}

/**
 * 前に見た版より新しい「増えたこと」があれば知らせを出す。はじめて使う人には出さない。起動して、更新の前に開いていた曲に戻るか
 * （src/app/resume.ts）が決まってから呼ぶ。知らせはホームに出し、エディタに戻ったときは次にホームに来てから。見るまでは「見た」にしない
 */
export function initNews() {
  const seen = readHelp(SEEN_KEY);
  const news = !seen && !USED_BEFORE ? [] : whatsNew().filter((n) => cmpVer(n.v, APP_VERSION) <= 0 && (!seen || cmpVer(n.v, seen) > 0));
  if (news.length) useHelp.setState({ newsCard: true, seen });
  else markNewsSeen();
}
/** この版の「増えたこと」を見た（知らせを出した・窓を開いた）。次の版まで出さない */
export function markNewsSeen() {
  writeHelp(SEEN_KEY, APP_VERSION);
}
export function closeNewsCard() {
  useHelp.setState({ newsCard: false });
}

/** 前に見た版より新しい「増えたこと」（新しい順）。前からの人で覚えが無ければ、いちばん新しい版だけ */
export function unseenNews() {
  const seen = useHelp.getState().seen;
  const all = whatsNew().filter((n) => APP_VERSION === 'dev' || cmpVer(n.v, APP_VERSION) <= 0);
  return seen ? all.filter((n) => cmpVer(n.v, seen) > 0) : all.slice(0, 1);
}
