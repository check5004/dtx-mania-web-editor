// 同じ曲を 2 つの窓・タブで開いたら知らせるための、窓どうしの見張り。
// 両方の窓で直すと、あとから保存した方が、もう片方の保存と自動保存の続きを上書きしてしまう。
// - 開いている曲の印（navigator.locks の共有の鍵）を窓ごとに持つ。窓を閉じる・落ちると、印はブラウザが外す。
// - 曲を開く前に、ほかの窓の印を見る（openElsewhere）。本体の曲は id、PC のフォルダは名前で見て、名前が同じ窓には
//   同じフォルダかを聞く（BroadcastChannel で handle を渡し、isSameEntry で比べてもらう。名前だけ同じ別のフォルダは数えない）。
// navigator.locks の無いブラウザでは何もしない（知らせない）。
import { isDiskFolder, type SongFolder } from '../fs/folder';
import { useEditor } from '../store/editor';

const CHANNEL = 'dtxe-open-songs';
const ME = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
/** 返事を待つ時間。返事の無い窓があれば、同じ曲を開いているとみなす（知らせないより、聞く方が安全） */
const ANSWER_MS = 600;

type Msg = { type: 'ask'; from: string; ask: string; name: string; dir: FileSystemDirectoryHandle } | { type: 'answer'; ask: string; same: boolean };

/**
 * 曲フォルダの印の名前。本体（このブラウザの中）の曲は id、PC のフォルダは名前（大文字・小文字は見ない）。
 * まだどこにも置いていない曲（落としたファイル・ZIP を開いた直後・新しい曲）は、ほかの窓と同じ物ではないので null
 */
export function songMark(folder: SongFolder | null | undefined): string | null {
  if (!folder?.dir) return null;
  if (folder.local) return `dtxe-song:local:${folder.local}`;
  return `dtxe-song:dir:${folder.name.normalize('NFC').toLowerCase()}`;
}

function lockManager(): LockManager | null {
  try {
    const lm = typeof navigator !== 'undefined' ? navigator.locks : undefined;
    return lm && typeof lm.request === 'function' && typeof lm.query === 'function' ? lm : null;
  } catch {
    return null;
  }
}

interface Held {
  name: string;
  /** ブラウザが印を付け終えた（query に出る） */
  granted: boolean;
  release: () => void;
}

/** この窓が持っている印（開いている曲。ホームに戻っていても、譜面を閉じるまで） */
let held: Held | null = null;

function hold(lm: LockManager, name: string): Held {
  let release!: () => void;
  const wait = new Promise<void>((r) => (release = r));
  const h: Held = { name, granted: false, release };
  lm.request(name, { mode: 'shared' }, () => {
    h.granted = true;
    return wait;
  }).catch(() => {});
  return h;
}

function refresh() {
  const lm = lockManager();
  const name = lm ? songMark(useEditor.getState().folder) : null;
  if ((held?.name ?? null) === name) return;
  held?.release();
  held = lm && name ? hold(lm, name) : null;
}

async function answer(bc: BroadcastChannel, m: Msg | null | undefined) {
  if (m?.type !== 'ask' || m.from === ME || !held || held.name !== m.name) return;
  const mine = useEditor.getState().folder;
  let same = true;
  try {
    if (isDiskFolder(mine) && m.dir) same = await mine.dir.isSameEntry(m.dir);
  } catch {
    // 比べられなければ、同じとみなす
    same = true;
  }
  try {
    bc.postMessage({ type: 'answer', ask: m.ask, same } satisfies Msg);
  } catch {
    // 返事を送れなければ、聞いた窓は待ち時間のあとで「同じ」とみなす
  }
}

/** アプリを開いている間、開いている曲の印を持ち、ほかの窓からの問いに答える。返す関数でやめる */
export function initOtherWindows(): () => void {
  refresh();
  // 本体に入れ終わった曲は、フォルダはそのままで自動保存の名前が変わる
  const unsub = useEditor.subscribe((s, p) => {
    if (s.folder !== p.folder || s.meta.recentId !== p.meta.recentId) refresh();
  });
  let bc: BroadcastChannel | null = null;
  try {
    const ch = new BroadcastChannel(CHANNEL);
    ch.onmessage = (e) => void answer(ch, e.data as Msg);
    bc = ch;
  } catch {
    bc = null;
  }
  return () => {
    unsub();
    bc?.close();
    held?.release();
    held = null;
  };
}

let askSeq = 0;

/** 名前が同じ印を持つ窓に、同じフォルダかを聞く。1 つでも同じなら true。全部が違うと答えたら false */
function askSameDir(dir: FileSystemDirectoryHandle, name: string, expect: number): Promise<boolean> {
  return new Promise((resolve) => {
    let bc: BroadcastChannel;
    try {
      bc = new BroadcastChannel(CHANNEL);
    } catch {
      resolve(true);
      return;
    }
    const ask = `${ME}:${++askSeq}`;
    let no = 0;
    const done = (v: boolean) => {
      clearTimeout(timer);
      bc.close();
      resolve(v);
    };
    const timer = setTimeout(() => done(true), ANSWER_MS);
    bc.onmessage = (e) => {
      const m = e.data as Msg | null;
      if (m?.type !== 'answer' || m.ask !== ask) return;
      if (m.same) done(true);
      else if (++no >= expect) done(false);
    };
    try {
      bc.postMessage({ type: 'ask', from: ME, ask, name, dir } satisfies Msg);
    } catch {
      // handle を渡せないブラウザ：名前が同じなら同じ曲とみなす
      done(true);
    }
  });
}

/** この曲フォルダを、ほかの窓・タブ（ホーム画面のアプリも）が開いているか。分からなければ false */
export async function openElsewhere(folder: SongFolder): Promise<boolean> {
  const lm = lockManager();
  const name = songMark(folder);
  if (!lm || !name) return false;
  let others = 0;
  try {
    const q = await lm.query();
    const all = (q.held ?? []).filter((l) => l.name === name).length;
    others = all - (held?.name === name && held.granted ? 1 : 0);
  } catch {
    return false;
  }
  if (others <= 0) return false;
  if (!isDiskFolder(folder)) return true;
  return askSameDir(folder.dir, name, others);
}
