// 参照映像（YouTube）の大きさ・置き場所・時刻の計算（画面に関係しない部分。ytMath.test.ts）
import { anchorDelta } from '../audio/align';
import type { YoutubeRef } from '../store/sidecar';

/** 16:9 の動画を w×h の枠にいちばん大きく入れた大きさ */
export function fit169(w: number, h: number): { w: number; h: number } {
  const vw = Math.max(0, Math.min(w, (h * 16) / 9));
  return { w: Math.floor(vw), h: Math.floor((vw * 9) / 16) };
}

/** 譜面の横の左右の余白（動画の幅 = 列の幅 − 余白 × 2） */
export const DOCK_PAD = 12;
/** 譜面の横の最小の幅。動画が 356×200（YouTube の決まりの縦 200）になる */
export const DOCK_MIN = 356 + DOCK_PAD * 2;
/** 動画を右のパネルに出すときの、右のパネルの最小の幅（動画が 373×210 になる） */
export const PANEL_MIN_W = 420;
/** 譜面の上（縦の画面）の動画の最小の高さ（YouTube の決まり） */
export const TOP_MIN_H = 200;

/**
 * 譜面の横の幅。mid: 動画が無いときの譜面の列の幅、need: 譜面を狭めずに出せる幅、want: 自分で決めた幅（null なら空きいっぱい）。
 * 譜面は狭めず、譜面の右の空きだけを使う。空きが DOCK_MIN に足りなければ null（右のパネルに出す）
 */
export function dockWidth(mid: number, need: number, want: number | null): number | null {
  const free = Math.floor(mid - need);
  if (free < DOCK_MIN) return null;
  return Math.max(DOCK_MIN, Math.min(free, Math.round(want ?? free)));
}

export interface DeskYt {
  /** 譜面の横の幅（出さないなら null） */
  dockW: number | null;
  /** 右のパネルの最小の幅（動画を右のパネルに出すとき。0 は決まりなし） */
  rightMin: number;
}

/**
 * PC：譜面の横に出すか・右のパネルを何 px 以上にするか。
 * mid: 動画が無いときの譜面の列の幅、need: 譜面を狭めずに出せる幅、video: 動画を出す（別の窓なら false）、
 * pref: 決めた置き場所（null は自動：空きがあれば譜面の横）、sideW: 譜面の横の幅、cardsInRight: 右のパネルにカードが出ている
 */
export function deskYtOf(mid: number, need: number, video: boolean, pref: 'panel' | 'side' | null, sideW: number | null, cardsInRight: boolean): DeskYt {
  if (!video) return { dockW: null, rightMin: 0 };
  if (pref !== 'panel') {
    const w = dockWidth(mid, need, sideW);
    if (w !== null) return { dockW: w, rightMin: 0 };
  }
  return { dockW: null, rightMin: cardsInRight ? PANEL_MIN_W : 0 };
}

/** 原曲の秒 → 動画の秒（ずれ＋自動で合わせた所ごとの差） */
export function videoOfAudio(a: number, yt: YoutubeRef | null): number {
  if (!yt) return a;
  return a + yt.offset + anchorDelta(yt.anchors ?? [], a);
}

/** 動画の秒 → 原曲の秒（videoOfAudio の逆。所ごとの差は数回たどって、いちばん合う所） */
export function audioOfVideo(v: number, yt: YoutubeRef | null): number {
  if (!yt) return v;
  const anchors = yt.anchors ?? [];
  let a = v - yt.offset;
  let best = a;
  let bestErr = Math.abs(videoOfAudio(a, yt) - v);
  for (let i = 0; i < 6 && bestErr > 1e-4; i++) {
    a = v - yt.offset - anchorDelta(anchors, a);
    const err = Math.abs(videoOfAudio(a, yt) - v);
    if (err < bestErr) {
      best = a;
      bestErr = err;
    }
  }
  return best;
}

/** YouTube の再生の状態（getPlayerState・onStateChange） */
export const YT_STATE = { ended: 0, playing: 1, paused: 2, buffering: 3, cued: 5 } as const;

/**
 * エディタが動画を動かした（再生・停止・飛ばす）あと、動画の状態の知らせを自分の操作の返事とみなす長さ（ms）。
 * 長いと、▶ を動かしてすぐ動画を押したのが効かない。遅れて届く返事で動き出したのは、youtube.ts が少し待って見分ける
 */
export const OWN_ECHO_MS = 800;

/** 動画を押して（動画にフォーカスが移って）から、届いた状態の知らせを動画を押したものとみなす長さ（ms） */
export const VIDEO_CLICK_MS = 2000;

/**
 * 動画の状態の変わり目が、動画を押した（エディタからの命令の返事ではない）ものか。
 * play: 止まっているエディタの横で動画が動き出した、pause: 再生中のエディタの横で動画が止まった。
 * lastClick: 動画を押した時刻。押したばかりなら、エディタが動画を動かした直後でも動画を押したものとみなす
 */
export function userAction(state: number, now: number, lastCmd: number, editorPlaying: boolean, lastClick = -Infinity): 'play' | 'pause' | null {
  if (now - lastClick >= VIDEO_CLICK_MS && now - lastCmd < OWN_ECHO_MS) return null;
  if (state === YT_STATE.playing && !editorPlaying) return 'play';
  if (state === YT_STATE.paused && editorPlaying) return 'pause';
  return null;
}

/** 枠 r を、はみ出しを切る親の枠 clips と画面（vw×vh）で切った残り。見えなければ null */
export function clipBox(
  r: { left: number; top: number; right: number; bottom: number },
  clips: readonly { left: number; top: number; right: number; bottom: number }[],
  vw: number,
  vh: number,
): { left: number; top: number; right: number; bottom: number } | null {
  let { left, top, right, bottom } = r;
  for (const c of clips) {
    left = Math.max(left, c.left);
    top = Math.max(top, c.top);
    right = Math.min(right, c.right);
    bottom = Math.min(bottom, c.bottom);
  }
  left = Math.max(left, 0);
  top = Math.max(top, 0);
  right = Math.min(right, vw);
  bottom = Math.min(bottom, vh);
  return right - left >= 1 && bottom - top >= 1 ? { left, top, right, bottom } : null;
}

/** 動画が見えているとみなすか（半分以上が見えている） */
export function mostlyShown(full: { width: number; height: number }, shown: { left: number; top: number; right: number; bottom: number } | null): boolean {
  const area = full.width * full.height;
  if (area < 1 || !shown) return false;
  return (shown.right - shown.left) * (shown.bottom - shown.top) >= area * 0.5;
}
