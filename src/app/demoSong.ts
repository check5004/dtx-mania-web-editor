// デモ曲「Neon Skyline」（このエディタのために作ったオリジナルの曲。scripts/readme/demo-song.mjs・scripts/make-demo-zip.mjs）を開く。
// ZIP（約 4.5 MB。4 つの難易度・原曲・ステム・セクション）は押したときだけ読み、Service Worker の最初の物には入れない
// （3 MB より大きいので、使ったあとに取っておくだけ。src/pwa/vite-plugin.ts の LAZY_BYTES）。
import { create } from 'zustand';
import { getLang, tr } from '../i18n';
import { readZip, songFoldersOf } from '../fs/zip';
import type { SongFolder } from '../fs/folder';
import { dismissToast, toast, updateToast } from '../store/editor';
import { DEMO_MB, DEMO_NAME, pickWorkFile } from './demoZip';
import { openNamedSong } from './fileActions';

export { DEMO_MB, DEMO_NAME };

/** 読み込みの進み具合（0〜1。読んでいなければ null） */
export const useDemo = create<{ progress: number | null }>(() => ({ progress: null }));

export const demoUrl = () => `${import.meta.env.BASE_URL}demo/neon-skyline.zip`;
export const demoJacketUrl = () => `${import.meta.env.BASE_URL}demo/neon-skyline.webp`;

async function load(): Promise<SongFolder | null> {
  useDemo.setState({ progress: 0 });
  try {
    const res = await fetch(demoUrl());
    if (!res.ok || !res.body) throw new Error(`HTTP ${res.status}`);
    const total = Number(res.headers.get('content-length')) || DEMO_MB * 1e6;
    const parts: Uint8Array[] = [];
    let got = 0;
    const r = res.body.getReader();
    for (;;) {
      const { done, value } = await r.read();
      if (done) break;
      parts.push(value);
      got += value.length;
      useDemo.setState({ progress: Math.min(1, got / total) });
    }
    const z = await readZip(new File(parts as Uint8Array<ArrayBuffer>[], `${DEMO_NAME}.zip`));
    const folder = songFoldersOf(z)[0];
    return folder ? pickWorkFile(folder, getLang()) : null;
  } catch {
    toast(
      navigator.onLine === false
        ? tr('デモ曲は、はじめの 1 回だけネットが要ります。つながったら、もう一度押してください', 'The demo song needs an internet connection the first time. Try again once you are online')
        : tr('デモ曲を読み込めませんでした。少し待って、もう一度押してください', "Couldn't load the demo song. Wait a moment and try again"),
      'error',
      7000,
    );
    return null;
  } finally {
    useDemo.setState({ progress: null });
  }
}

/** 読み込みの進み具合を知らせで出す。すぐに読み終わるとき（2 回目からなど）は出さない。返り値で終わり */
function notice(): () => void {
  let id: number | null = null;
  let timer = 0;
  const text = () => {
    const n = Math.round((useDemo.getState().progress ?? 1) * 100);
    return tr(`デモ曲を読み込んでいます… ${n}%`, `Loading the demo song… ${n}%`);
  };
  const end = () => {
    clearTimeout(timer);
    timer = 0;
    if (id !== null) dismissToast(id);
    id = null;
  };
  const off = useDemo.subscribe((s) => {
    if (s.progress === null) end();
    else if (id !== null) updateToast(id, { text: text() });
    else if (!timer) timer = window.setTimeout(() => (id = toast(text(), 'info', 600_000)), 400);
  });
  return () => {
    off();
    end();
  };
}

/** デモ曲を開く（MASTER から）。told：進み具合を知らせで出す（ヘルプから開いたとき。ホームのカードは自分で出す） */
export async function openDemoSong(told = false): Promise<boolean> {
  if (useDemo.getState().progress !== null) return false;
  const end = told ? notice() : null;
  try {
    return await openNamedSong(DEMO_NAME, 'mstr.dtx', load);
  } finally {
    end?.();
  }
}
