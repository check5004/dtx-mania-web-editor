// 曲を消す。DTXMania の曲（曲の一覧の右・Delete キー・同じ曲の点検・エディタのファイルメニュー）と、
// このブラウザに保存した曲（エディタのファイルメニュー）。確かめる画面は src/ui/RemoveSongDialog.tsx、
// 決まりとフォルダを消す所は src/nxlib/remove.ts。
// - 消す前に、何が消えるか（ファイルの数と大きさ・動画・譜面・成績・保存していない続き・一緒に消えるほかの曲）を見せる。元に戻せない
// - Google Drive にも曲があれば、ゴミ箱へ移すかを選ぶ（はじめはチェック）。移すなら印（gone）を付けて、ほかの PC も
//   前に合わせたままなら次の同期で消す。残すなら、この PC には取ってこない（同期の記録に「そのまま」）。成績だけの曲は残す
// - 同期と重ならないよう順番を取ってから（ほかの窓・タブの同期も待つ）。Drive を先に（できなければ何も消さない）、
//   次に「Drive に送らない」の印を書いてから消す（DTXMania が開いていて消せなかったファイルが残っても、同期が送らない）
// - 消したら、一覧・小さい画像・BGM の結果・最近の曲・保存していない続き・同期の設定の「足した曲」から外す。開いていれば閉じる
import { pl, tr } from '../i18n';
import { engine } from '../audio/engine';
import { DriveError } from '../drive/api';
import { canRedirect, signIn, tokenValid, useDriveAuth } from '../drive/auth';
import { getLocalSong, deleteLocalSong } from '../fs/local';
import { isDiskFolder, isLocalFolder, normPath, type SongFolder } from '../fs/folder';
import { deleteRecent, recentIn } from '../fs/recent';
import { dirAt } from '../nxlib/check';
import { folderStats, removeFolder, removeIfEmpty, removePlanOf, writeSkip, type FolderStats, type RemoveResult } from '../nxlib/remove';
import type { LibSong } from '../nxlib/scan';
import { dropRemovedSongs, ensureNxPerm, isNxScanning, nxPlaceOf, refreshNxFolder, rescanNx, rootDirOf, setNxView, useNxLib } from '../nxlib/store';
import { bytesText, levelText, SLOT_LABEL } from '../nxlib/view';
import { stopAudition, useAudition } from '../store/audition';
import { dismissToast, toast, updateToast, useEditor } from '../store/editor';
import { bumpLocal, localPlace, refreshLocalSongs } from '../store/localSongs';
import { hasUnsaved } from '../store/unsaved';
import { dropRemovedSong, libKey, trashRemovedSong } from '../sync/engine';
import { forgetAddedSong, songLibPath, usePcSync, withSyncState } from '../sync/store';
import { askRemoveSong, type RemoveAsk } from '../ui/RemoveSongDialog';
import { SLOT_COLOR } from '../ui/nxlib/parts';
import { closeDocument } from './fileActions';

/** 消している途中（続けて押しても 1 つずつ） */
let busy = false;

function errText(e: unknown): string {
  if (e instanceof DriveError && e.reason === 'auth') return tr('Google のログインが切れています', 'The Google sign-in has expired');
  return e instanceof Error ? e.message : String(e);
}

/** Drive の曲をどうするか（確かめる画面に出す） */
function driveAsk(st: FolderStats): RemoveAsk['drive'] {
  if (!st.link) return 'none';
  if (st.link.play) return 'play';
  return useDriveAuth.getState().connected ? 'ask' : 'offline';
}

/**
 * Drive の曲もゴミ箱へ移すとき、ログインが切れていたら取り直す（確かめる画面のボタンを押した直後なので、ログインの小窓を開ける）。
 * ページを切り替えるログインのときは、戻ってきたら何も覚えていないので、先にログインしてもらう
 */
async function ensureDrive(): Promise<boolean> {
  if (tokenValid()) return true;
  const fail = () => toast(tr('Google Drive にログインできなかったので、消すのをやめました（何も消していません）', "Couldn't sign in to Google Drive, so nothing was deleted"), 'warn', 8000);
  if (useDriveAuth.getState().redirect && canRedirect()) {
    toast(tr('Google Drive のログインが切れています。ログインし直してから、もう一度消してください（何も消していません）', 'The Google Drive sign-in has expired. Sign in again, then delete it again (nothing was deleted)'), 'warn', 10000, {
      label: tr('ログイン', 'Sign in'),
      run: () => void signIn({ action: 'connect' }),
    });
    return false;
  }
  if (await signIn({ action: 'connect' })) return true;
  fail();
  return false;
}

/** 譜面の名前（set.def の難易度名。無ければ枠の名前かファイルの名前） */
function chartLabel(c: LibSong['charts'][number]): string {
  return c.label || (c.slot ? SLOT_LABEL[c.slot] : c.file.replace(/\.[^.]+$/, ''));
}

/** 試聴していたら止める（消す曲の音を鳴らしたまま消さない） */
function stopAuditionOf(keys: readonly string[]) {
  const k = useAudition.getState().key;
  if (k && keys.includes(k)) stopAudition();
}

/**
 * DTXMania の曲を消す（確かめてから）。after は消したあとに選ぶ曲の候補（順に、残っている曲を選ぶ）。消したら true
 */
export async function removeNxSong(s: LibSong, o: { after?: readonly string[] } = {}): Promise<boolean> {
  if (busy) {
    toast(tr('いま、ほかの曲を消しています。終わってから、もう一度押してください', 'Another song is being deleted. Try again when it finishes'), 'info', 5000);
    return false;
  }
  const nx = useNxLib.getState();
  if (!nx.place) return false;
  const plan = removePlanOf(s, nx.songs, nx.boxes);
  if (!plan) {
    toast(
      tr(
        'この曲のフォルダは、DTXMania の曲を探す場所そのものなので、このアプリからは消せません。エクスプローラーで消してください',
        "This song's folder is the very place DTXMania songs are read from, so it can't be deleted here. Delete it in File Explorer",
      ),
      'warn',
      9000,
    );
    return false;
  }
  if (!(await ensureNxPerm())) {
    toast(tr('DTXMania のフォルダに書く許可が無いので、消せません', "There's no permission to write to the DTXMania folder, so it can't be deleted"), 'error', 6000);
    return false;
  }
  const ids = new Set(plan.songs.map((x) => x.id));
  const boxKeys = new Set(plan.boxes.map((b) => b.key));
  const name = plan.path[plan.path.length - 1];
  const root = await rootDirOf(plan.root);
  const parent = root && (plan.path.length > 1 ? await dirAt(root, plan.path.slice(0, -1)).catch(() => null) : root);
  const dir = parent ? await parent.getDirectoryHandle(name).catch(() => null) : null;
  if (!root || !parent || !dir) {
    // もう無い（エクスプローラーで消した・動かした）：一覧から外すだけ
    await dropRemovedSongs(ids, boxKeys);
    toast(tr('この曲のフォルダはもうありません。一覧から外しました', "This song's folder is already gone. It was taken off the list"), 'info', 6000);
    return false;
  }
  busy = true;
  try {
    const stats = await folderStats(dir);
    const ed = useEditor.getState();
    let open = false;
    if (isDiskFolder(ed.folder)) open = (await dir.resolve(ed.folder.dir).catch(() => null)) !== null;
    const drafts = [...new Set(plan.songs.flatMap((x) => useNxLib.getState().drafts[x.id] ?? []))];
    const drive = driveAsk(stats);
    const title = s.title || name;
    const ans = await askRemoveSong({
      kind: 'nx',
      title,
      artist: s.artist,
      where: [root.name, ...plan.path],
      charts: s.charts.map((c) => ({ label: chartLabel(c), level: levelText(c.head.level), color: c.slot ? SLOT_COLOR[c.slot] : undefined })),
      stats,
      plays: plan.songs.reduce((n, x) => n + x.charts.reduce((m, c) => m + (c.score?.plays ?? 0), 0), 0),
      drafts,
      open,
      unsaved: open && hasUnsaved(),
      others: plan.songs.slice(1).map((x) => ({
        title: x.title || x.path[x.path.length - 1],
        where: x.path.length > plan.path.length ? `${x.path.slice(plan.path.length).join('/')}/` : tr('同じ set.def', 'same set.def'),
      })),
      drive,
      sync: usePcSync.getState().settings.on,
    });
    if (!ans) return false;
    const trash = drive === 'ask' && ans.drive;
    if (trash && !(await ensureDrive())) return false;
    const lib = await songLibPath(plan).catch(() => null);
    const wasScanning = isNxScanning();
    const at0 = useNxLib.getState().at;
    // 最近の曲（自動保存の控え）：消す前に探す（消したあとのフォルダとは比べられないことがある）
    const recent = await recentIn(dir).catch(() => [] as string[]);

    let waitId = 0;
    const waiting = () => {
      if (!waitId) waitId = toast(tr('同期が終わるのを待っています。終わったら消します…', 'Waiting for the sync to finish. It will be deleted after that…'), 'info', 600_000);
    };
    if (usePcSync.getState().status === 'busy') waiting();
    let res: RemoveResult;
    try {
      res = await withSyncState(async (state) => {
        if (waitId) dismissToast(waitId);
        // 1) Drive（できなければ、この PC のファイルも消さない）
        if (stats.link) await dropRemovedSong({ state, folderId: stats.link.folderId, root: plan.root, path: plan.path, lib, title, trash });
        // 2) 開いていれば閉じる・試聴を止める（消すファイルを読みながら消さない）
        stopAuditionOf(plan.songs.map((x) => `nx:${x.id}`));
        if (open) {
          engine.stop();
          // エディタから消した：曲の一覧へ（残った同じ曲を選ぶ）。ホーム・曲の一覧から消したなら、その画面のまま
          closeDocument(useEditor.getState().screen === 'home' ? 'home' : 'songs');
        }
        // 3) 「Drive に送らない」の印を先に書いてから消す
        await writeSkip(dir).catch(() => {});
        const tid = toast(tr(`「${title}」を消しています…`, `Deleting "${title}"…`), 'info', 600_000);
        let shown = 0;
        try {
          const r = await removeFolder(parent, name, {
            onProgress: (done, total) => {
              const t = Date.now();
              if (total < 20 || t - shown < 150) return;
              shown = t;
              updateToast(tid, { text: tr(`「${title}」を消しています… ${done} / ${total}`, `Deleting "${title}"… ${done} / ${total}`) });
            },
          });
          // 曲名のフォルダが二重：空になった外のフォルダも
          if (r.gone && plan.outer) {
            const up = plan.path.length > 2 ? await dirAt(root, plan.path.slice(0, -2)).catch(() => null) : root;
            if (up) await removeIfEmpty(up, plan.path[plan.path.length - 2]);
          }
          return r;
        } finally {
          dismissToast(tid);
        }
      }, waiting);
    } catch (e) {
      if (waitId) dismissToast(waitId);
      toast(
        trash
          ? tr(`Google Drive の曲をゴミ箱へ移せなかったので、消すのをやめました（何も消していません）: ${errText(e)}`, `Couldn't move the song on Google Drive to the trash, so nothing was deleted: ${errText(e)}`)
          : tr(`消せませんでした: ${errText(e)}`, `Couldn't delete it: ${errText(e)}`),
        'error',
        10000,
      );
      return false;
    }

    // 4) 片付け：一覧（残った物があれば、そのフォルダを読み直す）・最近の曲・同期の設定
    await dropRemovedSongs(ids, boxKeys);
    if (!res.gone) await refreshNxFolder(plan.root, plan.path).catch(() => {});
    // 消している間に一覧を読み直していた：消した曲が戻っていることがあるので、もう一度
    if (wasScanning || isNxScanning() || useNxLib.getState().at !== at0) void rescanNx();
    const gone = new Set(recent);
    if (res.gone) for (const id of await recentIn(dir).catch(() => [] as string[])) gone.add(id);
    for (const id of gone) await deleteRecent(id).catch(() => {});
    if (gone.size) bumpLocal();
    if (lib && res.gone) forgetAddedSong(libKey(lib));
    const songs = useNxLib.getState().songs;
    const next = (o.after ?? []).find((id) => !ids.has(id) && songs.some((x) => x.id === id));
    if (next) setNxView({ sel: next });

    // 5) 知らせる（同じ曲名の曲がほかにもあるので、フォルダの名前が違えば添える）
    const n = plan.songs.length;
    const named = name.normalize('NFC') !== title.normalize('NFC') ? tr(`「${title}」（${name}）`, `"${title}" (${name})`) : tr(`「${title}」`, `"${title}"`);
    const what = n > 1 ? tr(`${named}ほか ${n - 1} 曲`, `${named} and ${n - 1} more ${pl(n - 1, 'song')}`) : named;
    const driveNote = !stats.link
      ? ''
      : trash
        ? tr('Google Drive の曲はゴミ箱へ移しました（30 日は戻せます）。', 'The song on Google Drive was moved to the trash (it can be restored for 30 days).')
        : stats.link.play
          ? ''
          : tr('Google Drive の曲は残しました。', 'The song on Google Drive was kept.');
    if (res.gone) {
      toast(
        tr(`${what}を消しました（${stats.files.toLocaleString()} 個 · ${bytesText(stats.bytes)}）。${driveNote}`, `Deleted ${what} (${stats.files.toLocaleString()} ${pl(stats.files, 'file')} · ${bytesText(stats.bytes)}). ${driveNote}`).trim(),
        'ok',
        7000,
      );
    } else {
      const left = res.left.filter((x) => x !== './');
      const names = left.slice(0, 3).join(tr('、', ', ')) + (left.length > 3 ? tr(` ほか ${left.length - 3} 個`, ` and ${left.length - 3} more`) : '');
      toast(
        tr(
          `${what}のファイルを ${res.removed} 個消しましたが、${left.length || 1} 個は消せませんでした（DTXMania などが開いているかもしれません）。閉じてから、もう一度消してください。残った物は同期しません。${names ? `\n${names}` : ''}`,
          `Deleted ${res.removed} ${pl(res.removed, 'file')} of ${what}, but ${left.length || 1} could not be deleted (DTXMania or another program may have them open). Close it and delete again. What's left isn't synced.${names ? `\n${names}` : ''}`,
        ),
        'warn',
        15000,
      );
    }
    return true;
  } finally {
    busy = false;
  }
}

/** このブラウザに保存した曲を消す（エディタのファイルメニュー。確かめてから。Drive の曲もゴミ箱へ移せる） */
async function removeLocalSong(folder: SongFolder & { local: string; dir: FileSystemDirectoryHandle }): Promise<boolean> {
  const id = folder.local;
  const rec = await getLocalSong(id);
  const stats = await folderStats(folder.dir);
  const ed = useEditor.getState();
  const title = ed.doc.fields['TITLE'] || rec?.name || folder.name;
  const sib = ed.meta.siblings.length ? ed.meta.siblings.map((x) => x.label || x.file.replace(/\.[^.]+$/, '')) : [ed.meta.fileName.replace(/\.[^.]+$/, '')];
  const drive = driveAsk(stats);
  const ans = await askRemoveSong({
    kind: 'local',
    title,
    artist: ed.doc.fields['ARTIST'] ?? '',
    where: [localPlace(), rec?.name ?? folder.name],
    charts: sib.map((label) => ({ label })),
    stats,
    plays: 0,
    drafts: [],
    open: true,
    unsaved: hasUnsaved(),
    others: [],
    drive,
    sync: false,
  });
  if (!ans) return false;
  const trash = drive === 'ask' && ans.drive;
  if (trash && stats.link) {
    if (!(await ensureDrive())) return false;
    try {
      await trashRemovedSong(stats.link.folderId);
    } catch (e) {
      toast(tr(`Google Drive の曲をゴミ箱へ移せなかったので、消すのをやめました（何も消していません）: ${errText(e)}`, `Couldn't move the song on Google Drive to the trash, so nothing was deleted: ${errText(e)}`), 'error', 10000);
      return false;
    }
  }
  engine.stop();
  if (useEditor.getState().folder?.local === id) closeDocument('home');
  await deleteLocalSong(id);
  bumpLocal();
  void refreshLocalSongs();
  toast(
    tr(`「${title}」を${localPlace()}から消しました（${stats.files.toLocaleString()} 個 · ${bytesText(stats.bytes)}）。${trash ? 'Google Drive の曲はゴミ箱へ移しました（30 日は戻せます）。' : ''}`, `Deleted "${title}" from ${localPlace()} (${stats.files.toLocaleString()} ${pl(stats.files, 'file')} · ${bytesText(stats.bytes)}). ${trash ? 'The song on Google Drive was moved to the trash (it can be restored for 30 days).' : ''}`).trim(),
    'ok',
    7000,
  );
  return true;
}

/** エディタで開いている曲を消せるか（ファイルメニュー）：DTXMania の曲の中の曲か、このブラウザに保存した曲 */
export function canRemoveOpenSong(): boolean {
  const f = useEditor.getState().folder;
  return isLocalFolder(f) || (isDiskFolder(f) && !!useNxLib.getState().openAt);
}

/** エディタで開いている曲を消す（ファイルメニューの「この曲を消す…」）。消したら true */
export async function removeOpenSong(): Promise<boolean> {
  const ed = useEditor.getState();
  const f = ed.folder;
  if (isLocalFolder(f)) return removeLocalSong(f);
  if (!isDiskFolder(f)) return false;
  const at = useNxLib.getState().openAt ?? (await nxPlaceOf(f.dir).catch(() => null));
  if (!at) {
    toast(tr('DTXMania の曲のフォルダの外の曲は、このアプリからは消せません。エクスプローラーで消してください', "Songs outside the DTXMania song folders can't be deleted here. Delete them in File Explorer"), 'info', 7000);
    return false;
  }
  const same = (x: LibSong) => x.root === at.root && normPath(x.path.join('/')) === normPath(at.path.join('/'));
  const file = normPath(ed.meta.fileName);
  const find = () => {
    const here = useNxLib.getState().songs.filter(same);
    return here.find((x) => x.charts.some((c) => normPath(c.file) === file)) ?? here[0];
  };
  let s = find();
  if (!s) {
    // まだ一覧に無い（新しく保存したばかり）：このフォルダだけ読む
    await refreshNxFolder(at.root, at.path).catch(() => {});
    s = find();
  }
  if (!s) {
    toast(tr('この曲を DTXMania の曲の一覧に見つけられませんでした。曲の一覧を読み直してから消してください', "Couldn't find this song in the DTXMania song list. Reload the song list, then delete it there"), 'warn', 8000);
    return false;
  }
  // 同じ曲がほかにもあれば、消したあとはそちらを選ぶ
  const key = (x: LibSong) => `${x.title.normalize('NFKC').trim().toLowerCase()}\u0000${x.artist.normalize('NFKC').trim().toLowerCase()}`;
  const k = key(s);
  const after = useNxLib
    .getState()
    .songs.filter((x) => x.id !== s.id && key(x) === k)
    .map((x) => x.id);
  return removeNxSong(s, { after });
}
