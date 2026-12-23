// ホームの「デモ曲で試す」：手元に曲が無い人が、押すだけで 4 つの難易度・ステム入りの曲を触れる（src/app/demoSong.ts）。
// 最近の曲が無いとき（はじめての人）だけホームに出す。前からの人はヘルプ ›「デモ曲を開く」から。
import { tr } from '../i18n';
import { DEMO_MB, DEMO_NAME, demoJacketUrl, openDemoSong, useDemo } from '../app/demoSong';
import { Icon } from './icons';
import './demoCard.css';

const pct = (p: number) => `${Math.round(p * 100)}%`;

export function DemoCard({ look = 'pc' }: { look?: 'pc' | 'tablet' }) {
  const p = useDemo((s) => s.progress);
  const busy = p !== null;
  return (
    <section className={`demo-card ${look}`} aria-label={tr('デモ曲で試す', 'Try the demo song')}>
      <img className="demo-art" src={demoJacketUrl()} width={96} height={96} alt="" />
      <div className="demo-text">
        <b>{tr('まずは、デモ曲で試す', 'New here? Try the demo song')}</b>
        <span className="lbl">
          {tr(
            `ファイルを用意しなくても、すぐに触れます。このエディタのために作った曲「${DEMO_NAME}」を開きます。`,
            `No files needed. Opens “${DEMO_NAME}”, a song made for this editor.`,
          )}
        </span>
        <span className="demo-pills">
          <span className="pill">{tr('BASIC〜MASTER の 4 つ', '4 difficulties')}</span>
          <span className="pill">{tr('原曲とステム 4 本', 'Original + 4 stems')}</span>
          <span className="pill">{tr('セクション入り', 'Sections')}</span>
        </span>
      </div>
      <button className={look === 'tablet' ? 't-btn primary demo-btn' : 'btn primary demo-btn'} onClick={() => void openDemoSong()} disabled={busy} style={busy ? { backgroundSize: `${p * 100}% 100%` } : undefined} data-busy={busy || undefined}>
        {busy ? tr(`読み込み中 ${pct(p)}`, `Loading ${pct(p)}`) : (<>{Icon.play(look === 'tablet' ? 18 : 15)} {tr('デモ曲を開く', 'Open the demo')}</>)}
        {!busy && <small>{DEMO_MB} MB</small>}
      </button>
    </section>
  );
}

/** iPhone：「新しく始める・開く」の行 */
export function DemoRow() {
  const p = useDemo((s) => s.progress);
  return (
    <button className="ph-row" onClick={() => void openDemoSong()} disabled={p !== null}>
      <img className="ph-row-i demo-row-art" src={demoJacketUrl()} width={40} height={40} alt="" />
      <span className="ph-row-text">
        <span className="ph-row-title">
          <b>{tr('デモ曲で試す', 'Try the demo song')}</b>
        </span>
        <span className="lbl">{p === null ? tr(`ファイルが無くてもすぐに触れます。4 つの難易度・ステム入り（${DEMO_MB} MB）`, `No files needed. 4 difficulties and stems (${DEMO_MB} MB)`) : tr(`読み込み中 ${pct(p)}`, `Loading ${pct(p)}`)}</span>
      </span>
      <span className="ph-chev">{Icon.chevronRight(18)}</span>
    </button>
  );
}
