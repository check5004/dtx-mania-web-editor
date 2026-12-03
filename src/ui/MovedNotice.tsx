// 前のアドレス（https://check5004.github.io/dtx-mania-web-editor/）で開いているときに、新しいアドレスを知らせる帯（ホームの先頭）。
// アプリは https://dtxeditor.tates.app/ に移る。前のアドレスは GitHub Pages が新しいアドレスへ転送するが、一度開いて Service Worker が
// 入っているブラウザでは、取っておいた古い版が開き続ける（src/pwa/sw.ts の page() は転送された画面を使わず、sw.js の更新も転送で止まる）。
// その古い版でも、このブラウザの中の曲と設定を書き出してから移れるように知らせる（データの書き出し・読み込みは v0.66.0〜）。
// 新しいアドレスが開けるようになってから出す（それまでは何も出さない）。新しいアドレスで開いているときは何もしない。
import { useEffect, useState } from 'react';
import { NEW_APP_URL, newAddressLive, onOldAddress } from '../app/moved';
import { getLang, tr } from '../i18n';
import { openBackupDialog } from './BackupSettings';
import { Icon } from './icons';

let checking: Promise<boolean> | null = null;

export function MovedNotice() {
  const [live, setLive] = useState(false);
  const [closed, setClosed] = useState(false);
  useEffect(() => {
    if (!onOldAddress()) return;
    let alive = true;
    checking ??= newAddressLive();
    void checking.then((ok) => alive && setLive(ok));
    return () => {
      alive = false;
    };
  }, []);
  if (!live || closed) return null;
  return (
    <div className="notice info safari-notice moved-notice" role="note">
      <span className="safari-notice-i">{Icon.info(16)}</span>
      <div className="safari-notice-body">
        <b>{tr('このアプリは新しいアドレス dtxeditor.tates.app に移りました', 'This app has moved to a new address: dtxeditor.tates.app')}</b>
        <span>
          {tr(
            'ここ（前のアドレス）は、もう新しい版になりません。このブラウザの中の曲と設定は新しいアドレスからは見えないので、ここで書き出して、新しいアドレスで読み込んでください。Google Drive とつないだ曲は、新しいアドレスで Drive をつなぎ直せば開けます。',
            "This old address won't get new versions any more. Songs and settings kept in this browser can't be seen from the new address, so export them here and load them there. Songs linked to Google Drive open there once you connect Drive again.",
          )}
        </span>
        <span className="safari-notice-actions">
          <button className="btn small primary" onClick={openBackupDialog}>
            {Icon.download(14)}
            {tr('データを書き出す…', 'Export your data…')}
          </button>
          <a className="btn small" href={`${NEW_APP_URL}?lang=${getLang()}`} target="_blank" rel="noreferrer">
            {tr('新しいアドレスで開く', 'Open the new address')}
            {Icon.external(13)}
          </a>
        </span>
      </div>
      <button className="ib safari-notice-x" onClick={() => setClosed(true)} aria-label={tr('閉じる', 'Close')} title={tr('閉じる', 'Close')}>
        {Icon.close(14)}
      </button>
    </div>
  );
}
