// PC のフォルダの曲を ZIP に書き出す前に、入れる物を選ぶ画面（src/app/fileActions.ts の exportFolderZip から）。
// ステムと作業ファイルは、このアプリで続きを直すときにだけ要るので、入れるかを選べる（人に渡すときは外せる）。
import { pl, tr } from '../i18n';
import { useState } from 'react';
import { zipSizeOf, type ZipChoice, type ZipPlan } from '../app/zipPlan';
import { ZIP_MAX_BYTES, ZIP_MAX_FILES } from '../fs/zipStream';
import { bytesText } from '../nxlib/view';
import { customDialog } from './dialogs';
import { Icon } from './icons';

export interface ZipAsk {
  /** できる ZIP の名前 */
  name: string;
  /** 曲フォルダの名前 */
  folder: string;
  plan: ZipPlan;
  /** 保存していない変更がある（ZIP には今の中身を入れる） */
  unsaved: boolean;
  /** 前に選んだ物 */
  last: ZipChoice;
}

/** 入れる物を聞く。やめた（Esc・外を押した）なら null */
export function askZipExport(a: ZipAsk): Promise<ZipChoice | null> {
  return customDialog<ZipChoice>((done) => <ZipBody a={a} done={done} />, { className: 'zip-export' });
}

const countText = (n: number, bytes: number) => tr(`${n.toLocaleString()} 個 · ${bytesText(bytes)}`, `${n.toLocaleString()} ${pl(n, 'file')} · ${bytesText(bytes)}`);

function ZipBody({ a, done }: { a: ZipAsk; done: (v: ZipChoice | null) => void }) {
  const p = a.plan;
  const [stems, setStems] = useState(a.last.stems);
  const [work, setWork] = useState(a.last.work);
  const choice: ZipChoice = { stems: stems && p.stems.files.length > 0, work: work && p.work.files.length > 0 };
  const size = zipSizeOf(p, choice);
  const tooBig = size.bytes > ZIP_MAX_BYTES || size.files > ZIP_MAX_FILES;
  const extras = p.stems.files.length > 0 || p.work.files.length > 0;
  return (
    <>
      <h2>{tr('ZIP に書き出す', 'Export as ZIP')}</h2>
      <p>
        {tr(
          `「${a.folder}」フォルダの曲を 1 つの ZIP にまとめて、ダウンロードします。人に渡すとき・iPad やほかの PC へ持っていくとき・控えを取るときに使えます。フォルダのファイルはそのままです。`,
          `Packs the song in the "${a.folder}" folder into one ZIP and downloads it. Use it to hand the song to someone, take it to an iPad or another PC, or keep a backup. The files in the folder stay as they are.`,
        )}
      </p>
      <div className="zip-rows">
        <div className="zip-row fixed">
          <span className="zip-check" aria-hidden="true">
            {Icon.check(13)}
          </span>
          <span>
            <b>{tr('譜面・音・画像・動画', 'Charts, audio, images and video')}</b>
            <span className="lbl">{tr(`DTXMania で遊ぶのに要る物です。${countText(p.base.files.length, p.base.bytes)}`, `What DTXMania needs to play the song. ${countText(p.base.files.length, p.base.bytes)}`)}</span>
          </span>
        </div>
        {p.stems.files.length > 0 && (
          <label className={`dlg-check ${stems ? 'on' : ''}`}>
            <input type="checkbox" checked={stems} onChange={(e) => setStems(e.target.checked)} />
            <span>
              <b>{tr('ステム（原曲を楽器ごとに分けた音）', 'Stems (the original split by instrument)')}</b>
              <span className="lbl">
                {tr(
                  `このアプリで聴き分けながら続きを直すときに要ります。${countText(p.stems.files.length, p.stems.bytes)}`,
                  `Needed to keep working on the chart in this app with the instruments apart. ${countText(p.stems.files.length, p.stems.bytes)}`,
                )}
              </span>
            </span>
          </label>
        )}
        {p.work.files.length > 0 && (
          <label className={`dlg-check ${work ? 'on' : ''}`}>
            <input type="checkbox" checked={work} onChange={(e) => setWork(e.target.checked)} />
            <span>
              <b>{tr('作業ファイル（.dtxe.json）', 'Work files (.dtxe.json)')}</b>
              <span className="lbl">
                {tr(
                  `セクション・参照映像・ステムの設定など、このアプリだけが使う記録です。${countText(p.work.files.length, p.work.bytes)}`,
                  `Sections, the reference video, stem settings and other notes only this app uses. ${countText(p.work.files.length, p.work.bytes)}`,
                )}
              </span>
            </span>
          </label>
        )}
      </div>
      {extras && <p className="zip-hint">{tr('DTXMania で遊ぶだけなら、ステムと作業ファイルは要りません。', "Just to play in DTXMania, stems and work files aren't needed.")}</p>}
      {a.unsaved && (
        <div className="rm-note">
          {Icon.info(13)}
          <span>
            {tr(
              '保存していない変更も ZIP に入ります（開いている譜面は、今の中身を入れます）。フォルダのファイルは書き換えません。',
              'Unsaved changes go into the ZIP too (the open chart is packed as it is now). The files in the folder are not rewritten.',
            )}
          </span>
        </div>
      )}
      {tooBig && (
        <div className="rm-warn">
          {Icon.warn(14)}
          <div>
            {tr(
              `大きすぎて 1 つの ZIP にできません（上限は約 ${bytesText(ZIP_MAX_BYTES)}）。${choice.stems ? 'ステムを外すか、' : ''}パソコンの機能でフォルダを圧縮してください。`,
              `Too big for one ZIP (the limit is about ${bytesText(ZIP_MAX_BYTES)}). ${choice.stems ? 'Leave out the stems, or compress' : 'Compress'} the folder with your computer's own tools.`,
            )}
          </div>
        </div>
      )}
      <div className="zip-total">
        <span className="mono" title={a.name}>
          {a.name}
        </span>
        <b>{countText(size.files, size.bytes)}</b>
      </div>
      <div className="modal-actions">
        <button className="btn ghost" onClick={() => done(null)}>
          {tr('やめる', 'Cancel')}
        </button>
        <button className="btn primary" autoFocus disabled={tooBig} onClick={() => done({ stems, work })}>
          {Icon.download(13)}
          {tr('ZIP をダウンロード', 'Download ZIP')}
        </button>
      </div>
    </>
  );
}
