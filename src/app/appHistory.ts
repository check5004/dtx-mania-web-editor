// ブラウザの「戻る」「進む」（Alt+←・マウスの戻るボタン・スマホの戻る）で、アプリの中の前の画面へ動けるようにする。
// - 画面（ホーム・DTXMania の曲・エディタと、その中のページ）が変わるたびに、ブラウザの履歴に 1 つ足す。アドレスは変えない
// - アプリの中の「戻る」（Esc・「エディタに戻る」・左上のロゴ）で戻ったときは、履歴も同じだけ戻す（あとで戻るを何度も押すはめにならない）
// - 窓・小さい窓・☰ のメニュー・全画面のプレビュー・大きくした参照映像が出ているときの「戻る」は、それを閉じるだけ
// - AI難易度生成・テンポ合わせに反映していない物があれば、いつもの確かめ（leaveGen・leaveTempo）をしてから戻る
// - ページを読み直す前の履歴と、もう閉じた譜面の履歴は、押した向きへ飛ばす
// - iPad・iPhone のホーム画面のアプリには「戻る」のボタンが無く、端からなぞる動きだけなので、譜面からホームへは戻さない
//   （譜面を触っていて、うっかり閉じないように。設定などのページから譜面へは戻れる）
import { stop, goHome, openedDocs, useEditor, type EditorPage, type EditorState } from '../store/editor';
import { setDrawer, useDevice } from '../store/device';
import { leaveGen } from '../store/gen';
import { leaveTempo } from '../store/tempoUi';
import { usePreview } from '../store/preview';
import { setYtBig, useYtView } from '../store/ytView';
import { openNxPage } from '../nxlib/actions';
import { IS_IOS } from '../platform';
import { STANDALONE_AT_START } from '../pwa/display';

/** 履歴の 1 つ分：どの画面にいたか */
export interface Place {
  screen: EditorState['screen'];
  page: EditorPage;
  /** エディタの画面なら、開いていた譜面の番号（store/editor の openedDocs） */
  doc: number;
  returnPage?: EditorPage;
  section?: string;
}

/** 深さ：ホーム 0・DTXMania の曲 1・譜面 2・その中のページ 3 */
const depth = (p: Place) => (p.screen === 'home' ? 0 : p.screen === 'songs' ? 1 : p.page === 'chart' ? 2 : 3);

export const samePlace = (a: Place, b: Place) => a.screen === b.screen && (a.screen !== 'editor' || (a.page === b.page && a.doc === b.doc));

/**
 * アプリの中で next へ動いたとき、履歴（list の i 番目にいる）をどうするか。
 * stay：同じ画面、push：1 つ足す、負の数：その数だけ戻る（すぐ前の画面・浅い画面へ戻ったとき）。
 * flat：譜面までは 1 つの履歴にまとめる（iPad・iPhone のホーム画面のアプリ）
 */
export function moveFor(list: readonly Place[], i: number, next: Place, flat = false): 'stay' | 'push' | number {
  if (samePlace(list[i], next)) return 'stay';
  if (flat && depth(next) <= 2) return i === 0 ? 'stay' : -i;
  if (i > 0 && samePlace(list[i - 1], next)) return -1;
  if (depth(next) < depth(list[i])) for (let k = i - 2; k >= 0; k--) if (samePlace(list[k], next)) return k - i;
  return 'push';
}

interface Mark {
  /** この起動の印（読み直す前の履歴と見分ける） */
  s: string;
  /** 通し番号（前か後ろかを見分ける） */
  n: number;
}

const FLAT = IS_IOS && STANDALONE_AT_START;

let sid = '';
let base = 0;
let list: Place[] = [];
/** いまアプリが出している画面 */
let at = 0;
/** ブラウザがいる所（確かめの窓が出ている間だけ at と違う） */
let phys = 0;
/** 自分で動かして、まだ popstate が来ていない数 */
let own = 0;
let ownTimer = 0;
/** 動かしている間に画面が変わった：来てから合わせる */
let again = false;
/** popstate の画面を出しているところ・確かめの窓を出しているところ */
let applying = false;
let asking = false;
/** 消して閉じた譜面の番号 */
let closed = 0;
let started = false;

const mark = (i: number): { dtxe: Mark } => ({ dtxe: { s: sid, n: base + i } });

function placeNow(): Place {
  const s = useEditor.getState();
  return { screen: s.screen, page: s.screen === 'editor' ? s.page : 'chart', doc: s.screen === 'editor' ? openedDocs : 0, returnPage: s.returnPage, section: s.settingsSection };
}

/** もう出せない画面（ほかの譜面を開いた・消した） */
const gone = (p: Place | undefined) => !p || (p.screen === 'editor' && (p.doc !== openedDocs || p.doc === closed || p.doc === 0));

function restart(n: number, here: Place) {
  sid = Math.random().toString(36).slice(2);
  base = n;
  list = [here];
  at = phys = 0;
  history.replaceState(mark(0), '');
}

function go(d: number) {
  if (!d) return;
  own++;
  history.go(d);
  // popstate が来なかったとき（履歴が足りないなど）に、いつまでも待たない
  clearTimeout(ownTimer);
  ownTimer = window.setTimeout(() => {
    own = 0;
    if (again) sync();
  }, 1000);
}

/** アプリの中で画面が変わった：履歴を合わせる */
function sync() {
  if (applying) return;
  if (own > 0) {
    again = true;
    return;
  }
  again = false;
  const next = placeNow();
  const cur = list[at];
  // エディタの中で別の譜面を開いた（難易度の切り替えなど）：続いているエディタの画面は、どれもその譜面の画面になる
  if (next.screen === 'editor' && cur.screen === 'editor' && next.doc !== cur.doc) {
    let a = at;
    let b = at;
    while (a > 0 && list[a - 1].screen === 'editor') a--;
    while (b < list.length - 1 && list[b + 1].screen === 'editor') b++;
    list = list.map((p, k) => (k >= a && k <= b ? { ...p, doc: next.doc } : p));
  }
  const m = moveFor(list, at, next, FLAT);
  if (m === 'push') {
    list = [...list.slice(0, at + 1), next];
    at = phys = at + 1;
    history.pushState(mark(at), '');
    return;
  }
  if (m !== 'stay') at += m;
  list[at] = next;
  if (m !== 'stay') {
    phys = at;
    go(m);
  }
}

/** Esc で閉じる窓とメニュー */
const WINDOWS = '.modal-back, .t-modal-back, .t-drawer-back, .ps-drawer-back, .kg, .ctx-menu, .menu-pop';
/** 外を押すと閉じる小さい窓（Esc だと、譜面に出ている候補を消すなど、下の画面の Esc も一緒に動く） */
const POPS = '.t-pop:not(.t-selbar-pop), .p-pop, .sp-pop, .mix-pop, .nx-pop, .hp-menu-pop, .history-pop, .sec-pop, .stem-pop, .flam-panel';

/** いちばん上に出ている物の閉じ方（何も出ていなければ null） */
function overlay(): (() => void) | null {
  if (useDevice.getState().drawer) return () => setDrawer(false);
  const body = document.body;
  if (document.querySelector(WINDOWS)) return () => void body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true, cancelable: true }));
  if (document.querySelector(POPS))
    return () => {
      body.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
      body.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
    };
  if (usePreview.getState().mode === 'full') return () => usePreview.setState({ mode: 'side' });
  const s = useEditor.getState();
  if (s.screen === 'editor' && s.page === 'chart' && useYtView.getState().big) return () => void setYtBig(false);
  return null;
}

async function show(p: Place) {
  if (p.screen === 'home') return goHome();
  if (p.screen === 'songs') return openNxPage();
  const from = useEditor.getState();
  // ステムの画面とは再生を共有する（store/editor の backToChart・openPage と同じ）
  if (from.screen === 'editor' && from.page !== 'stems' && p.page !== 'stems') stop();
  useEditor.setState({ screen: 'editor', page: p.page, returnPage: p.returnPage, settingsSection: p.section });
}

async function travel(to: number) {
  const from = list[at];
  const p = list[to];
  applying = asking = true;
  try {
    let ok = true;
    if (to < at && p.page !== 'guideline') {
      if (from.page === 'ai') ok = await leaveGen();
      else if (from.page === 'tempo') ok = await leaveTempo();
    }
    asking = false;
    if (!ok) {
      go(at - phys);
      phys = at;
      return;
    }
    await show(p);
    at = to;
    list[at] = placeNow();
    if (phys !== at) {
      go(at - phys);
      phys = at;
    }
  } finally {
    applying = asking = false;
  }
}

function onPop(e: PopStateEvent) {
  const m = (e.state as { dtxe?: Mark } | null)?.dtxe;
  if (own > 0) {
    own--;
    if (own === 0) clearTimeout(ownTimer);
    if (own === 0 && again) sync();
    return;
  }
  if (!m) return;
  // 読み直す前の履歴：今の画面をここに置いて、同じ向きへもう 1 つ
  if (m.s !== sid) {
    const dir = m.n < base + phys ? -1 : 1;
    restart(m.n, list[at]);
    history.go(dir);
    return;
  }
  const to = m.n - base;
  const dir = to < phys ? -1 : 1;
  phys = to;
  // 確かめの窓が出ている間にもう一度押した：窓を閉じる（＝今の画面にとどまる）
  if (asking) return overlay()?.();
  if (gone(list[to]) || (to !== at && samePlace(list[to], list[at]))) {
    list[to] = list[at];
    at = to;
    history.go(dir);
    return;
  }
  const close = to < at ? overlay() : null;
  if (close) {
    // 先に履歴を戻しておく（閉じて画面が変わったら、戻り終わってから合わせる）
    go(at - to);
    phys = at;
    close();
    return;
  }
  if (to !== at) void travel(to);
}

export function initAppHistory() {
  if (started || typeof window === 'undefined') return;
  started = true;
  const m = (history.state as { dtxe?: Mark } | null)?.dtxe;
  restart(m?.n ?? 0, placeNow());
  window.addEventListener('popstate', onPop);
  let last = openedDocs;
  useEditor.subscribe((s, p) => {
    // 譜面を開いたのではなく空にした（消した曲を閉じた）
    if (s.doc !== p.doc && s.screen !== 'editor' && openedDocs === last) closed = openedDocs;
    if (s.screen === p.screen && s.page === p.page && openedDocs === last) return;
    last = openedDocs;
    sync();
  });
}
