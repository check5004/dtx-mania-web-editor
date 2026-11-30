// 曲を消す前に確かめる画面（src/app/removeSong.ts から）。消えるフォルダと中身（ファイルの数と大きさ・動画・譜面・成績・
// 保存していない続き・一緒に消えるほかの曲）を見せて、Google Drive の曲もゴミ箱へ移すかを選ぶ。
// この PC（このブラウザ）のファイルは元に戻せないので、Enter で消えないよう、はじめは「やめる」にフォーカスする。
import { pl, tr } from '../i18n';
import { useState } from 'react';
import type { FolderStats } from '../nxlib/remove';
import { bytesText } from '../nxlib/view';
import { localPlace } from '../store/localSongs';
import { customDialog } from './dialogs';
import { Icon } from './icons';

export interface RemoveAsk {
  /** nx：DTXMania の曲（この PC の曲のフォルダ）。local：このブラウザの中に保存した曲 */
  kind: 'nx' | 'local';
  title: string;
  artist: string;
  /** 場所（「DTXFiles」「Neon Skyline」。最後が消すフォルダ） */
  where: string[];
  /** 譜面（難易度とレベル。易しい順。このブラウザの曲はレベルなし） */
  charts: { label: string; level?: string; color?: string }[];
  stats: FolderStats;
  /** DTXMania で遊んだ回数（成績のある譜面の合計） */
  plays: number;
  /** 保存していない続き（自動保存の控え）のある譜面 */
  drafts: string[];
  /** エディタで開いている（閉じてから消す）。unsaved は保存していない変更がある */
  open: boolean;
  unsaved: boolean;
  /** 一緒に消えるほかの曲（同じ set.def のほかの曲・中のフォルダの曲） */
  others: { title: string; where: string }[];
  /** ask：Drive の曲もゴミ箱へ（選べる）・offline：Drive にあるがつないでいない・play：成績だけ同期している・none：Drive に無い */
  drive: 'ask' | 'offline' | 'play' | 'none';
  /** PC どうしの同期をしている */
  sync: boolean;
}

export interface RemoveAnswer {
  /** Drive の曲もゴミ箱へ */
  drive: boolean;
}

/** 消すかを聞く。やめた（Esc・外を押した）なら null */
export function askRemoveSong(a: RemoveAsk): Promise<RemoveAnswer | null> {
  return customDialog<RemoveAnswer>((done) => <RemoveBody a={a} done={done} />, { className: 'rm-song' });
}

function RemoveBody({ a, done }: { a: RemoveAsk; done: (v: RemoveAnswer | null) => void }) {
  const [drive, setDrive] = useState(true);
  const st = a.stats;
  const n = a.others.length;
  const title =
    n > 0
      ? tr(`「${a.title}」ほか ${n} 曲を消しますか？`, `Delete "${a.title}" and ${n} more ${pl(n, 'song')}?`)
      : tr(`「${a.title}」を消しますか？`, `Delete "${a.title}"?`);
  const lead =
    a.kind === 'nx'
      ? tr(
          '曲のフォルダを、中のファイルごとこの PC から消します。ブラウザからはパソコンのごみ箱に入れられないので、元に戻せません。',
          "The song folder and everything in it is deleted from this PC. A browser can't put it in your computer's trash, so this can't be undone.",
        )
      : tr(
          `${localPlace()}に保存したこの曲のファイルを、すべて消します。元に戻せません。PC の曲フォルダや書き出した ZIP は消えません。`,
          `Every file of this song kept in ${localPlace()} is deleted. This can't be undone. Song folders on a PC and exported ZIPs are not affected.`,
        );
  const files =
    tr(`${st.files.toLocaleString()} 個 · ${bytesText(st.bytes)}`, `${st.files.toLocaleString()} ${pl(st.files, 'file')} · ${bytesText(st.bytes)}`) +
    (st.video ? tr(`（動画 ${bytesText(st.video)}）`, ` (video ${bytesText(st.video)})`) : '');
  const editor: string[] = [];
  if (a.open) editor.push(a.unsaved ? tr('エディタで開いています。閉じてから消します（保存していない変更も消えます）', 'Open in the editor. It is closed first (unsaved changes are lost too)') : tr('エディタで開いています。閉じてから消します', 'Open in the editor. It is closed first'));
  if (a.drafts.length) editor.push(tr(`保存していない続き（${a.drafts.join('・')}）も消えます`, `Unsaved changes (${a.drafts.join(', ')}) are lost too`));
  if (st.work) editor.push(tr('このアプリの作業ファイル（ステム・セクションなど）も消えます', "This app's work file (stems, sections and so on) goes too"));
  return (
    <>
      <div className="rm-head">
        <span className="rm-ic" aria-hidden="true">
          {Icon.trash(18)}
        </span>
        <div className="rm-ht">
          <h2>{title}</h2>
          <p>{lead}</p>
        </div>
      </div>
      <div className="rm-box">
        <div className="rm-path mono" title={a.where.join('/')}>
          {Icon.folder(13)}
          <span className="rm-path-t">
            {a.where.map((p, i) => (
              <span key={i} className={i === a.where.length - 1 ? 'in' : ''}>
                {p}
                {i < a.where.length - 1 && <i>/</i>}
              </span>
            ))}
          </span>
        </div>
        <dl className="rm-kv">
          <dt>{tr('曲', 'Song')}</dt>
          <dd>
            <b>{a.title}</b>
            {a.artist && <span className="lbl"> · {a.artist}</span>}
          </dd>
          <dt>{tr('ファイル', 'Files')}</dt>
          <dd>
            {files}
            {st.partial && <span className="lbl">{tr('（読めないフォルダがあり、少なめです）', ' (some folders could not be read)')}</span>}
          </dd>
          {a.charts.length > 0 && (
            <>
              <dt>{tr('譜面', 'Charts')}</dt>
              <dd className="rm-charts">
                {a.charts.map((c, i) => (
                  <span key={i} className="rm-chart" style={c.color ? { color: c.color } : undefined}>
                    {c.label}
                    {c.level && <b className="mono">{c.level}</b>}
                  </span>
                ))}
              </dd>
            </>
          )}
          {a.kind === 'nx' && (
            <>
              <dt>{tr('成績', 'Records')}</dt>
              <dd className={a.plays > 0 ? 'rm-loss' : ''}>
                {a.plays > 0 ? tr(`DTXMania の成績（遊んだ ${a.plays} 回）も消えます`, `Your DTXMania records (${a.plays} ${pl(a.plays, 'play')}) go too`) : tr('まだ遊んでいません', 'Not played yet')}
              </dd>
            </>
          )}
          {editor.length > 0 && (
            <>
              <dt>{tr('エディタ', 'Editor')}</dt>
              <dd className="rm-loss">
                {editor.map((t, i) => (
                  <span key={i} className="rm-line">
                    {t}
                  </span>
                ))}
              </dd>
            </>
          )}
        </dl>
      </div>
      {n > 0 && (
        <div className="rm-warn">
          {Icon.warn(14)}
          <div>
            <b>{tr(`このフォルダには、ほかの曲も入っています（一緒に消えます）`, 'This folder holds other songs too (they are deleted with it)')}</b>
            <ul>
              {a.others.slice(0, 6).map((o, i) => (
                <li key={i}>
                  {o.title}
                  <span className="mono lbl"> {o.where}</span>
                </li>
              ))}
              {n > 6 && <li className="lbl">{tr(`ほか ${n - 6} 曲`, `and ${n - 6} more`)}</li>}
            </ul>
          </div>
        </div>
      )}
      {a.drive === 'ask' && (
        <label className={`rm-drive ${drive ? 'on' : ''}`}>
          <input type="checkbox" checked={drive} onChange={(e) => setDrive(e.target.checked)} />
          <span>
            <b>
              {Icon.cloud(13)}
              {tr('Google Drive の曲もゴミ箱へ', 'Move the song on Google Drive to the trash too')}
            </b>
            <span className="lbl">
              {drive
                ? a.sync
                  ? tr('30 日は Drive のゴミ箱から戻せます。ほかの PC でも、この曲を直していなければ次の同期で消えます。', 'It can be restored from the Drive trash for 30 days. Other PCs delete it too on their next sync, unless they changed it.')
                  : tr('30 日は Drive のゴミ箱から戻せます。', 'It can be restored from the Drive trash for 30 days.')
                : a.sync
                  ? tr('Drive とほかの PC には残します。この PC には、もう取ってきません。', "It stays on Drive and other PCs. This PC won't get it again.")
                  : tr('Drive の曲は残ります（ほかの端末で開けます）。', 'The song stays on Drive (other devices can open it).')}
            </span>
          </span>
        </label>
      )}
      {a.drive === 'offline' && (
        <div className="rm-note">
          {Icon.cloud(13)}
          <span>{tr('Google Drive にもこの曲があります。いまはつないでいないので、Drive の曲はそのまま残ります。', "This song is on Google Drive too. Drive isn't connected now, so the song there stays.")}</span>
        </div>
      )}
      {a.drive === 'play' && (
        <div className="rm-note">
          {Icon.cloud(13)}
          <span>{tr('成績だけ、ほかの PC と同期している曲です。ほかの PC の曲と成績はそのままです。', 'Only the records of this song are synced with other PCs. The song and records on other PCs stay.')}</span>
        </div>
      )}
      <div className="modal-actions">
        <button className="btn ghost" autoFocus onClick={() => done(null)}>
          {tr('やめる', 'Cancel')}
        </button>
        <button className="btn rm-go" onClick={() => done({ drive: a.drive === 'ask' && drive })}>
          {Icon.trash(13)}
          {a.kind === 'nx' ? tr('この PC から消す', 'Delete from this PC') : tr('消す', 'Delete')}
        </button>
      </div>
    </>
  );
}
