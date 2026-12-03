// アプリのアドレスの引っ越し（https://check5004.github.io/dtx-mania-web-editor/ → https://dtxeditor.tates.app/）。
// 前のアドレスで開いているときに新しいアドレスを知らせる帯（src/ui/MovedNotice.tsx）が使う。ブラウザの画面に依らない所だけをここに置き、試験する。

/** 前のアドレスのオリジン */
export const OLD_ORIGIN = 'https://check5004.github.io';
/** 新しいアドレス */
export const NEW_APP_URL = 'https://dtxeditor.tates.app/';

/** 前のアドレスで開いているか */
export function onOldAddress(origin: string = typeof location !== 'undefined' ? location.origin : ''): boolean {
  return origin === OLD_ORIGIN;
}

/** 新しいアドレスにこのアプリがあるか（manifest を読めたらある。GitHub Pages のファイルはどのオリジンからも読める） */
export async function newAddressLive(get: typeof fetch = fetch): Promise<boolean> {
  try {
    const res = await get(`${NEW_APP_URL}manifest.webmanifest`, { cache: 'no-store' });
    if (!res.ok) return false;
    const m = (await res.json()) as { name?: unknown };
    return m.name === 'DTX Web Editor';
  } catch {
    return false;
  }
}

