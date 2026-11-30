// DTXMania の曲を消す：曲のフォルダを、中のファイルごと消す（曲の一覧の右・Delete キー・同じ曲の点検・エディタのファイルメニュー）。
// ここは決まりとフォルダの読み書きだけ（確かめる画面・Drive・同期・一覧の片付けは src/app/removeSong.ts）。
// - 消すのはフォルダごと。set.def の別の #TITLE や、中のフォルダの曲も一緒に消えるので、確かめる画面に出す（removePlanOf）
// - 曲名のフォルダが二重（外のフォルダに、この曲のフォルダだけ）なら、空になった外のフォルダも消す
// - 選んだ場所そのもの（DTXFiles など）が曲のときは消さない
// - ブラウザからはパソコンのごみ箱に入れられないので、元に戻せない。1 つずつ消して、消せなかったファイル（DTXMania が開いているなど）を返す
import { normPath } from '../fs/folder';
import { kindOf, VIDEO_FILE } from '../sync/kind';
import { LINK_NAME, type LibBox, type LibSong } from './scan';

export interface RemovePlan {
  /** 場所の鍵と、場所からの曲のフォルダの並び（空にはならない） */
  root: string;
  path: string[];
  /** 一緒に消える曲（この曲・同じ set.def のほかの #TITLE・中のフォルダの曲）。この曲が先頭 */
  songs: LibSong[];
  /** 中のフォルダの BOX（一覧から外す） */
  boxes: LibBox[];
  /** 曲名のフォルダが二重：空になった外のフォルダも消す */
  outer: boolean;
}

function under(path: readonly string[], base: readonly string[]): boolean {
  const a = normPath(path.join('/'));
  const b = normPath(base.join('/'));
  return a === b || a.startsWith(`${b}/`);
}

/** 曲を消すと何が消えるか。選んだ場所そのものが曲のフォルダ（並びが空）なら null（消せない） */
export function removePlanOf(s: LibSong, songs: readonly LibSong[], boxes: readonly LibBox[] = []): RemovePlan | null {
  if (!s.path.length) return null;
  const same = songs.filter((x) => x.id !== s.id && x.root === s.root && under(x.path, s.path));
  // 同じフォルダの曲（set.def のほかの #TITLE）を先に、中のフォルダの曲はあとに
  same.sort((a, b) => a.path.length - b.path.length || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  return {
    root: s.root,
    path: [...s.path],
    songs: [s, ...same],
    boxes: boxes.filter((b) => b.root === s.root && !!b.path && b.path.length > s.path.length && under(b.path, s.path)),
    outer: s.doubled && s.path.length >= 2,
  };
}

export interface FolderStats {
  files: number;
  bytes: number;
  /** 動画（大きさと、曲のフォルダからのパス） */
  video: number;
  videos: string[];
  /** DTXMania の成績・ゴーストのファイル */
  scoreFiles: number;
  /** このアプリの作業ファイル（譜面の名前.dtxe.json） */
  work: number;
  /** Google Drive とのつなぎの記録（.dtxe-drive.json）。play は成績だけ合わせている曲 */
  link: { folderId: string; play: boolean; text: string } | null;
  /** 「Drive に送らない」の印だけ */
  skip: boolean;
  /** 読めないフォルダがあった（数は少なめ） */
  partial: boolean;
}

const MAX_DEPTH = 24;
const MAX_FILES = 50_000;

/** 曲のフォルダの中身を数える（中のフォルダも全部。中身は読まない。つなぎの記録だけ読む） */
export async function folderStats(dir: FileSystemDirectoryHandle): Promise<FolderStats> {
  const st: FolderStats = { files: 0, bytes: 0, video: 0, videos: [], scoreFiles: 0, work: 0, link: null, skip: false, partial: false };
  const walk = async (d: FileSystemDirectoryHandle, prefix: string, depth: number): Promise<void> => {
    const subs: [string, FileSystemDirectoryHandle][] = [];
    try {
      for await (const [name, h] of d.entries()) {
        if (h.kind === 'directory') {
          subs.push([name, h as FileSystemDirectoryHandle]);
          continue;
        }
        if (st.files >= MAX_FILES) {
          st.partial = true;
          return;
        }
        const path = prefix ? `${prefix}/${name}` : name;
        st.files++;
        let f: File | null = null;
        try {
          f = await (h as FileSystemFileHandle).getFile();
        } catch {
          st.partial = true;
        }
        const size = f?.size ?? 0;
        st.bytes += size;
        if (VIDEO_FILE.test(name)) {
          st.video += size;
          st.videos.push(path);
        }
        if (kindOf(name) === 'play') st.scoreFiles++;
        if (name.toLowerCase().endsWith('.dtxe.json')) st.work++;
        if (!prefix && name.toLowerCase() === LINK_NAME && f) {
          try {
            const text = await f.text();
            const j = JSON.parse(text) as { folderId?: unknown; play?: unknown; skip?: unknown };
            if (typeof j.folderId === 'string' && j.folderId) st.link = { folderId: j.folderId, play: j.play === true, text };
            else if (j.skip === true) st.skip = true;
          } catch {
            // 読めない記録は無いのと同じ
          }
        }
      }
    } catch {
      st.partial = true;
      return;
    }
    if (depth >= MAX_DEPTH) {
      if (subs.length) st.partial = true;
      return;
    }
    for (const [name, h] of subs) await walk(h, prefix ? `${prefix}/${name}` : name, depth + 1);
  };
  await walk(dir, '', 0);
  st.videos.sort();
  return st;
}

export interface RemoveResult {
  /** 消したファイルの数 */
  removed: number;
  /** 消せなかったファイル（曲のフォルダからのパス。フォルダは「/」で終わる） */
  left: string[];
  /** 曲のフォルダが無くなった */
  gone: boolean;
}

interface Entry {
  parent: FileSystemDirectoryHandle;
  name: string;
  path: string;
  depth: number;
}

/**
 * parent の中のフォルダ name を、中のファイルごと消す。ファイルを 1 つずつ消してから、深いフォルダから消す
 * （DTXMania が開いているファイルなどは消せずに残る。残った物を left で返す）。もう無ければ gone で removed 0
 */
export async function removeFolder(parent: FileSystemDirectoryHandle, name: string, o: { onProgress?: (done: number, total: number) => void } = {}): Promise<RemoveResult> {
  let top: FileSystemDirectoryHandle;
  try {
    top = await parent.getDirectoryHandle(name);
  } catch (e) {
    if (e instanceof Error && e.name === 'NotFoundError') return { removed: 0, left: [], gone: true };
    throw e;
  }
  const files: Entry[] = [];
  const dirs: Entry[] = [];
  const left: string[] = [];
  const walk = async (d: FileSystemDirectoryHandle, prefix: string, depth: number): Promise<void> => {
    const subs: [string, FileSystemDirectoryHandle][] = [];
    for await (const [n, h] of d.entries()) {
      const path = prefix ? `${prefix}/${n}` : n;
      if (h.kind === 'file') files.push({ parent: d, name: n, path, depth });
      else subs.push([n, h as FileSystemDirectoryHandle]);
    }
    for (const [n, h] of subs) {
      const path = prefix ? `${prefix}/${n}` : n;
      dirs.push({ parent: d, name: n, path, depth: depth + 1 });
      if (depth + 1 > MAX_DEPTH) continue;
      try {
        await walk(h, path, depth + 1);
      } catch {
        // 読めないフォルダ：下で消せなければ残る
      }
    }
  };
  await walk(top, '', 0);
  let removed = 0;
  const total = files.length;
  for (const f of files) {
    try {
      await f.parent.removeEntry(f.name);
      removed++;
    } catch (e) {
      if (!(e instanceof Error && e.name === 'NotFoundError')) left.push(f.path);
    }
    o.onProgress?.(removed + left.length, total);
  }
  // 深いフォルダから（空でなければ消えない＝中に残ったファイルがある）
  dirs.sort((a, b) => b.depth - a.depth);
  const leftDirs = new Set<string>();
  for (const d of dirs) {
    try {
      await d.parent.removeEntry(d.name);
    } catch (e) {
      if (!(e instanceof Error && e.name === 'NotFoundError')) leftDirs.add(d.path);
    }
  }
  let gone = false;
  try {
    await parent.removeEntry(name);
    gone = true;
  } catch (e) {
    gone = e instanceof Error && e.name === 'NotFoundError';
  }
  // 消せなかったファイルの無いフォルダ（読めなかった・あとから増えた）だけ、フォルダとして出す
  for (const p of leftDirs) if (!left.some((x) => x.startsWith(`${p}/`))) left.push(`${p}/`);
  if (!gone && !left.length) left.push('./');
  return { removed, left, gone };
}

/** 空になった外のフォルダ（曲名のフォルダが二重）を消す。空でなければ消さない */
export async function removeIfEmpty(parent: FileSystemDirectoryHandle, name: string): Promise<boolean> {
  try {
    const d = await parent.getDirectoryHandle(name);
    for await (const _ of d.entries()) return false;
    await parent.removeEntry(name);
    return true;
  } catch {
    return false;
  }
}

/** 「Drive に送らない」の印（消している途中で残ったファイルを、同期が送ったり、ほかの PC から消したりしないように先に書く） */
export const SKIP_TEXT = JSON.stringify({ v: 1, skip: true });

/** 曲のフォルダに「Drive に送らない」の印を書く（つなぎの記録は消える） */
export async function writeSkip(dir: FileSystemDirectoryHandle): Promise<void> {
  const fh = await dir.getFileHandle(LINK_NAME, { create: true });
  const w = await fh.createWritable();
  await w.write(SKIP_TEXT);
  await w.close();
}
