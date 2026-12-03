// 参照映像を「別の窓」に出す（Chrome・Edge の Document Picture-in-Picture。いつも手前に出るので、エディタを触っても隠れない）。
// 窓の中には同じサイトの動画だけのページ（public/yt-window.html）を入れ、その中に YouTube を埋め込む。
// about:blank の窓に直接埋め込むと、どのページに埋め込まれたかが YouTube に伝わらず「再生できません（エラー 153）」になるため。
// 窓を閉じる・「エディタに戻す」で、動画は元の置き場所に戻る（窓に出す・戻すときはプレーヤーを作り直す）
import { create } from 'zustand';
import { tr } from '../i18n';
import { toast, togglePause, togglePlay } from '../store/editor';
import { setYtBig, useYtView } from '../store/ytView';
import { noteVideoClick, type YTNamespace } from './youtube';

interface DocumentPip {
  requestWindow(o?: { width?: number; height?: number }): Promise<Window>;
  readonly window: Window | null;
}

declare global {
  interface Window {
    documentPictureInPicture?: DocumentPip;
  }
}

/** 別の窓に出せるか（Chrome・Edge の PC。Safari・iPad・iPhone には無い） */
export function canYtWindow(): boolean {
  return typeof window !== 'undefined' && !!window.documentPictureInPicture;
}

export interface YtWin {
  /** 動画を入れる所（窓の中のページの中） */
  el: HTMLElement;
  /** 窓の中のページの YouTube の API */
  ns: YTNamespace;
  /** 下のバーを入れる所（窓の中） */
  bar: HTMLElement;
}

/** 開いている別の窓（準備ができたら入る） */
export const useYtWin = create<{ w: YtWin | null }>(() => ({ w: null }));

let pip: Window | null = null;
let opening = false;

/** 窓の大きさ：画面の半分ほど（動画 16:9 ＋ 下のバー 44） */
function firstSize(): { width: number; height: number } {
  const sw = window.screen?.availWidth || 1600;
  const width = Math.max(480, Math.min(1280, Math.round(sw * 0.5)));
  return { width, height: Math.round((width * 9) / 16) + 44 };
}

/** この窓の見た目（CSS）を窓にも入れる */
function copyStyles(doc: Document) {
  for (const node of document.querySelectorAll('style, link[rel="stylesheet"]')) {
    const c = node.cloneNode(true) as HTMLElement;
    if (c instanceof HTMLLinkElement && node instanceof HTMLLinkElement) c.href = node.href;
    doc.head.appendChild(c);
  }
}

/** 窓の中のページが YouTube の API を読み込むのを待つ */
function waitApi(frame: HTMLIFrameElement, ms: number): Promise<{ ns: YTNamespace; el: HTMLElement }> {
  const t0 = performance.now();
  return new Promise((resolve, reject) => {
    const poll = () => {
      const w = frame.contentWindow as (Window & { YT?: YTNamespace & { loaded?: number } }) | null;
      const el = frame.contentDocument?.getElementById('v');
      if (w?.YT?.Player && w.YT.loaded === 1 && el) {
        resolve({ ns: w.YT, el });
        return;
      }
      if (performance.now() - t0 > ms) {
        reject(new Error(tr('別の窓に YouTube を読み込めませんでした', "Couldn't load YouTube in the separate window")));
        return;
      }
      window.setTimeout(poll, 60);
    };
    poll();
  });
}

/** 窓の中の Space（エディタと同じく再生・停止） */
function onKey(e: KeyboardEvent) {
  if (e.key !== ' ' || e.ctrlKey || e.metaKey || e.altKey) return;
  e.preventDefault();
  if (e.shiftKey) togglePause();
  else togglePlay();
}

/** フォーカスが移った iframe の先が YouTube か（YouTube そのもの＝中が見えない、か、動画のページの中で YouTube にフォーカスがある） */
function videoFocused(a: HTMLIFrameElement): boolean {
  try {
    const inner = a.contentDocument;
    return !inner || inner.activeElement?.tagName === 'IFRAME';
  } catch {
    return true;
  }
}

/** 動画を押すとキーが YouTube に移るので、押したあとは窓のページに戻す（Space が効くように）。動画を押したことも知らせる */
function keepKeys(w: Window) {
  w.addEventListener('keydown', onKey);
  w.addEventListener('blur', () => {
    window.setTimeout(() => {
      const a = w.document.activeElement as HTMLIFrameElement | null;
      if (!a || a.tagName !== 'IFRAME') return;
      if (videoFocused(a)) noteVideoClick();
      a.blur();
      w.focus();
    }, 0);
  });
}

/** 別の窓に出す。押したボタンの中で呼ぶ（ブラウザの決まりで、操作の中でしか窓を開けない） */
export async function openYtWindow(): Promise<void> {
  const dpip = window.documentPictureInPicture;
  if (!dpip || opening) return;
  if (pip) {
    pip.focus();
    return;
  }
  opening = true;
  let w: Window;
  try {
    // await の前に開く（操作の中）
    w = await dpip.requestWindow(firstSize());
  } catch {
    opening = false;
    toast(tr('別の窓を開けませんでした', "Couldn't open the separate window"), 'error');
    return;
  }
  pip = w;
  const doc = w.document;
  copyStyles(doc);
  doc.documentElement.lang = document.documentElement.lang;
  doc.documentElement.className = document.documentElement.className;
  doc.title = tr('参照映像', 'Reference video');
  doc.body.className = 'yt-pip';
  const stage = doc.createElement('div');
  stage.className = 'yt-pip-stage';
  const frame = doc.createElement('iframe');
  frame.title = tr('参照映像', 'Reference video');
  frame.allow = 'autoplay; encrypted-media';
  frame.src = new URL(`${import.meta.env.BASE_URL}yt-window.html`, location.href).href;
  stage.appendChild(frame);
  const bar = doc.createElement('div');
  bar.className = 'yt-pip-bar';
  doc.body.append(stage, bar);
  keepKeys(w);
  w.addEventListener('pagehide', () => {
    if (pip !== w) return;
    pip = null;
    opening = false;
    useYtWin.setState({ w: null });
    useYtView.setState({ win: false });
  });
  frame.addEventListener('load', () => {
    if (frame.contentWindow) keepKeys(frame.contentWindow);
  });
  try {
    const { ns, el } = await waitApi(frame, 20000);
    if (pip !== w) return;
    useYtWin.setState({ w: { el, ns, bar } });
    setYtBig(false);
    useYtView.setState({ win: true });
  } catch (e) {
    toast((e as Error).message, 'error');
    w.close();
  } finally {
    opening = false;
  }
}

/** 別の窓を閉じて、動画を元の置き場所に戻す */
export function closeYtWindow(): boolean {
  if (!pip) return false;
  pip.close();
  return true;
}
