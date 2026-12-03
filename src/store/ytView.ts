// 参照映像（YouTube）の置き場所と大きさ。置き場所はこの端末で覚える（曲ごとではない）。「大きく」と「別の窓」は覚えない
import { create } from 'zustand';

/** PC：右のパネル（いちばん上に留める）・譜面の横 */
export type DeskPlace = 'panel' | 'side';
/** iPad 横：原曲のパネルの上だけ・右の列のいちばん上（どのパネルを開いても） */
export type TabLandPlace = 'panel' | 'side';
/** iPad 縦・iPhone 縦：シートの原曲の中・譜面の上 */
export type PortPlace = 'panel' | 'top';

export interface YtViewPrefs {
  /** PC。null なら自動（譜面の横に動画を出せる空きがあれば譜面の横、なければパネル） */
  desk: DeskPlace | null;
  tabLand: TabLandPlace;
  port: PortPlace;
  /** 譜面の横の幅（px）。null なら空いている所いっぱい */
  sideW: number | null;
  /** 譜面の上の動画の高さ（px）。null なら幅いっぱいの 16:9 */
  topH: number | null;
}

export interface YtView extends YtViewPrefs {
  /** 大きく（Y）。上のバーと再生のバーの下を全部動画に */
  big: boolean;
  /** 別の窓（Chrome・Edge のいつも手前に出る窓）に出している */
  win: boolean;
  /** 譜面の上（縦の画面）に出している動画の入れ物の高さ（出していなければ 0）。下のシートの高さの上限を、そのぶん下げる */
  topDockH: number;
}

const KEY = 'dtxe.ytView.v1';

const DEFAULT: YtViewPrefs = { desk: null, tabLand: 'side', port: 'top', sideW: null, topH: null };

function load(): YtViewPrefs {
  let saved: Partial<YtViewPrefs> = {};
  try {
    saved = JSON.parse(localStorage.getItem(KEY) || '{}') as Partial<YtViewPrefs>;
  } catch {
    saved = {};
  }
  const num = (v: unknown, lo: number, hi: number): number | null => (typeof v === 'number' && Number.isFinite(v) ? Math.max(lo, Math.min(hi, Math.round(v))) : null);
  return {
    desk: saved.desk === 'panel' || saved.desk === 'side' ? saved.desk : DEFAULT.desk,
    tabLand: saved.tabLand === 'panel' ? 'panel' : 'side',
    port: saved.port === 'panel' ? 'panel' : 'top',
    sideW: num(saved.sideW, 200, 4000),
    topH: num(saved.topH, 100, 2000),
  };
}

export const useYtView = create<YtView>(() => ({ ...load(), big: false, win: false, topDockH: 0 }));

/** 置き場所・大きさを変えて覚える */
export function setYtView(p: Partial<YtViewPrefs>) {
  useYtView.setState(p);
  const s = useYtView.getState();
  const keep: YtViewPrefs = { desk: s.desk, tabLand: s.tabLand, port: s.port, sideW: s.sideW, topH: s.topH };
  try {
    localStorage.setItem(KEY, JSON.stringify(keep));
  } catch {
    // 覚えられなくても動く
  }
}

/** 大きく（on を省くと切り替え）。変えたら true */
export function setYtBig(on?: boolean): boolean {
  const next = on ?? !useYtView.getState().big;
  if (next === useYtView.getState().big) return false;
  useYtView.setState({ big: next });
  return true;
}
