// スマホの縦で、横向きでだけ使う画面（テンポと開始位置・難易度ガイドライン）を開いたとき。
// 横にするとそのまま本当の画面に替わる（Editor が向きを見て出し分ける）。
// タブレットの窓を狭めてスマホの画面にしているとき（iPad の Split View）は、回しても広がらないので「窓を広げる」と言う
import { tr } from '../../i18n';
import { useDevice } from '../../store/device';
import { goBack } from '../../store/editor';
import { Icon } from '../icons';

export function LandscapeOnly({ title, why }: { title: string; why: string }) {
  const narrow = useDevice((s) => s.narrow);
  return (
    <div className="p-rotate">
      <header className="p-rotate-top">
        <button className="p-btn sm" onClick={goBack}>
          {Icon.back(16)}
          <span>{tr('戻る', 'Back')}</span>
        </button>
        <b className="ellipsis">{title}</b>
      </header>
      <div className="p-rotate-body">
        {narrow ? (
          // 窓を広げる印（回す絵は出さない）
          <span className="p-rotate-wide" aria-hidden="true">
            {Icon.enlarge(44)}
          </span>
        ) : (
          <span className="p-rotate-icon" aria-hidden="true">
            <i />
          </span>
        )}
        <h2>{narrow ? tr('窓を広げると開きます', 'Widen the window to open this') : tr('横向きにすると開きます', 'Turn your phone sideways to open this')}</h2>
        <p>{narrow ? tr('窓の幅が狭いので、スマホ用の画面にしています。この画面は、窓を広げる（Split View をやめる・全画面にする）と開きます。', 'The window is narrow, so the phone layout is shown. This screen opens once you widen the window (leave Split View or go full screen).') : why}</p>
        <button className="p-btn" onClick={goBack}>
          {tr('エディタに戻る', 'Back to the editor')}
        </button>
      </div>
    </div>
  );
}
