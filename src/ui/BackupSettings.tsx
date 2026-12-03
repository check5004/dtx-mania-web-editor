// 設定 ›「データの書き出し」：このブラウザ（このサイトのアドレス）に保存している物を、ほかのブラウザ・ほかのアドレスへ持っていく。
// 設定の書き出しと読み込み・本体の曲の ZIP・音源ライブラリの ZIP（と戻す）と、移った先でつなぎ直す物の案内。作りは src/store/backup.ts。
// 設定の画面はエディタからしか開けないので、移った先の何も無いホームからも開けるよう、ホームのいちばん下（HomeLinks）から同じ中身を小窓で開く。
import { useEffect, useRef, useState } from 'react';
import { autosaveNow, openRecent } from '../app/fileActions';
import { pl, tr } from '../i18n';
import { applySettings, backupSongs, exportLocalSongZip, exportSettings, parseSettingsFile, settingsSummary, type BackupSong } from '../store/backup';
import { openPage, toast, useEditor } from '../store/editor';
import { exportZip as exportLibraryZip, importZip as importLibraryZip, loadLibrary, useLibrary } from '../store/library';
import { localPlace, useLocalSongs } from '../store/localSongs';
import { confirmDialog, customDialog } from './dialogs';
import { Icon } from './icons';
import { sizeText } from './LocalStorage';
import './backup.css';

export function BackupSettings() {
  return (
    <div className="settings-col bk-set">
      <h2>{tr('データの書き出し', 'Back up your data')}</h2>
      <BackupBody />
    </div>
  );
}

/** ホームから開く小窓（中身は設定の画面と同じ） */
export function openBackupDialog() {
  void customDialog<null>(
    (done) => (
      <>
        <header className="bk-modal-head">
          <h2>{tr('データの書き出し・読み込み', 'Back up and restore')}</h2>
          <button className="ib" onClick={() => done(null)} aria-label={tr('閉じる', 'Close')} title={tr('閉じる', 'Close')}>
            {Icon.close(16)}
          </button>
        </header>
        <BackupBody onLeave={() => done(null)} home />
      </>
    ),
    { className: 'bk-modal' },
  );
}

/** onLeave：ほかの画面へ移る前に呼ぶ（小窓を閉じる）。home：ホームの小窓（エディタの中の画面へは行かない） */
function BackupBody({ onLeave, home = false }: { onLeave?: () => void; home?: boolean }) {
  return (
    <>
      <p className="lbl bk-lead">
        {tr(
          '曲・設定・音源ライブラリは、このブラウザの中に、サイトのアドレスごとに分けて保存しています。ほかのブラウザや、アプリのアドレスが変わった先で続けるときは、ここで書き出して、移った先で読み込みます。',
          'Songs, settings and the sound library are kept inside this browser, separately for each site address. To carry on in another browser, or after the app moves to a new address, export them here and load them there.',
        )}
      </p>
      <SettingsCard />
      <SongsCard onLeave={onLeave} />
      <LibraryCard home={home} />
      <AgainCard />
    </>
  );
}

function SettingsCard() {
  const [sum, setSum] = useState(settingsSummary);
  const [withKey, setWithKey] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const doExport = () => {
    const n = exportSettings(withKey && sum.hasAiKey);
    toast(tr(`設定を ${n} 件書き出しました`, `Exported ${n} ${pl(n, 'setting')}`), 'ok');
  };
  const doImport = async (file: File | undefined) => {
    if (!file) return;
    const f = parseSettingsFile(await file.text());
    if (!f) {
      toast(tr('このアプリの設定のファイルではありません', "This isn't a settings file from this app"), 'error', 7000);
      return;
    }
    const n = Object.keys(f.items).length;
    const hasKey = 'dtxe.ai.key' in f.items;
    const when = f.at ? new Date(f.at).toLocaleString() : '';
    const ok = await confirmDialog({
      title: tr('設定を読み込みますか？', 'Load these settings?'),
      body: [
        tr(`${n} 件の設定を読み込みます。同じ設定は置き換わります。`, `This loads ${n} ${pl(n, 'setting')}. Settings with the same name are replaced.`),
        f.from || when ? tr(`書き出した所: ${[f.from, when].filter(Boolean).join(' · ')}`, `Exported from: ${[f.from, when].filter(Boolean).join(' · ')}`) : '',
        hasKey ? tr('AI のキー（OpenRouter）も入っています。読み込んだら、このファイルは消してください。', 'It includes the AI key (OpenRouter). Delete this file after loading it.') : '',
        tr('読み込んだあと、画面を開き直します。', 'The app reloads afterwards.'),
      ]
        .filter(Boolean)
        .join('\n'),
      ok: tr('読み込む', 'Load'),
    });
    if (!ok) return;
    // 開いている曲は、保存していない変更を自動保存に残してから（開き直したら「最近の曲」から続きを開ける）
    const s = useEditor.getState();
    if (s.doc.header.length > 0 || s.doc.chips.length > 0) {
      try {
        await autosaveNow();
      } catch {
        // 自動保存に失敗しても、確かめたうえで読み込む
      }
    }
    applySettings(f);
    setSum(settingsSummary());
    window.location.reload();
  };
  return (
    <section className="card bk-card">
      <h3>{tr('設定', 'Settings')}</h3>
      <p className="lbl">
        {tr(
          `電子ドラムの割り当て・キーボード・レーンの並び・キット・AI の設定・一覧のしぼりこみなど、このブラウザで覚えている設定（${sum.count} 件）を 1 つのファイルにします。`,
          `Saves the settings this browser remembers (${sum.count}) in one file: e-drum mapping, keyboard, lane order, kits, AI settings, list filters and more.`,
        )}
      </p>
      {sum.hasAiKey && (
        <label className="bk-check">
          <input type="checkbox" checked={withKey} onChange={(e) => setWithKey(e.target.checked)} />
          <span>
            {tr('AI のキー（OpenRouter）も入れる', 'Include the AI key (OpenRouter)')}
            {withKey && <span className="bk-warn">{tr('ファイルにキーがそのまま入ります。移った先で読み込んだら、ファイルは消してください。', 'The key goes into the file as plain text. Delete the file after you load it.')}</span>}
          </span>
        </label>
      )}
      <div className="bk-actions">
        <button className="btn primary" onClick={doExport}>
          {Icon.download(14)}
          {tr('設定を書き出す', 'Export settings')}
        </button>
        <button className="btn" onClick={() => input.current?.click()}>
          {Icon.file(14)}
          {tr('設定を読み込む…', 'Load settings…')}
        </button>
        <input
          ref={input}
          type="file"
          accept=".json,application/json"
          hidden
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = '';
            void doImport(file);
          }}
        />
      </div>
      <p className="bk-note">
        {Icon.info(14)}
        <span>{tr('Google のログインと PC どうしの同期の設定は入れません。移った先でつなぎ直します。', "Google sign-in and PC sync settings aren't included. Set them up again there.")}</span>
      </p>
    </section>
  );
}

function SongsCard({ onLeave }: { onLeave?: () => void }) {
  const ready = useLocalSongs((s) => s.ready);
  const ver = useLocalSongs((s) => s.ver);
  const [list, setList] = useState<BackupSong[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    void backupSongs().then((l) => live && setList(l));
    return () => {
      live = false;
    };
  }, [ver]);
  const place = localPlace();
  if (!ready || list === null) return null;
  const total = list.reduce((a, x) => a + x.song.bytes, 0);
  const linked = list.filter((x) => x.song.drive).length;
  const zip = async (b: BackupSong) => {
    setBusy(b.song.id);
    try {
      const r = await exportLocalSongZip(b.song.id);
      if (r) toast(tr(`${r.name} を書き出しました（${sizeText(r.bytes)}）`, `Exported ${r.name} (${sizeText(r.bytes)})`), 'ok');
      else toast(tr('この曲を読めませんでした', "Couldn't read this song"), 'error');
    } catch (e) {
      toast(tr(`書き出せませんでした: ${(e as Error).message}`, `Couldn't export: ${(e as Error).message}`), 'error', 7000);
    } finally {
      setBusy(null);
    }
  };
  const open = async (b: BackupSong) => {
    if (!b.unsaved) return;
    onLeave?.();
    await openRecent(b.unsaved);
  };
  return (
    <section className="card bk-card">
      <h3>{tr(`${place}に保存している曲`, `Songs kept in ${place}`)}</h3>
      {list.length === 0 ? (
        <p className="lbl">{tr(`${place}に保存している曲はありません。`, `No songs are kept in ${place}.`)}</p>
      ) : (
        <>
          <p className="lbl">
            {tr(
              `${list.length} 曲 · ${sizeText(total)}（Google Drive とつないだ曲 ${linked} 曲）。Drive とつないだ曲は、移った先の「Drive から開く」で戻せます。つないでいない曲は ZIP で書き出して、移った先のホームで開きます（ZIP をホームに落とすか、曲を開く入口から選びます）。`,
              `${list.length} ${pl(list.length, 'song')} · ${sizeText(total)} (${linked} linked to Google Drive). Songs linked to Drive come back with “Open from Drive” there. Export the others as ZIP files and open them on the home screen there (drop the ZIP on it, or choose it where you open songs).`,
            )}
          </p>
          <ul className="bk-songs">
            {list.map((b) => (
              <li key={b.song.id}>
                <span className="bk-song-name ellipsis" title={b.song.name}>
                  {b.song.name}
                </span>
                <span className="lbl mono bk-size">{sizeText(b.song.bytes)}</span>
                {b.song.drive ? (
                  <span className="pill ok" title={tr('Google Drive とつないでいます', 'Linked to Google Drive')}>
                    Drive
                  </span>
                ) : (
                  <span className="pill" title={tr('Google Drive とつないでいません', 'Not linked to Google Drive')}>
                    {tr('この端末だけ', 'Here only')}
                  </span>
                )}
                {b.unsaved && (
                  <button className="btn small ghost bk-unsaved" onClick={() => void open(b)} title={tr('開いて保存すると、続きも書き出しに入ります', 'Open it and save so the latest work goes into the export')}>
                    {Icon.warn(13)}
                    {tr('保存していない続き · 開く', 'Unsaved work · Open')}
                  </button>
                )}
                <button className="btn small" disabled={busy !== null} onClick={() => void zip(b)}>
                  {Icon.zip(13)}
                  {busy === b.song.id ? tr('書き出しています…', 'Exporting…') : 'ZIP'}
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
      <p className="bk-note">
        {Icon.info(14)}
        <span>
          {tr(
            'PC で選んだ曲フォルダや DTXMania のフォルダの曲は PC の中にあるので、書き出さなくても消えません。',
            "Songs in folders you chose on a PC (song folders and your DTXMania folder) stay on the PC, so they don't need exporting.",
          )}
        </span>
      </p>
    </section>
  );
}

function LibraryCard({ home }: { home: boolean }) {
  const loaded = useLibrary((s) => s.loaded);
  const samples = useLibrary((s) => s.samples);
  const kits = useLibrary((s) => s.kits);
  const input = useRef<HTMLInputElement>(null);
  const [restoring, setRestoring] = useState(false);
  useEffect(() => {
    void loadLibrary();
  }, []);
  if (!loaded) return null;
  const refs = samples.filter((x) => x.ref).length;
  const restore = async (file: File | undefined) => {
    if (!file) return;
    setRestoring(true);
    try {
      await importLibraryZip(file);
    } finally {
      setRestoring(false);
    }
  };
  return (
    <section className="card bk-card">
      <h3>{tr('音源ライブラリ', 'Sound library')}</h3>
      {samples.length === 0 ? (
        <p className="lbl">
          {tr(
            '取り込んだ音はありません（標準キットの音は、どこでも使えます）。ほかで書き出したバックアップの ZIP があれば、ここから戻せます。',
            'No imported sounds (the built-in kit sounds are always there). If you have a backup ZIP from elsewhere, restore it here.',
          )}
        </p>
      ) : (
        <p className="lbl">
          {tr(
            `取り込んだ音 ${samples.length} 個・キット ${kits.length} 個。ZIP でバックアップして、移った先のこの画面か音源ライブラリの「ZIP から戻す」で戻します。`,
            `${samples.length} imported ${pl(samples.length, 'sound')} and ${kits.length} ${pl(kits.length, 'kit')}. Back them up as a ZIP, then restore it there from this screen or with “Restore from ZIP” in the sound library.`,
          )}
          {refs > 0 &&
            tr(
              ` 参照モードで取り込んだ音（${refs} 個）は音声を持っていないので、移った先で元のフォルダから取り込み直します。`,
              ` ${refs} ${pl(refs, 'sound')} imported in reference mode ${refs === 1 ? 'has' : 'have'} no audio of their own, so import them again from their folders there.`,
            )}
        </p>
      )}
      <div className="bk-actions">
        {samples.length > 0 && (
          <button className="btn" onClick={() => void exportLibraryZip()}>
            {Icon.download(14)}
            {tr('ZIP でバックアップ', 'Back up as ZIP')}
          </button>
        )}
        <button className="btn" disabled={restoring} onClick={() => input.current?.click()}>
          {Icon.zip(14)}
          {restoring ? tr('戻しています…', 'Restoring…') : tr('ZIP から戻す…', 'Restore from ZIP…')}
        </button>
        {!home && samples.length > 0 && (
          <button className="btn ghost" onClick={() => openPage('library')}>
            {Icon.library(14)}
            {tr('音源ライブラリを開く', 'Open the sound library')}
          </button>
        )}
        <input
          ref={input}
          type="file"
          accept=".zip,application/zip"
          hidden
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = '';
            void restore(file);
          }}
        />
      </div>
    </section>
  );
}

function AgainCard() {
  return (
    <section className="card bk-card">
      <h3>{tr('移った先でつなぎ直す物', 'Set up again there')}</h3>
      <ul className="bk-list">
        <li>
          <b>{tr('DTXMania のフォルダ・曲フォルダ（PC）', 'Your DTXMania folder and song folders (PC)')}</b>
          {tr('：フォルダを選び直します。中の曲はそのままです。', ': choose the folders again. The songs in them are unchanged.')}
        </li>
        <li>
          <b>Google Drive</b>
          {tr('：つなぎ直すと、Drive の曲がそのまま開けます。', ': connect it again and the songs on Drive open as they are.')}
        </li>
        <li>
          <b>{tr('PC どうしの同期', 'PC sync')}</b>
          {tr(
            '：同期をはじめる窓から始めます。Drive の曲と成績はそのまま使えます。前のアドレスで同期していた分は、ほかの PC として一覧に残るので、同期の設定の PC の一覧から × で外せます。',
            ': start it again from the sync setup. The songs and records on Drive are used as they are. What this PC synced from the old address shows up as another PC; remove it with × in the PC list of the sync settings.',
          )}
        </li>
        <li>
          <b>{tr('最近の曲・採譜とステム分解のモデル・難易度ガイドラインの物差し', 'Recent songs, transcription and stem separation models, difficulty guidelines')}</b>
          {tr('：開いた曲からまた並び、モデルと物差しは使うときに取ってくる・作り直します。', ': songs line up again as you open them, and the models and guidelines are downloaded or rebuilt when you use them.')}
        </li>
      </ul>
    </section>
  );
}
