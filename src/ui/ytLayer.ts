// 参照映像（YouTube）のプレーヤーを置く層。プレーヤーは 1 つだけで、ページの上に重ねた層（body の直下）に置き、
// 置き場所の枠（スロット：パネル・譜面の横・大きく・譜面の上 など）に毎フレーム合わせる。
// iframe を DOM の中で動かすと読み込み直しになるので、動かさずに位置と大きさだけ変える（置き場所を変えても音が途切れない）。
// 枠が見えない（パネルを閉じた・ほかの画面・スクロールで外れた・全画面のプレビュー）ときは隠して、動画を止める
import { create } from 'zustand';
import { usePreview } from '../store/preview';
import { useYtView } from '../store/ytView';
import { clipBox, mostlyShown } from './ytMath';
import { noteVideoClick, setYtVisible, useYt } from './youtube';

export interface SlotOpts {
  /** 大きい方を使う（大きく > ほかの置き場所） */
  prio: number;
  /** 層の重なりの順（その置き場所の上に出す。メニュー・小窓より下） */
  z: number;
  /** 角の丸み（px） */
  radius: number;
}

interface Slot extends SlotOpts {
  el: HTMLElement;
  id: number;
  /** はみ出しを切る親（スクロールする所など） */
  clips: HTMLElement[] | null;
}

/** 置き場所の枠の数（プレーヤーを作るのは、枠が一度でも出てから） */
export const useYtSlots = create<{ count: number }>(() => ({ count: 0 }));

const slots: Slot[] = [];
let nextId = 1;
let host: HTMLDivElement | null = null;
let raf = 0;
let lastKey = '';

/** プレーヤーを入れる層（初めて呼んだときに body に足す） */
export function layerHost(): HTMLDivElement {
  if (!host) {
    host = document.createElement('div');
    host.className = 'yt-layer';
    host.style.visibility = 'hidden';
    document.body.appendChild(host);
    watchFocus();
  }
  return host;
}

/** 置き場所の枠を足す。外す関数を返す */
export function registerSlot(el: HTMLElement, o: SlotOpts): () => void {
  const s: Slot = { ...o, el, id: nextId++, clips: null };
  slots.push(s);
  useYtSlots.setState({ count: slots.length });
  kick();
  return () => {
    const i = slots.indexOf(s);
    if (i >= 0) slots.splice(i, 1);
    useYtSlots.setState({ count: slots.length });
    kick();
  };
}

function active(): Slot | null {
  let best: Slot | null = null;
  for (const s of slots) if (s.el.isConnected && (!best || s.prio > best.prio || (s.prio === best.prio && s.id > best.id))) best = s;
  return best;
}

function kick() {
  if (!raf && typeof window !== 'undefined') raf = requestAnimationFrame(tick);
}

function clipsOf(s: Slot): HTMLElement[] {
  if (s.clips && s.clips.every((c) => c.isConnected)) return s.clips;
  const out: HTMLElement[] = [];
  for (let p = s.el.parentElement; p && p !== document.body; p = p.parentElement) {
    const cs = getComputedStyle(p);
    if (cs.overflowX !== 'visible' || cs.overflowY !== 'visible') out.push(p);
  }
  s.clips = out;
  return out;
}

function tick() {
  raf = 0;
  const h = host;
  const win = useYtView.getState().win;
  const s = active();
  let shown = false;
  if (h && s && !win) {
    const r = s.el.getBoundingClientRect();
    const boxes = clipsOf(s).map((c) => {
      const q = c.getBoundingClientRect();
      const left = q.left + c.clientLeft;
      const top = q.top + c.clientTop;
      return { left, top, right: left + c.clientWidth, bottom: top + c.clientHeight };
    });
    const c = clipBox(r, boxes, window.innerWidth, window.innerHeight);
    // 全画面のプレビューの下に隠れているときも見えない
    shown = mostlyShown(r, c) && usePreview.getState().mode !== 'full';
    const err = !!useYt.getState().error;
    if (shown && c && !err) {
      const x = Math.round(r.left);
      const y = Math.round(r.top);
      const w = Math.round(r.width);
      const hh = Math.round(r.height);
      const inset = [c.top - r.top, r.right - c.right, r.bottom - c.bottom, c.left - r.left].map((v) => Math.max(0, Math.round(v)));
      const key = `${x},${y},${w},${hh},${inset.join(' ')},${s.z},${s.radius}`;
      if (key !== lastKey) {
        lastKey = key;
        h.style.left = `${x}px`;
        h.style.top = `${y}px`;
        h.style.width = `${w}px`;
        h.style.height = `${hh}px`;
        h.style.zIndex = String(s.z);
        h.style.borderRadius = `${s.radius}px`;
        h.style.clipPath = inset.some((v) => v > 0) ? `inset(${inset.map((v) => `${v}px`).join(' ')} round ${s.radius}px)` : '';
      }
      h.style.visibility = 'visible';
    } else {
      h.style.visibility = 'hidden';
    }
  } else if (h) {
    h.style.visibility = 'hidden';
  }
  // 別の窓に出しているときは、窓の方で見えている
  setYtVisible(win || shown);
  if (slots.length > 0) raf = requestAnimationFrame(tick);
}

let focusWatched = false;
/**
 * 動画を押すと、キーの入力が動画（YouTube の iframe）に移って Space などが効かなくなる。
 * 押したあとはエディタにキーを戻す（押した動画の再生・停止はそのまま YouTube に届く）
 */
function watchFocus() {
  if (focusWatched) return;
  focusWatched = true;
  window.addEventListener('blur', () => {
    window.setTimeout(() => {
      const a = document.activeElement;
      if (a instanceof HTMLIFrameElement && host?.contains(a)) {
        // 動画を押した（このあと届く再生・停止は、動画を押したもの）
        noteVideoClick();
        a.blur();
        window.focus();
      }
    }, 0);
  });
}

// 置き場所が変わる（大きく・別の窓・全画面のプレビュー）ときは、次のフレームで合わせ直す
useYtView.subscribe(kick);
usePreview.subscribe(kick);
useYt.subscribe(kick);
