// 新しい版に読み込み直したあと、開いていた曲・難易度・位置に戻る（src/store/pwa.ts の applyUpdate から）。
// 読み込み直す前に、開いていた譜面の控え（自動保存）の名前と位置をこのタブ（sessionStorage）に書き置きし、
// 開き直したあとでそれを読んで、控えから曲を開き直す。保存していない変更は、控えの続きから開く。
// PC の曲フォルダは、読み込み直すとブラウザの許可が切れることがある：そのときは「続きを開く」を押してもらう（押した操作の中で許可を聞ける）。
import { tr } from '../i18n';
import { getRecent, recentIdFor } from '../fs/recent';
import { setCursorBeat, setView, toast, useEditor } from '../store/editor';
import { confirmDialog } from '../ui/dialogs';
import { openRecent } from './fileActions';

const KEY = 'dtxe.resume.v1';
/** 読み込み直しにかかる時間より十分に長く。これより古い書き置きは使わない（読み込み直さなかった・あとで手で読み込み直した） */
export const RESUME_FRESH_MS = 2 * 60_000;

export interface ResumeNote {
  /** 自動保存の控えの名前 */
  id: string;
  fileName: string;
  cursorBeat: number;
  scrollBeat: number;
  pxPerBeat: number;
  div: number;
  follow: boolean;
  /** 書いた時刻 */
  at: number;
}

const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/** 書き置きを読む（形が違う・古い・先の時刻なら null） */
export function parseResume(raw: string | null | undefined, now: number): ResumeNote | null {
  if (!raw) return null;
  let o: Partial<ResumeNote> | null;
  try {
    o = JSON.parse(raw) as Partial<ResumeNote> | null;
  } catch {
    return null;
  }
  if (!o || typeof o.id !== 'string' || !o.id || typeof o.fileName !== 'string' || !o.fileName) return null;
  if (!num(o.cursorBeat) || !num(o.scrollBeat) || !num(o.pxPerBeat) || !num(o.div) || !num(o.at)) return null;
  if (o.at > now + 5000 || now - o.at > RESUME_FRESH_MS) return null;
  return {
    id: o.id,
    fileName: o.fileName,
    cursorBeat: Math.max(0, o.cursorBeat),
    scrollBeat: Math.max(-1, o.scrollBeat),
    pxPerBeat: Math.max(10, Math.min(480, o.pxPerBeat)),
    div: o.div > 0 ? o.div : 16,
    follow: o.follow !== false,
    at: o.at,
  };
}

/**
 * 読み込み直す前：エディタで開いている譜面の書き置きを残す（自動保存を済ませてから呼ぶ）。
 * 控えに今の譜面が入っていたら true（読み込み直しても、変更はなくならない）
 */
export async function leaveResumeNote(): Promise<boolean> {
  const s = useEditor.getState();
  if (s.screen !== 'editor') return false;
  const id = s.meta.recentId ?? recentIdFor(s.folder, s.meta.fileName);
  const now = Date.now();
  const note: ResumeNote = { id, fileName: s.meta.fileName, cursorBeat: s.cursorBeat, scrollBeat: s.view.scrollBeat, pxPerBeat: s.view.pxPerBeat, div: s.view.div, follow: s.view.follow, at: now };
  try {
    sessionStorage.setItem(KEY, JSON.stringify(note));
  } catch {
    return false;
  }
  // 控えに書けているか（書けないブラウザ・失敗したときは、ブラウザの「離れますか？」をそのまま出す）
  const e = await getRecent(id);
  return !!e && e.fileName.toLowerCase() === note.fileName.toLowerCase() && now - e.updatedAt < 30_000;
}

/** 書き置きを消す（読み込み直すのをやめたとき） */
export function dropResumeNote() {
  try {
    sessionStorage.removeItem(KEY);
  } catch {
    // 使えなければ、もともと無い
  }
}

function takeNote(): ResumeNote | null {
  try {
    const raw = sessionStorage.getItem(KEY);
    if (raw === null) return null;
    sessionStorage.removeItem(KEY);
    return parseResume(raw, Date.now());
  } catch {
    return null;
  }
}

/** アプリを開いたとき：書き置きがあれば、開いていた曲・難易度・位置に戻る。version はいまの版（知らせに出す） */
export async function resumeAfterReload(version: string): Promise<void> {
  const note = takeNote();
  if (!note) return;
  const e = await getRecent(note.id);
  if (!e || useEditor.getState().screen !== 'home') return;
  // PC の曲フォルダ：許可が残っていなければ、押してもらってから開く（許可は操作の中でしか聞けない）
  let ask = false;
  if (!e.local && e.dir) {
    try {
      ask = !!e.dir.queryPermission && (await e.dir.queryPermission({ mode: 'readwrite' })) !== 'granted';
    } catch {
      ask = true;
    }
  }
  const name = e.folderName || e.title;
  if (ask) {
    const ok = await confirmDialog({
      title: tr(`新しい版（v${version}）になりました`, `Updated to the new version (v${version})`),
      body: tr(
        `開いていた「${name}」（${e.fileName}）の続きに戻ります。PC の曲フォルダを開き直すので、このあとブラウザがフォルダの許可を聞くことがあります。`,
        `Go back to where you were in "${name}" (${e.fileName}). The song folder on your PC is opened again, so the browser may ask for permission to the folder.`,
      ),
      ok: tr('続きを開く', 'Continue'),
      cancel: tr('あとで', 'Later'),
    });
    if (!ok) {
      toast(tr('続きは、ホームの「最近の曲」から開けます', 'You can continue from Recent songs on the home screen'), 'info', 6000);
      return;
    }
  }
  if (useEditor.getState().screen !== 'home') return;
  await openRecent(e);
  const s = useEditor.getState();
  if (s.screen !== 'editor' || s.meta.fileName.toLowerCase() !== note.fileName.toLowerCase()) return;
  setCursorBeat(note.cursorBeat);
  setView({ scrollBeat: note.scrollBeat, pxPerBeat: note.pxPerBeat, div: note.div, follow: note.follow });
  if (!ask) toast(tr(`新しい版（v${version}）になりました。開いていた所に戻りました`, `Updated to v${version}. You are back where you were`), 'ok', 5000);
}
