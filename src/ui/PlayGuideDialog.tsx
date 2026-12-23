// 曲を初めて PC のフォルダに保存したときに 1 回だけ出す、DTXMania で遊ぶまでの手順（src/app/fileActions.ts の save から）。
// DTXMania は起動のたびに裏で曲のフォルダを探し直し（終わると選曲画面の一覧が替わる）、開いたままだと新しい曲に気づかない
// （設定の「Reload Songs」か起動し直し）。
// 曲を始めるたびに譜面のファイルを読むので、譜面を直しただけなら選び直すだけでよい。
import { tr } from '../i18n';
import { customDialog, dialogIsOpen } from './dialogs';

const TOLD_KEY = 'dtxe.playGuide.told';

function told(): boolean {
  try {
    return localStorage.getItem(TOLD_KEY) === '1';
  } catch {
    // 覚えられないブラウザでは、保存のたびに出さない
    return true;
  }
}

/**
 * まだ出していなければ、手順を出す。読んで閉じたら、次からは出さない（ほかの窓に押しのけられたら、次の保存でもう一度）。
 * inLibrary：このアプリが覚えている DTXMania の曲のフォルダの中に保存した（置き場所の手順は要らない）
 */
export async function tellPlayGuide(a: { folder: string; inLibrary: boolean }): Promise<void> {
  if (told() || dialogIsOpen()) return;
  const ok = await customDialog<true>((done) => <GuideBody a={a} done={done} />, { className: 'play-guide' });
  // 押しのけられた（ほかの窓が開いた）ときは、読めていないかもしれない
  if (!ok && dialogIsOpen()) return;
  try {
    localStorage.setItem(TOLD_KEY, '1');
  } catch {
    // 覚えられなくてもよい
  }
}

function GuideBody({ a, done }: { a: { folder: string; inLibrary: boolean }; done: (v: true | null) => void }) {
  return (
    <>
      <h2>{tr('DTXMania で遊ぶには', 'To play it in DTXMania')}</h2>
      <p>{tr('保存した曲は、次のようにすると DTXMania の選曲画面に出ます。', 'Here is how the song you saved shows up in song select in DTXMania.')}</p>
      <ol className="guide-steps">
        {!a.inLibrary && (
          <li>
            {tr(
              `「${a.folder}」フォルダを、DTXMania の曲のフォルダ（DTXFiles など）の中に置きます。別の場所に保存したときは、「ファイル › 保存先のフォルダを変える…」で移せます。`,
              `Keep the "${a.folder}" folder inside DTXMania's song folder (such as DTXFiles). If you saved it somewhere else, move it with File › Change the save folder….`,
            )}
          </li>
        )}
        <li>
          {tr(
            'DTXMania を起動します。起動のたびに曲のフォルダを調べ直すので、新しい曲は起動するだけで出ます（曲が多いと、選曲画面に出るまで少しかかります）。',
            'Start DTXMania. It looks through its song folder every time it starts, so a new song shows up just by starting it (with many songs, it can take a little while to appear in song select).',
          )}
        </li>
        <li>
          {tr(
            'DTXMania を開いたまま保存したときは、DTXMania の設定（Config › System）の「Reload Songs」を選ぶか、DTXMania を起動し直します。',
            'If DTXMania was open while you saved, choose "Reload Songs" in its settings (Config › System), or restart DTXMania.',
          )}
        </li>
      </ol>
      <p className="guide-note">
        {tr(
          '譜面を直して保存し直したときは、DTXMania で曲を選び直すだけで新しい譜面になります（曲名やレベルなど選曲画面に出る物は、「Reload Songs」か起動し直しで変わります）。この案内は、最初の 1 回だけ出ます。',
          'After you edit the chart and save again, just pick the song again in DTXMania to play the new chart (what song select shows, such as the title and level, changes after "Reload Songs" or a restart). This guide is shown only once.',
        )}
      </p>
      <div className="modal-actions">
        <button className="btn primary" autoFocus onClick={() => done(true)}>
          {tr('わかった', 'Got it')}
        </button>
      </div>
    </>
  );
}
