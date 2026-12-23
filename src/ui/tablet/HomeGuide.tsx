// タブレットのホームの案内（1 枚にまとめた物）：ホーム画面に追加・曲は ZIP で・入力はパッドで・Safari での動作。
// 前は「Safari の知らせ」「ホーム画面に追加」「iPad で使うとき」の 3 枚が上に積まれて、曲を開く所と最近の曲を下へ押していた。
// 1 つの ✕ でまとめて閉じる（前の版で別々に閉じてあった話は出さない）。ホーム画面への追加の手順は、押すと開く
import { useState } from 'react';
import { tr } from '../../i18n';
import { iosName, IS_IOS } from '../../store/device';
import { useLocalSongs } from '../../store/localSongs';
import { closeInstallHint, usePwa } from '../../store/pwa';
import { Icon } from '../icons';
import { InstallCard, IosInstallDetail, iosInstallLead, useInstallHint } from '../pwa/InstallCard';
import { AddToHomeIcon } from '../pwa/installHelp';
import { closeSafariNotice, SafariNoticeBody, safariNoticeOpen, shouldShowSafariNotice } from '../SafariNotice';

const TIPS_KEY = 'dtxe.ipadTips.closed';

function tipsClosed(): boolean {
  try {
    return localStorage.getItem(TIPS_KEY) === '1';
  } catch {
    return false;
  }
}

export function HomeGuide() {
  const way = useInstallHint();
  const standalone = usePwa((s) => s.standalone);
  const local = useLocalSongs((s) => s.ready);
  const [tips, setTips] = useState(() => IS_IOS && !tipsClosed());
  const [safari, setSafari] = useState(safariNoticeOpen);
  const [steps, setSteps] = useState(false);
  // iPad・Safari の話が無い端末（Android のタブレットなど）は、インストールの 1 行だけ
  if (!IS_IOS && !shouldShowSafariNotice()) return <InstallCard />;
  const install = way === 'ios';
  if (!tips && !safari && !install) return null;

  const close = () => {
    setTips(false);
    setSafari(false);
    try {
      localStorage.setItem(TIPS_KEY, '1');
    } catch {
      // 覚えられなくても閉じる
    }
    closeSafariNotice();
    if (way) closeInstallHint();
  };

  return (
    <section className="th-tips th-guide" role="note">
      <div className="th-tips-head">
        <span className="th-tips-i">{Icon.info(20)}</span>
        <b>{IS_IOS ? iosName(tr('iPad で使うとき', 'Using it on iPad')) : tr('Safari で使うとき', 'Using it in Safari')}</b>
        <span className="grow" />
        <button
          className="t-ib"
          onClick={close}
          aria-label={tr('閉じる', 'Close')}
          title={tr('閉じる（次からは出しません。ホーム画面への追加は、設定の「アプリとして使う」からいつでもできます）', "Close (won't show again. You can always add it to the Home Screen from Settings › Use as an app)")}
        >
          {Icon.close(20)}
        </button>
      </div>
      {install && (
        <div className="th-guide-install">
          <span className="th-guide-text">
            <b>
              <AddToHomeIcon size={16} />
              {tr('ホーム画面に追加して使うのがおすすめです', 'Add it to your Home Screen')}
            </b>
            <span className="lbl">{iosInstallLead()}</span>
          </span>
          <button className="t-btn" onClick={() => setSteps(!steps)} aria-expanded={steps}>
            <span>{steps ? tr('たたむ', 'Show less') : tr('追加のしかた', 'How to add it')}</span>
            {steps ? Icon.chevronUp(16) : Icon.chevronDown(16)}
          </button>
        </div>
      )}
      {install && steps && (
        <div className="th-guide-steps">
          <IosInstallDetail />
        </div>
      )}
      {(tips || safari) && (
        <div className="th-tips-cols two">
          {tips && !install && (
            <div>
              <b>
                {Icon.share(16)}
                {standalone ? tr('ホーム画面のアプリ', 'Home Screen app') : tr('ホーム画面に追加', 'Add to Home Screen')}
              </b>
              <span className="lbl">
                {standalone
                  ? tr('Safari のバーが無いぶん譜面が広く、ネットにつながっていなくても開けます。', 'Without the Safari bars the chart has more room, and it opens without an internet connection.')
                  : tr('共有 › ホーム画面に追加 で開くと、Safari のバーが消えて譜面が広くなり、オフラインでも開けます。', 'Share › Add to Home Screen hides the Safari bars, gives the chart more room and lets it open offline.')}
              </span>
            </div>
          )}
          {tips && (
            <div>
              <b>
                {Icon.zip(16)}
                {tr('曲はZIPでやりとり', 'Move songs as ZIP')}
              </b>
              <span className="lbl">
                {local
                  ? iosName(
                      tr(
                        'PC の曲フォルダをZIPにして AirDrop・iCloud Drive で送り、ここで開きます。開いた曲は音ごと iPad 本体に保存され、PC へはZIPで書き出します。',
                        'Zip the song folder on your PC, send it with AirDrop or iCloud Drive, and open it here. Opened songs are kept on the iPad with their audio; export a ZIP to send them back.',
                      ),
                    )
                  : tr('PC の曲フォルダをZIPにして AirDrop・iCloud Drive で送り、ここで開きます。保存もZIPで書き出します。', 'Zip the song folder on your PC, send it with AirDrop or iCloud Drive, and open it here. Saving exports a ZIP too.')}
              </span>
            </div>
          )}
          {tips && (
            <div>
              <b>
                {Icon.grid(16)}
                {tr('入力は画面のパッドで', 'Enter notes with pads')}
              </b>
              <span className="lbl">{iosName(tr('iPad のブラウザは電子ドラム（USB MIDI）をつなげません。パッドかキーボードで叩きます。', 'iPad browsers cannot connect e-drums (USB MIDI). Use the on-screen pads or a keyboard.'))}</span>
            </div>
          )}
          {safari && (
            <div className="th-guide-wide">
              <SafariNoticeBody tablet />
            </div>
          )}
        </div>
      )}
    </section>
  );
}
