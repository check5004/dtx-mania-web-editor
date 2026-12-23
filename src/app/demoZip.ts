// デモ曲の ZIP（public/demo/neon-skyline.zip。scripts/make-demo-zip.mjs で作る）の決まり。開く所は src/app/demoSong.ts。
import type { SongFolder } from '../fs/folder';
import type { Lang } from '../i18n';

export const DEMO_NAME = 'Neon Skyline';
/** 画面に出す大きさ（MB。src/app/demoZip.test.ts が本物の ZIP と比べる） */
export const DEMO_MB = 4.5;

const WORK = 'mstr.dtxe.json';
const WORK_JA = 'mstr.dtxe.ja.json';

/** セクションとステムの名前を書いた作業ファイルは、英語と日本語が入っている：画面の言語の方だけを残す（音と譜面はどの言語も同じ） */
export function pickWorkFile(folder: SongFolder, lang: Lang): SongFolder {
  const ja = folder.files.get(WORK_JA);
  if (ja && lang === 'ja') folder.files.set(WORK, { ...ja, path: WORK, name: WORK });
  folder.files.delete(WORK_JA);
  return folder;
}
