// YouTube の参照映像。譜面の再生に合わせて動かす（音は原曲ファイルを鳴らし、YouTube は消音が基本）。
//
// 動画の秒 = 原曲の秒 + offset（自動で合わせて所ごとの差 anchors があれば、その所の差を足す）。
// 再生中は「いま耳に届いている曲の位置」と動画の位置（getCurrentTime）を比べ、ずれが大きくなったら動画を飛ばす。
// 飛ばしてから動き出すまでの遅れは、飛ばしたあとの着地のずれから少しずつ覚える（先回りの量）。
//
// プレーヤーは 1 つだけ。置き場所（パネル・譜面の横・大きく など）は ytLayer が枠に合わせて動かし、別の窓のときは窓の中に作り直す。
// 操作のバーは隠し（動画の下の譜面に重ならないように）、動画を押して再生・停止したら、エディタも一緒に再生・停止する。
// 動画が見えないとき（置き場所を閉じた・ほかの画面）は止めておく（YouTube の決まり：見えない所で再生しない）
import { tr } from '../i18n';
import { create } from 'zustand';
import { engine } from '../audio/engine';
import { IS_WEBKIT } from '../platform';
import { bgmSource, tempoOf } from '../store/derived';
import { onPlayback, playFrom, toast, togglePause, useEditor } from '../store/editor';
import { useSidecar, type YoutubeRef } from '../store/sidecar';
import { audioOfVideo, userAction, videoOfAudio, YT_STATE } from './ytMath';

export interface YTPlayer {
  seekTo(sec: number, allowSeekAhead: boolean): void;
  playVideo(): void;
  pauseVideo(): void;
  mute(): void;
  unMute(): void;
  isMuted(): boolean;
  getVolume(): number;
  setVolume(v: number): void;
  setPlaybackRate(r: number): void;
  getCurrentTime(): number;
  getPlayerState(): number;
  getDuration(): number;
  destroy(): void;
}

export interface YTNamespace {
  Player: new (
    el: HTMLElement,
    opts: {
      videoId: string;
      width?: string;
      height?: string;
      playerVars?: Record<string, number | string>;
      events?: { onReady?: () => void; onError?: (e: { data: number }) => void; onStateChange?: (e: { data: number }) => void };
    },
  ) => YTPlayer;
}

declare global {
  interface Window {
    YT?: YTNamespace;
    onYouTubeIframeAPIReady?: () => void;
  }
}

export interface YtState {
  ready: boolean;
  error: string | null;
  /** 聴く音: 原曲ファイル / YouTube */
  listen: 'file' | 'youtube';
  hidden: boolean;
}

export const useYt = create<YtState>(() => ({ ready: false, error: null, listen: 'file', hidden: false }));

/** URL や ID から動画 ID を取り出す */
export { youtubeId } from '../ai/songInfo';

let apiPromise: Promise<YTNamespace> | null = null;

function loadApi(): Promise<YTNamespace> {
  if (window.YT?.Player) return Promise.resolve(window.YT);
  if (!apiPromise) {
    apiPromise = new Promise((resolve, reject) => {
      const prev = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = () => {
        prev?.();
        if (window.YT) resolve(window.YT);
      };
      const tag = document.createElement('script');
      tag.src = 'https://www.youtube.com/iframe_api';
      tag.async = true;
      tag.onerror = () => {
        apiPromise = null;
        reject(new Error(tr('YouTube を読み込めませんでした', "Couldn't load YouTube")));
      };
      document.head.appendChild(tag);
    });
  }
  return apiPromise;
}

let player: YTPlayer | null = null;
/** プレーヤーを作るたびに増やす（作り直したあとに、前のプレーヤーの知らせを使わない） */
let gen = 0;
let syncTimer = 0;
/** 自動で合わせているあいだは、再生との同期を止める（合わせる側が動画を動かす） */
let held = false;
/** 動画が見えているか（ytLayer・別の窓が知らせる）。見えないあいだは止めておく */
let visible = true;
/** エディタが最後に動画を動かした（再生・停止・飛ばす）時刻（performance.now）。その返事の状態の知らせは、動画を押したものとみなさない */
let cmdAt = 0;
/** 最後に再生を始めたときの速さ（見えるようになったとき、同じ速さで合わせ直す） */
let lastRate = 1;

const mark = () => {
  cmdAt = performance.now();
};

/** 動画を押した時刻（performance.now）。動画にフォーカスが移ったのを、ytLayer・別の窓が知らせる */
let clickAt = -Infinity;

/** 動画（YouTube の iframe）が押された。すぐあとに届く再生・停止の知らせは、動画を押したものとみなす */
export function noteVideoClick() {
  clickAt = performance.now();
}

/** 原曲（音声ファイル）の秒 → 動画の秒 */
export function videoTimeOfAudio(a: number, yt: YoutubeRef | null = useSidecar.getState().youtube): number {
  return videoOfAudio(a, yt);
}

/** 譜面の秒 → 動画の秒 */
function videoTimeAt(songSec: number): number {
  const bgm = bgmSource(useEditor.getState().doc);
  return videoTimeOfAudio(songSec - (bgm?.sec ?? 0));
}

/** 動画の秒 → 譜面の秒 */
function songSecOfVideo(v: number): number {
  const bgm = bgmSource(useEditor.getState().doc);
  return audioOfVideo(v, useSidecar.getState().youtube) + (bgm?.sec ?? 0);
}

/**
 * el の中にプレーヤーを作る。ns: 別の窓の中で作るときの、その窓の YouTube の API（無ければこの窓の API を読み込む）
 */
export async function mountPlayer(el: HTMLElement, videoId: string, ns?: YTNamespace): Promise<void> {
  destroyPlayer();
  const my = ++gen;
  useYt.setState({ ready: false, error: null });
  try {
    const YT = ns ?? (await loadApi());
    if (my !== gen) return;
    const host = el.ownerDocument.createElement('div');
    el.replaceChildren(host);
    player = new YT.Player(host, {
      videoId,
      width: '100%',
      height: '100%',
      // 操作のバーは隠す（止めたときに動画の下の譜面に重ならないように）。再生・停止・場所はエディタから
      playerVars: { controls: 0, fs: 0, rel: 0, iv_load_policy: 3, playsinline: 1, modestbranding: 1, disablekb: 1 },
      events: {
        onReady: () => {
          if (!player || my !== gen) return;
          applyListen();
          useYt.setState({ ready: true });
          noteDuration();
          cueToCursor();
          // 作り直したとき（別の窓に出した・戻した）、エディタが再生中なら続きから合わせる
          if (engine.playing && visible) startSync(lastRate);
        },
        onError: (e) => {
          if (my !== gen) return;
          useYt.setState({
            error: e.data === 101 || e.data === 150 ? tr('この動画は埋め込みが許可されていません', "This video can't be embedded") : tr('動画を再生できません', "Can't play this video"),
          });
        },
        onStateChange: (e) => {
          if (my === gen) onVideoState(e.data);
        },
      },
    });
  } catch (e) {
    if (my === gen) useYt.setState({ error: (e as Error).message });
  }
}

export function destroyPlayer() {
  gen++;
  window.clearInterval(syncTimer);
  syncTimer = 0;
  window.clearTimeout(confirmTimer);
  try {
    player?.destroy();
  } catch {
    // 消えていても良い（閉じた窓の中など）
  }
  player = null;
  useYt.setState({ ready: false });
  engine.setBgmMuted(false);
}

/** 自動で合わせる処理が動画を動かすための入口（準備ができていなければ null） */
export function ytPlayer(): YTPlayer | null {
  return player && useYt.getState().ready ? player : null;
}

/** 動画の長さ（秒）。分からなければ 0 */
export function ytDuration(): number {
  try {
    return player?.getDuration() ?? 0;
  } catch {
    return 0;
  }
}

/** 自動で合わせるあいだ、再生との同期を止める／戻す */
export function holdSync(on: boolean) {
  held = on;
  if (on) {
    window.clearInterval(syncTimer);
    syncTimer = 0;
  } else {
    applyListen();
    if (!visible) pauseHidden();
    else if (engine.playing) startSync(lastRate);
    else cueToCursor();
  }
}

/** 映像の長さを曲の長さに入れる（譜面が空でも映像の終わりまで再生できるように） */
function noteDuration() {
  let dur = 0;
  try {
    dur = player?.getDuration() ?? 0;
  } catch {
    // 準備中
  }
  if (dur > 0 && Math.abs(dur - useEditor.getState().refVideoSec) > 0.01) useEditor.setState({ refVideoSec: dur });
}

/** 聴く音を切り替える（YouTube のときは原曲ファイルを消す） */
export function setListen(listen: 'file' | 'youtube') {
  useYt.setState({ listen });
  applyListen();
}

/** 原曲ファイルが無い譜面では YouTube の音を聴く */
export function listensYoutube(): boolean {
  return useYt.getState().listen === 'youtube' || !bgmSource(useEditor.getState().doc);
}

function applyListen() {
  if (held) return;
  // 見えないあいだは動画を止めるので、原曲ファイルを鳴らす
  const yt = listensYoutube() && player !== null && visible;
  engine.setBgmMuted(yt);
  if (!player) return;
  try {
    if (yt) player.unMute();
    else player.mute();
  } catch {
    // 準備中
  }
}

/** 止まっているとき、カーソル位置の映像を出しておく */
export function cueToCursor() {
  if (!player || engine.playing || held) return;
  const s = useEditor.getState();
  const t = videoTimeAt(tempoOf(s.doc).beatToSec(Math.max(0, s.cursorBeat)));
  try {
    mark();
    player.seekTo(Math.max(0, t), true);
    player.pauseVideo();
  } catch {
    // 準備中
  }
}

/** 見えないあいだは止めておく */
function pauseHidden() {
  window.clearInterval(syncTimer);
  syncTimer = 0;
  if (!player || !useYt.getState().ready) return;
  try {
    const st = player.getPlayerState();
    if (st === YT_STATE.playing || st === YT_STATE.buffering) {
      mark();
      player.pauseVideo();
    }
  } catch {
    // 準備中
  }
}

let hiddenNoteAt = 0;
/** YouTube の音だけで聴いているのに動画が見えないとき、音も止まることを知らせる（続けては出さない） */
function noteHiddenSound() {
  if (!player || !engine.playing || bgmSource(useEditor.getState().doc) || performance.now() - hiddenNoteAt < 30000) return;
  hiddenNoteAt = performance.now();
  toast(
    tr('動画が見えないあいだは、YouTube の音も止まります（YouTube の決まりで、見えない所では再生しません）', "While the video isn't visible, the YouTube audio stops too (YouTube doesn't allow playing where it can't be seen)"),
    'info',
    6000,
  );
}

/**
 * 動画が見えるか（ytLayer・別の窓から）。見えなくなったら止め、見えたら今の再生の位置に合わせる
 */
export function setYtVisible(v: boolean) {
  if (visible === v) return;
  visible = v;
  if (held) return;
  applyListen();
  if (!v) {
    pauseHidden();
    if (listensYoutube()) noteHiddenSound();
    return;
  }
  if (!player || !useYt.getState().ready) return;
  if (engine.playing) startSync(lastRate);
  else cueToCursor();
}

/** 動画が動き出してから、動画を押したとみなすまで待つ長さ（ms）。命令の返事が遅れて届き、一瞬だけ動いてすぐ止まるのと見分ける */
const PLAY_CONFIRM_MS = 180;
let confirmTimer = 0;

/**
 * 動画を押して再生・停止したとき（操作のバーは隠しているので、動画を押すと YouTube が再生・停止する）。
 * エディタも一緒に動かす：動き出したら動画の所から再生、止まったらそこで止める（▶ も止めた所へ）
 */
function onVideoState(state: number) {
  if (!player || held || !visible) return;
  const act = userAction(state, performance.now(), cmdAt, useEditor.getState().playing, clickAt);
  if (act === 'pause') {
    window.clearTimeout(confirmTimer);
    togglePause();
    return;
  }
  if (act !== 'play') return;
  const p = player;
  const at = performance.now();
  let v = 0;
  try {
    v = p.getCurrentTime();
  } catch {
    return;
  }
  window.clearTimeout(confirmTimer);
  confirmTimer = window.setTimeout(() => {
    // 少し待っても動いていて、そのあいだにエディタが動画を動かしていなければ、動画を押した
    if (player !== p || held || !visible || cmdAt > at || useEditor.getState().playing) return;
    try {
      if (p.getPlayerState() !== YT_STATE.playing) return;
    } catch {
      return;
    }
    playFromVideo(v);
  }, PLAY_CONFIRM_MS);
}

/** 動画を押して動き出したので、エディタも再生する。v: 動き出したときの動画の秒 */
function playFromVideo(v: number) {
  // Safari は動画を押した操作では音を鳴らし始められない（出力が寝ていたら起こせない）。動画を止め直して、▶ を案内する
  const out = engine.status();
  if (IS_WEBKIT && (!out.created || out.state !== 'running')) {
    cueToCursor();
    toast(tr('動画を押しても再生を始められませんでした。▶ か Space で再生してください（Safari の決まり）', "Couldn't start playback from the video. Use ▶ or Space (a Safari rule)"), 'info', 5000);
    return;
  }
  const s = useEditor.getState();
  const tempo = tempoOf(s.doc);
  // 止めておいた所（▶）から動き出したなら ▶ から。動画が違う所にいれば、その所から
  const cue = videoTimeAt(tempo.beatToSec(Math.max(0, s.cursorBeat)));
  const beat = Math.abs(v - cue) < 0.3 ? s.cursorBeat : Math.max(0, tempo.secToBeat(songSecOfVideo(v)));
  void playFrom(beat);
}

/** このずれ（秒）を超えたら動画を飛ばす */
const TOL = 0.08;
/**
 * 飛ばしてから動き出すまでの遅れを見込んだ先回り（秒）。着地のずれから覚える。
 * 止まっている所から動かすとき（cold）と、動いたまま飛ばすとき（hot）では遅れが違うので別に覚える
 */
const lead = { cold: 0.05, hot: 0.05 };

/** いま耳に届いている曲の位置（鳴り始める前は、始めの位置より前へ延ばす。無ければ音を作っている位置） */
function heardNow(): number | null {
  return engine.heardSecLinear() ?? engine.currentSec();
}

/**
 * テンポが少しずつ違う動画（ライブ版など）では、同じ速さで流すと映像が一方へずれていく（細かい速さは YouTube で選べない）。
 * 飛ばすときに逆向きへ少し寄せておき、ずれが 0 のまわりを行き来するようにする（寄せる量・秒）
 */
function driftBias(sec: number): number {
  // 曲 1 秒あたりに動画が進むべき秒。1 より小さければ、動画は先へ行きすぎる
  const slope = (videoTimeAt(sec + 1) - videoTimeAt(sec - 1)) / 2;
  const k = 1 - slope;
  // 編集で飛ぶ所（傾きが大きく外れる）は寄せない
  if (Math.abs(k) < 0.003 || Math.abs(k) > 0.1) return 0;
  return -Math.sign(k) * TOL * 0.7;
}

function startSync(rate: number) {
  if (!player || held || !visible) return;
  window.clearInterval(syncTimer);
  try {
    player.setPlaybackRate(rate);
  } catch {
    // 対応していない速さ
  }
  /** 最後に飛ばした時刻（performance.now）。動き出して落ち着くまでは測らない */
  let seekAt = 0;
  let landed = true;
  let seekKind: keyof typeof lead = 'cold';
  /** 飛ばしたときにわざと寄せた量 */
  let seekBias = 0;
  const seek = (sec: number, want: number, kind: keyof typeof lead) => {
    if (!player) return;
    seekBias = driftBias(sec);
    mark();
    player.seekTo(want + seekBias + lead[kind] * rate, true);
    seekAt = performance.now();
    seekKind = kind;
    landed = false;
  };
  const check = () => {
    if (!player || held || !visible) return;
    const sec = heardNow();
    if (sec === null) return;
    const want = videoTimeAt(sec);
    const state = player.getPlayerState();
    if (want < 0) {
      if (state === YT_STATE.playing) {
        mark();
        player.pauseVideo();
      }
      return;
    }
    const dur = player.getDuration();
    noteDuration();
    if (dur > 0 && want > dur) return;
    if (state !== YT_STATE.playing && state !== YT_STATE.buffering) {
      // 動画を押して止めたばかりなら、動かし直さない（エディタも止める知らせを待つ）
      if (state === YT_STATE.paused && performance.now() - clickAt < 1000) return;
      // 動かしたばかりなら、動き出すのを待つ（動画の状態が届くまで少しかかる）
      if (seekKind === 'cold' && performance.now() - seekAt < 1000) return;
      seek(sec, want, 'cold');
      player.playVideo();
      return;
    }
    if (state === YT_STATE.buffering || performance.now() - seekAt < 350) return;
    const err = player.getCurrentTime() - want;
    if (!landed) {
      // 飛ばしたあとの着地のずれ（わざと寄せた分は除く）で、先回りの量を直す（半分ずつ）
      landed = true;
      const miss = err - seekBias;
      if (Math.abs(miss) < 0.5) lead[seekKind] = Math.max(0, Math.min(0.4, lead[seekKind] - miss * 0.5));
    }
    if (Math.abs(err) > TOL) seek(sec, want, 'hot');
  };
  const sec = heardNow() ?? 0;
  const want = videoTimeAt(sec);
  if (want >= 0) {
    seek(sec, want, 'cold');
    player.playVideo();
  }
  syncTimer = window.setInterval(check, 250);
}

onPlayback((e) => {
  if (e.type === 'play') lastRate = e.rate;
  if (!player || !useYt.getState().ready || held) return;
  if (e.type === 'play') {
    if (visible) startSync(e.rate);
    else if (listensYoutube()) noteHiddenSound();
  } else if (e.type === 'loop') {
    if (!visible) return;
    mark();
    player.seekTo(Math.max(0, videoTimeAt(e.startSec)), true);
  } else {
    window.clearInterval(syncTimer);
    syncTimer = 0;
    try {
      mark();
      player.pauseVideo();
    } catch {
      // 消えている
    }
    window.setTimeout(cueToCursor, 50);
  }
});

let cueTimer = 0;
useEditor.subscribe((s, prev) => {
  if (s.cursorBeat === prev.cursorBeat || !player || engine.playing) return;
  window.clearTimeout(cueTimer);
  cueTimer = window.setTimeout(cueToCursor, 120);
});

useSidecar.subscribe((s, prev) => {
  if (s.youtube?.offset !== prev.youtube?.offset || s.youtube?.anchors !== prev.youtube?.anchors) cueToCursor();
  // 映像を外した・替えたら長さは分からなくなる（隠しただけなら覚えておく）
  if (s.youtube?.url !== prev.youtube?.url && useEditor.getState().refVideoSec !== 0) useEditor.setState({ refVideoSec: 0 });
});

// 原曲（BGM）を置いた・外したら、聴く音を切り替え直す
useEditor.subscribe((s, prev) => {
  if (s.doc !== prev.doc && !bgmSource(s.doc) !== !bgmSource(prev.doc)) applyListen();
});
