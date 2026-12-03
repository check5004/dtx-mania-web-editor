// 設定 ›「データの書き出し」：このブラウザ（このサイトのアドレス）に保存している物を、ほかのブラウザ・ほかのアドレスへ持っていく。
// ブラウザの保存（localStorage・IndexedDB・OPFS）はサイトのアドレスごとに分かれていて、アドレスが変わると引き継がれない。
// - 設定: localStorage の dtxe. で始まる物を 1 つの JSON に書き出し、移った先で読み込む（ログインの札・同期の印・
//   この端末とこのアドレスだけの状態は入れない。AI のキーは選んだときだけ入れる）
// - 本体（OPFS）の曲: 曲ごとの ZIP（移った先で「ZIP を開く」）。Drive とつないだ曲は「Drive から開く」でも戻せる
// - 音源ライブラリ: 前からある「ZIP でバックアップ」と「ZIP から戻す」（src/store/library.ts）
// 2026-12-03 アプリのアドレスを https://dtxeditor.tates.app/ に移すときに作った（楯さん「持ち出せないデータがあるなら、先に持ち出す手段を用意する」）。
import { zipSync } from 'fflate';
import { downloadBytes } from '../fs/folder';
import { listLocalSongs, openLocalSong, type LocalSong } from '../fs/local';
import { listRecent, sidecarUnsaved, type RecentEntry } from '../fs/recent';

/** 設定の名前の頭（このアプリが localStorage に置く物はすべてこれで始まる） */
export const SETTINGS_PREFIX = 'dtxe.';
/** AI（OpenRouter）のキー。書き出すのは選んだときだけ */
export const AI_KEY_ITEM = 'dtxe.ai.key';

/**
 * 書き出さない・読み込まない物
 * - Google のログインの札（約 1 時間で切れる）と、ページを切り替えるログインの途中の印
 * - PC どうしの同期の、この PC の印と設定（移った先では同期をはじめる窓から始め直す。Drive の曲と成績はそのまま使える）と、窓どうしの順番の札
 * - オフラインで開けるか（この端末に入れた物の印）・ホーム画面に追加の案内を閉じたか（移った先でもう一度追加するので、案内を出し直す）
 * - 試験用の切り替え
 */
export const NOT_CARRIED: readonly string[] = [
  'dtxe.drive.token',
  'dtxe.drive.resume',
  'dtxe.pcsync',
  'dtxe.pcsync.lock',
  'dtxe.pcsync.ping',
  'dtxe.pwa.offlineReady',
  'dtxe.pwa.installHint.closed',
  'dtxe.opfs.worker',
];

/** 書き出す・読み込む設定か */
export function isCarried(key: string, withAiKey: boolean): boolean {
  if (!key.startsWith(SETTINGS_PREFIX) || NOT_CARRIED.includes(key)) return false;
  return withAiKey || key !== AI_KEY_ITEM;
}

export interface SettingsFile {
  app: 'DTX Web Editor';
  kind: 'settings';
  version: 1;
  /** 書き出したアドレス（読み込んだときに見せるだけ） */
  from: string;
  /** 書き出した時刻（ISO 8601） */
  at: string;
  items: Record<string, string>;
}

/** 書き出す中身を作る。get は localStorage.getItem のように読む */
export function makeSettingsFile(keys: readonly string[], get: (k: string) => string | null, o: { withAiKey: boolean; from: string; now: Date }): SettingsFile {
  const items: Record<string, string> = {};
  for (const k of [...keys].sort()) {
    if (!isCarried(k, o.withAiKey)) continue;
    const v = get(k);
    if (v !== null) items[k] = v;
  }
  return { app: 'DTX Web Editor', kind: 'settings', version: 1, from: o.from, at: o.now.toISOString(), items };
}

/** 読み込んだファイルを確かめる。このアプリの設定のファイルでなければ null */
export function parseSettingsFile(text: string): SettingsFile | null {
  let v: unknown;
  try {
    v = JSON.parse(text);
  } catch {
    return null;
  }
  if (!v || typeof v !== 'object') return null;
  const f = v as Partial<SettingsFile>;
  if (f.app !== 'DTX Web Editor' || f.kind !== 'settings' || f.version !== 1 || !f.items || typeof f.items !== 'object' || Array.isArray(f.items)) return null;
  const items: Record<string, string> = {};
  // 読み込むのは、このアプリの設定の名前で、文字の物だけ（ログインの札などが混ざっていても入れない）
  for (const [k, val] of Object.entries(f.items)) if (typeof val === 'string' && isCarried(k, true)) items[k] = val;
  return { app: 'DTX Web Editor', kind: 'settings', version: 1, from: typeof f.from === 'string' ? f.from : '', at: typeof f.at === 'string' ? f.at : '', items };
}

/** localStorage の名前の一覧 */
function storageKeys(): string[] {
  const out: string[] = [];
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k !== null) out.push(k);
    }
  } catch {
    // 使えない（プライベートモードなど）
  }
  return out;
}

function getItem(k: string): string | null {
  try {
    return localStorage.getItem(k);
  } catch {
    return null;
  }
}

/** いま書き出せる設定の数と、AI のキーを覚えているか */
export function settingsSummary(): { count: number; hasAiKey: boolean } {
  const keys = storageKeys();
  return { count: keys.filter((k) => isCarried(k, false)).length, hasAiKey: keys.includes(AI_KEY_ITEM) && !!getItem(AI_KEY_ITEM) };
}

const today = (d = new Date()) => `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;

/** 設定を JSON のファイルでダウンロードする。書き出した数を返す */
export function exportSettings(withAiKey: boolean): number {
  const file = makeSettingsFile(storageKeys(), getItem, { withAiKey, from: location.origin + location.pathname, now: new Date() });
  downloadBytes(`dtx-web-editor-settings-${today()}.json`, new TextEncoder().encode(JSON.stringify(file, null, 1)), 'application/json');
  return Object.keys(file.items).length;
}

/** 読み込んだ設定を書く（同じ名前の物は置き換え、ほかの設定はそのまま）。書けた数を返す */
export function applySettings(file: SettingsFile): number {
  let n = 0;
  for (const [k, v] of Object.entries(file.items)) {
    try {
      localStorage.setItem(k, v);
      n++;
    } catch {
      // 入りきらない・使えない
    }
  }
  return n;
}

// ---- 本体（このブラウザの保存領域）の曲 ----------------------------------------------------------

export interface BackupSong {
  song: LocalSong;
  /** 保存していない続き（自動保存）の控え。あれば開いて保存してから書き出す */
  unsaved: RecentEntry | null;
}

/** 本体の曲と、保存していない続きがあるか。Drive とつないでいない曲を先に */
export async function backupSongs(): Promise<BackupSong[]> {
  const [songs, recent] = await Promise.all([listLocalSongs(), listRecent()]);
  return songs
    .map((song) => ({ song, unsaved: recent.find((e) => e.local === song.id && (!e.saved || sidecarUnsaved(e))) ?? null }))
    .sort((a, b) => Number(!!a.song.drive) - Number(!!b.song.drive) || b.song.updatedAt - a.song.updatedAt);
}

/** ファイルの名前に使えない文字を _ に */
export const safeFileName = (s: string) => s.replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_').trim() || 'song';

/** 本体の曲を、曲フォルダごと ZIP でダウンロードする（ZIP の中は「曲フォルダの名前/…」。移った先で「ZIP を開く」で開ける） */
export async function exportLocalSongZip(id: string): Promise<{ name: string; files: number; bytes: number } | null> {
  const folder = await openLocalSong(id);
  if (!folder) return null;
  const top = safeFileName(folder.name);
  const files: Record<string, Uint8Array> = {};
  let bytes = 0;
  for (const f of folder.files.values()) {
    const data = new Uint8Array(await (await f.getFile()).arrayBuffer());
    files[`${top}/${f.path}`] = data;
    bytes += data.length;
  }
  const name = `${top}.zip`;
  downloadBytes(name, zipSync(files, { level: 0 }), 'application/zip');
  return { name, files: Object.keys(files).length, bytes };
}
