// 原曲のドラムの採譜（ADTOF）の状態。解析元の音（BGM か、解析元に選んだステム）が決まったら、別スレッドで採譜する。
// 結果は「原曲の打点」の列（5種）、TAB補完の「原曲と照合」、AI のフレーズ候補に渡す原曲の打点に使う。
// 一度採譜した音はブラウザに覚えておき（transcribe/client）、次に開いたときはすぐ出す。
// iPad は自動では始めない（電池と発熱をおさえる）：覚えている結果があればそれを出し、無ければボタン（startDrums）を待つ。
import { tr } from '../i18n';
import { create } from 'zustand';
import type { DrumClass } from '../bench/classes';
import { IS_IOS, IS_IPHONE } from '../platform';
import { cachedTranscript, transcribe, type TranscribeStage } from '../transcribe/client';
import { ADTOF, type DrumActivations } from '../transcribe/model';
import { AUDIBLE_PER_MIN, drumHits, type DrumHit } from '../transcribe/peaks';

export interface DrumState {
  /** 採譜モデルを使う（設定。ブラウザに覚える） */
  enabled: boolean;
  /** 採譜している・した音 */
  key: string | null;
  name: string;
  status: 'none' | 'loading' | 'ready' | 'error';
  stage: TranscribeStage | null;
  progress: number;
  error: string | null;
  data: DrumActivations | null;
  /** まだ採譜していない音で、始めるボタンを待っている（iPad。自動では始めない） */
  waiting: boolean;
}

const KEY = 'dtxe.drums.v1';

function loadEnabled(): boolean {
  try {
    return (JSON.parse(localStorage.getItem(KEY) || '{}') as { enabled?: boolean }).enabled !== false;
  } catch {
    return true;
  }
}

export const useDrums = create<DrumState>(() => ({
  enabled: loadEnabled(),
  key: null,
  name: '',
  status: 'none',
  stage: null,
  progress: 0,
  error: null,
  data: null,
  waiting: false,
}));

const get = useDrums.getState;
const set = useDrums.setState;

/**
 * 採譜を自動で始めない端末か（iPad）。曲を開くたびに自動で採譜すると電池と発熱が気になるので、
 * 覚えている結果があればそれを出し、無ければ始めるボタンを待つ。PC と iPhone は今までどおり自動で始める
 */
let manualStart = IS_IOS && !IS_IPHONE;

export const drumsManualStart = () => manualStart;

/** テスト用：自動で始めない端末のふりをする・やめる */
export function setDrumsManualStart(on: boolean) {
  manualStart = on;
}

interface Source {
  key: string;
  buf: AudioBuffer;
  name: string;
}

/** いまの解析元の音（assist が渡す） */
let source: Source | null = null;
let running = '';
/** 採譜を待たせる（おまかせで準備のステム分解の間：分けたドラムで採譜するので、先に原曲で採譜しない） */
let held = false;

/**
 * 採譜を待たせる・待たせるのをやめる（やめたら、今の解析元の音を採譜する）。
 * start: 自動で始めない端末（iPad）でも始める（おまかせで準備の「ドラムの打点」。使う人が頼んだ処理）
 */
export function holdDrums(on: boolean, start = false) {
  held = on;
  if (!on) requestDrums(start);
}

/** 解析元の音が決まった・変わった（null で無し） */
export function setDrumSource(src: Source | null) {
  source = src;
  if (!src) {
    running = '';
    if (get().key !== null) set({ key: null, name: '', status: 'none', stage: null, progress: 0, error: null, data: null, waiting: false });
    return;
  }
  requestDrums();
}

/** 覚えておくときの名前（同じ音でも、読み込み方で長さ・サンプリングレートが変わったら別） */
const cacheKey = (src: Source) => `${src.key}|${src.buf.sampleRate}|${src.buf.length}`;

/**
 * 解析元の音を採譜する（同じ音はやり直さない）。
 * 自動で始めない端末（iPad）は、覚えている結果があればそれを出し、無ければボタンを待つ。start なら待たずに始める
 */
export function requestDrums(start = false) {
  const src = source;
  if (!src || !get().enabled || held) return;
  const cur = get();
  if (cur.key === src.key && (cur.status === 'ready' || cur.status === 'loading')) return;
  if (running === src.key) return;
  if (manualStart && !start) {
    void offerDrums(src);
    return;
  }
  runDrums(src);
}

/** 始めるボタン（iPad）：今の解析元の音を採譜する */
export function startDrums() {
  requestDrums(true);
}

/** 自動で始めない端末：覚えている結果があればすぐ出し、無ければ始めるボタンを待つ */
async function offerDrums(src: Source) {
  const cur = get();
  // もう待っている・失敗を出している音はそのまま（失敗のあとはボタンでやり直す）
  if (cur.key === src.key && (cur.waiting || cur.status === 'error')) return;
  set({ key: src.key, name: src.name, status: 'none', stage: null, progress: 0, error: null, data: null, waiting: false });
  const hit = await cachedTranscript(cacheKey(src)).catch(() => null);
  // 待つ間に、別の音になった・使わない設定にした・ボタンで始めた
  const now = get();
  if (source?.key !== src.key || now.key !== src.key || !now.enabled || held || now.status !== 'none' || running === src.key) return;
  if (hit) set({ status: 'ready', data: hit, progress: 1 });
  else set({ waiting: true });
}

function runDrums(src: Source) {
  running = src.key;
  set({ key: src.key, name: src.name, status: 'loading', stage: 'prepare', progress: 0, error: null, data: null, waiting: false });
  const channels = Array.from({ length: Math.min(2, src.buf.numberOfChannels) }, (_, i) => src.buf.getChannelData(i));
  transcribe(channels, src.buf.sampleRate, {
    key: cacheKey(src),
    onProgress: (stage, p) => {
      if (running === src.key) set({ stage, progress: p });
    },
  })
    .then((data) => {
      if (get().key !== src.key) return;
      set({ status: 'ready', data, stage: null, progress: 1 });
    })
    .catch((e: unknown) => {
      if (get().key === src.key) set({ status: 'error', error: (e as Error)?.message || String(e), stage: null });
    })
    .finally(() => {
      if (running === src.key) running = '';
    });
}

export function setDrumsEnabled(on: boolean) {
  set({ enabled: on });
  try {
    localStorage.setItem(KEY, JSON.stringify({ enabled: on }));
  } catch {
    // 覚えられなくても、この画面の間は効く
  }
  if (on) requestDrums();
  else {
    running = '';
    set({ key: null, status: 'none', stage: null, progress: 0, error: null, data: null, waiting: false });
  }
}

/** 採譜の結果が使えるか（使える結果を返す） */
export function readyDrums(): DrumActivations | null {
  const d = get();
  return d.enabled && d.status === 'ready' && d.data && d.key !== null && d.key === source?.key ? d.data : null;
}

let audibleMemo: { data: DrumActivations; v: boolean } | null = null;

/** 原曲にドラムが聞こえるか（ドラム抜きの BGM なら false）。採譜がまだなら null */
export function drumsAudible(): boolean | null {
  const data = readyDrums();
  if (!data) return null;
  if (audibleMemo?.data === data) return audibleMemo.v;
  const dur = data.frames / data.fps;
  let n = 0;
  for (const h of drumHits(data, 0.5)) if (h.cls === 'BD' || h.cls === 'SD') n++;
  const v = dur > 0 && (n / dur) * 60 >= AUDIBLE_PER_MIN;
  audibleMemo = { data, v };
  return v;
}

/**
 * 音 key（engine.buffer の key）にドラムが聞こえるか（原曲（BGM）がドラム抜きかを、ステムが無くても見分ける。src/store/chorus.ts）。
 * 採譜したのが別の音（解析元に選んだステム）か、採譜がまだなら null
 */
export function drumsAudibleFor(key: string | null | undefined): boolean | null {
  return key && source?.key === key ? drumsAudible() : null;
}

/** 音 key を採譜している途中なら、終わるまで待つ（採譜していなければすぐ。ms で打ち切る） */
export function drumsSettledFor(key: string | null | undefined, ms: number): Promise<void> {
  const busy = () => !!key && source?.key === key && get().key === key && get().status === 'loading';
  if (!busy()) return Promise.resolve();
  return new Promise((resolve) => {
    let unsub = () => {};
    const timer = setTimeout(() => done(), ms);
    const done = () => {
      clearTimeout(timer);
      unsub();
      resolve();
    };
    unsub = useDrums.subscribe(() => {
      if (!busy()) done();
    });
  });
}

export type DrumHitsByClass = Record<DrumClass, DrumHit[]>;

let hitsMemo: { data: DrumActivations; sens: number; out: DrumHitsByClass } | null = null;

/** 種類ごとの打点（時刻は音の頭が 0 秒）。sensitivity は「打点の感度」（0.5 が作者の閾値） */
export function drumHitsByClass(sensitivity: number): DrumHitsByClass | null {
  const data = readyDrums();
  if (!data) return null;
  if (hitsMemo && hitsMemo.data === data && hitsMemo.sens === sensitivity) return hitsMemo.out;
  const out = Object.fromEntries(ADTOF.classes.map((c) => [c, [] as DrumHit[]])) as DrumHitsByClass;
  for (const h of drumHits(data, sensitivity)) out[h.cls].push(h);
  hitsMemo = { data, sens: sensitivity, out };
  return out;
}

/** 進み具合の表示 */
export function drumStatusText(d: DrumState): string {
  if (d.status === 'loading') {
    if (d.stage === 'model') return tr(`採譜モデルを読み込み中… ${Math.round(d.progress * 100)}%`, `Loading the transcription model… ${Math.round(d.progress * 100)}%`);
    if (d.stage === 'run') return tr(`ドラムを採譜中… ${Math.round(d.progress * 100)}%`, `Transcribing drums… ${Math.round(d.progress * 100)}%`);
    return tr('ドラムの採譜を準備中…', 'Preparing drum transcription…');
  }
  if (d.status === 'error') return tr(`採譜できませんでした: ${d.error ?? ''}`, `Couldn't transcribe: ${d.error ?? ''}`);
  return '';
}
