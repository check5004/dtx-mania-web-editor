import { useEffect, useState } from 'react';
import { tr } from './i18n';
import { useLang } from './i18n/useLang';
import { startAutosave } from './app/fileActions';
import { initOtherWindows } from './app/otherWindows';
import { resumeAfterReload } from './app/resume';
import { APP_VERSION } from './store/pwa';
import { dismissToast, useEditor, type Toast } from './store/editor';
import { useDevice } from './store/device';
import './store/stems';
import './store/kit';
import './store/fx';
import { loadLibrary } from './store/library';
import { initLocalSongs } from './store/localSongs';
import { LocalCopyChip } from './ui/LocalStorage';
import { initDrive } from './app/driveActions';
import { DriveProgressChip } from './ui/DriveUi';
import { DialogHost } from './ui/dialogs';
import { SetupHost } from './ui/SetupProgress';
import { Editor } from './ui/Editor';
import { Home } from './ui/Home';
import { initNxLib } from './nxlib/store';
import { initGuideline } from './store/guideline';
import { initPcSync } from './sync/store';
import { PcSyncHost } from './ui/sync/host';
import { SongsPage } from './ui/nxlib/SongsPage';
import { UpdateNotice } from './ui/pwa/UpdateNotice';
import { VideoExtractHost } from './ui/VideoExtract';
import { AiGuideHost } from './ui/aiGuide/AiGuide';
import { KeyGateHost } from './ui/aiGuide/KeyGate';
import { HelpHost, NewsCard } from './ui/help/HelpHost';
import { initSteps } from './store/firstSteps';
import { initNews } from './store/help';
import { initAppHistory } from './app/appHistory';
import { hasFiles } from './fs/dropped';

/**
 * 知らせ 1 つ。スマホでは譜面を隠さないように 2 行までに縮め（文を押すと全文・もう一度で縮める）、
 * どの知らせにも × を付けて指で閉じられるようにする（phone.css の .p-toast）
 */
function ToastItem({ t, phone }: { t: Toast; phone: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <div className={`toast ${t.level} ${t.action || t.action2 ? 'has-action' : ''} ${t.action && t.action2 ? 'two-actions' : ''}${phone ? ` p-toast${open ? ' open' : ''}` : ''}`}>
      {/* 2 行目からは小さく（「保存しました」と、そのあとにすること） */}
      <span onClick={phone ? () => setOpen((o) => !o) : undefined}>
        {t.text.split('\n')[0]}
        {t.text.includes('\n') && <span className="toast-sub">{t.text.slice(t.text.indexOf('\n') + 1)}</span>}
      </span>
      {[t.action, t.action2].map(
        (a, i) =>
          a && (
            <button
              key={i}
              className="toast-action"
              onClick={() => {
                dismissToast(t.id);
                a.run();
              }}
            >
              {a.label}
            </button>
          ),
      )}
      {/* ボタンのある知らせは長めに出すので、× で閉じられるように（スマホはどの知らせも） */}
      {(phone || t.action || t.action2) && (
        <button className="toast-close" onClick={() => dismissToast(t.id)} aria-label={tr('閉じる', 'Close')} title={tr('閉じる', 'Close')}>
          ×
        </button>
      )}
    </div>
  );
}

function Toasts() {
  const toasts = useEditor((s) => s.toasts);
  const phone = useDevice((s) => s.phone);
  return (
    <div className="toasts" aria-live="polite">
      <UpdateNotice />
      <NewsCard />
      {toasts.map((t) => (
        <ToastItem key={t.id} t={t} phone={phone} />
      ))}
    </div>
  );
}

let resuming: Promise<void> | null = null;

/** 新しい版に読み込み直したあと：開いていた曲・難易度・位置に戻る。「増えたこと」の知らせは、戻るかどうかが決まってから（起動ごとに 1 回） */
function afterReload() {
  resuming ??= resumeAfterReload(APP_VERSION)
    .catch(() => {})
    .then(initNews);
}

export function App() {
  const screen = useEditor((s) => s.screen);
  const phone = useDevice((s) => s.phone);
  // 言語が変わったら全体を描き直す（memo を使っていないので、ここで描き直せば下の画面もすべて描き直る）
  useLang();
  useEffect(() => startAutosave(), []);
  useEffect(() => void loadLibrary(), []);
  useEffect(() => void initLocalSongs(), []);
  useEffect(() => initDrive(), []);
  useEffect(() => void initNxLib(), []);
  // 難易度ガイドライン：DTXMania の曲の一覧を読み終えたら、裏で変わった譜面だけ物差しに足す
  useEffect(() => initGuideline(), []);
  useEffect(() => initPcSync(), []);
  useEffect(() => initSteps(), []);
  // ブラウザの「戻る」「進む」で、アプリの中の前の画面へ（下の resumeAfterReload で曲を開き直す前に。ホームへ戻れるように）
  useEffect(() => initAppHistory(), []);
  // 開いている曲の印を持つ（同じ曲をほかの窓・タブで開いたら知らせるため）
  useEffect(() => initOtherWindows(), []);
  useEffect(() => afterReload(), []);
  // ファイルを受け取らない所（一覧・窓の外など）に落としても、ブラウザがそのファイルを開いてアプリから離れないようにする
  // （受け取る所は自分で preventDefault している。ここは最後に見る）
  useEffect(() => {
    const over = (e: DragEvent) => {
      if (e.defaultPrevented || !hasFiles(e.dataTransfer)) return;
      e.preventDefault();
      if (e.dataTransfer) e.dataTransfer.dropEffect = 'none';
    };
    const drop = (e: DragEvent) => {
      if (!e.defaultPrevented && hasFiles(e.dataTransfer)) e.preventDefault();
    };
    window.addEventListener('dragover', over);
    window.addEventListener('drop', drop);
    return () => {
      window.removeEventListener('dragover', over);
      window.removeEventListener('drop', drop);
    };
  }, []);
  return (
    <>
      {screen === 'home' ? <Home /> : screen === 'songs' ? <SongsPage /> : <Editor />}
      {/* スマホの縦：画面の上端に上のバーと同じ色の帯（iOS の Safari が上端にかけるぼかしを消す。phone.css の .p-edge-top） */}
      {phone && <div className="p-edge-top" aria-hidden="true" />}
      {/* おまかせで準備の間の画面（準備の途中で聞くことがあれば、その上に出す） */}
      <SetupHost />
      <PcSyncHost />
      <HelpHost />
      <DialogHost />
      <VideoExtractHost />
      {/* AI のキーが無いときの説明の吹き出しと、AI を使う準備（OpenRouter のはじめかた）の小窓 */}
      <KeyGateHost />
      <AiGuideHost />
      <Toasts />
      <LocalCopyChip />
      <DriveProgressChip />
    </>
  );
}
