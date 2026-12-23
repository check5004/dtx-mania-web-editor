// PC のフォルダの曲を ZIP に書き出すとき、どのファイルを入れるか（src/app/fileActions.ts の exportFolderZip）。
// ステム（原曲を楽器ごとに分けた音）と作業ファイル（.dtxe.json）は、入れるかを選べるように分けておく。
import { syncedPath } from '../drive/sync';
import { normPath, type FolderFile, type SongFolder } from '../fs/folder';
import { songFilesOf } from '../fs/songDir';

/** ZIP に入れる物の選び方 */
export interface ZipChoice {
  /** ステム（stems/ と、作業ファイルに書いたステムのファイル） */
  stems: boolean;
  /** 作業ファイル（譜面の名前.dtxe.json） */
  work: boolean;
}

export interface ZipGroup {
  files: FolderFile[];
  bytes: number;
}

export interface ZipPlan {
  /** いつも入れる物（譜面・音・画像・動画・set.def など） */
  base: ZipGroup;
  stems: ZipGroup;
  work: ZipGroup;
}

const group = (files: FolderFile[]): ZipGroup => ({ files, bytes: files.reduce((a, f) => a + f.size, 0) });

/** 作業ファイルか（譜面の名前.dtxe.json） */
export function isWorkFile(path: string): boolean {
  return /\.dtxe\.json$/i.test(path);
}

/**
 * 曲フォルダのファイルを、いつも入れる物・ステム・作業ファイルに分ける。
 * chartRefs：譜面が使うファイル（正規化したパス）。stems/ の中でも、譜面が鳴らす音（ドラム抜きの BGM など）は外さない。
 * stemRefs：作業ファイルに書いたステムのファイル（正規化したパス。stems/ の外に置いた物も拾う）。
 * つなぎの記録・自動保存・OS のファイルは入れない。中にほかの曲のフォルダがあれば、その中は入れない
 */
export function planZip(folder: SongFolder, chartRefs: ReadonlySet<string>, stemRefs: ReadonlySet<string>): ZipPlan {
  const refs = new Set([...chartRefs, ...stemRefs]);
  const base: FolderFile[] = [];
  const stems: FolderFile[] = [];
  const work: FolderFile[] = [];
  for (const f of songFilesOf(folder, refs)) {
    if (!syncedPath(f.path)) continue;
    const key = normPath(f.path);
    if (isWorkFile(key)) work.push(f);
    else if ((key.startsWith('stems/') || stemRefs.has(key)) && !chartRefs.has(key)) stems.push(f);
    else base.push(f);
  }
  return { base: group(base), stems: group(stems), work: group(work) };
}

/** 選んだ物を入れたときのファイル（入れる順） */
export function zipFilesOf(plan: ZipPlan, c: ZipChoice): FolderFile[] {
  return [...plan.base.files, ...(c.stems ? plan.stems.files : []), ...(c.work ? plan.work.files : [])];
}

/** 選んだ物を入れたときの大きさ（バイト）とファイルの数 */
export function zipSizeOf(plan: ZipPlan, c: ZipChoice): { bytes: number; files: number } {
  const g = [plan.base, ...(c.stems ? [plan.stems] : []), ...(c.work ? [plan.work] : [])];
  return { bytes: g.reduce((a, x) => a + x.bytes, 0), files: g.reduce((a, x) => a + x.files.length, 0) };
}
