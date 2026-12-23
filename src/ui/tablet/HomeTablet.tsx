// タブレット版のホーム。
// 並び：最近の曲（あれば上。続きを開くのがいちばん多い）→ ファイルを選んで始める（1 枚。iPad の Safari は曲フォルダを選べないので、
// 原曲の音声も、曲の ZIP も、DTX と音のファイルも、同じ「ファイルを選ぶ」から）→ 空の譜面 → 案内（1 枚にまとめた HomeGuide。閉じたら出さない）→ ほかのカード
import { useEffect, useRef, useState } from 'react';
import { tr, pl, locale } from '../../i18n';
import { listRecentSongs, newEmptySong, openFolderPicker, openRecent, removeRecentSong } from '../../app/fileActions';
import type { RecentSong } from '../../fs/recent';
import { NO_FOLDER_PICK } from '../../store/device';
import { useEditor } from '../../store/editor';
import { localBadge, localPlace, useLocalSongs } from '../../store/localSongs';
import { LocalStorageCard } from '../LocalStorage';
import { DriveHomeCard, PrivacyLine } from '../DriveUi';
import { AiHomeCard } from '../aiGuide/AiHomeCard';
import { FolderInput } from '../Editor';
import { formatLevel, recentDiffName } from '../format';
import { Icon } from '../icons';
import { LangSwitch } from '../LangSwitch';
import { MovedNotice } from '../MovedNotice';
import { openFilesPicker } from './shared';
import { LogoMark } from '../LogoMark';
import { HomeLinks } from '../HomeLinks';
import { GamePromoCard } from '../GamePromo';
import { DemoCard } from '../DemoCard';
import { HelpButton } from '../help/HelpMenu';
import { NewsCard } from '../help/HelpHost';
import { HomeGuide } from './HomeGuide';

/** 最近の曲の最初に出す数（2 列で 2 行。残りは「すべて表示」） */
const RECENT_TOP = 4;

export function ago(t: number): string {
  const s = (Date.now() - t) / 1000;
  if (s < 60) return tr('たった今', 'just now');
  if (s < 3600) {
    const n = Math.floor(s / 60);
    return tr(`${n}分前`, `${n} ${pl(n, 'minute')} ago`);
  }
  if (s < 86400) {
    const n = Math.floor(s / 3600);
    return tr(`${n}時間前`, `${n} ${pl(n, 'hour')} ago`);
  }
  if (s < 86400 * 2) return tr('昨日', 'yesterday');
  if (s < 86400 * 7) {
    const n = Math.floor(s / 86400);
    return tr(`${n}日前`, `${n} days ago`);
  }
  return new Date(t).toLocaleDateString(locale());
}

/** 曲名から決める、最近の曲のカードの色（同じ曲はいつも同じ色） */
export function artColor(title: string): string {
  const cols = ['#23415A', '#5A2A2E', '#3A3456', '#2B4A36', '#4A3A22', '#22424A'];
  let h = 0;
  for (const ch of title) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return cols[h % cols.length];
}

/** 最近の曲の画像：控えに入れてあるジャケット（#PREIMAGE など）。無ければ曲名から決めた色の札 */
export function RecentArt({ song, phone = false }: { song: RecentSong; phone?: boolean }) {
  const r = song.latest;
  const art = song.entries.find((x) => x.art)?.art;
  if (art) {
    return (
      <span className={`th-recent-art img ${phone ? 'ph-art' : ''}`}>
        <img src={art} alt="" />
      </span>
    );
  }
  return (
    <span className={`th-recent-art ${phone ? 'ph-art' : ''}`} style={{ background: artColor(r.title || r.fileName) }}>
      {Icon.drum(phone ? 14 : 18)}
    </span>
  );
}

export function HomeTablet() {
  const folderInput = useRef<HTMLInputElement>(null);
  /** 最近の曲（読み終えるまでは null。はじめての人とみなさない） */
  const [recent, setRecent] = useState<RecentSong[] | null>(null);
  const [allRecent, setAllRecent] = useState(false);
  const hasDoc = useEditor((s) => s.doc.header.length > 0 || s.doc.chips.length > 0);
  // 本体の曲が増えた・消えたら一覧を読み直す
  const localVer = useLocalSongs((s) => s.ver);

  useEffect(() => {
    void listRecentSongs().then(setRecent);
  }, [localVer]);

  const songs = recent ?? [];
  const shown = allRecent ? songs : songs.slice(0, RECENT_TOP);
  const recentSection = (
    <section className="th-section">
      <div className="th-section-head">
        <h2>{tr('最近の曲', 'Recent songs')}</h2>
        <span className="lbl">{tr('ブラウザ内に自動保存されています', 'Autosaved in this browser')}</span>
        <span className="grow" />
        {songs.length > RECENT_TOP && (
          <button className="t-btn th-recent-all" onClick={() => setAllRecent(!allRecent)} aria-expanded={allRecent}>
            {allRecent ? tr('少なく表示', 'Show fewer') : tr(`すべて表示（${songs.length} 曲）`, `Show all (${songs.length} ${pl(songs.length, 'song')})`)}
          </button>
        )}
      </div>
      {songs.length === 0 ? (
        <p className="lbl">{tr('まだありません。譜面を開くか作ると、ここに並びます。', 'Nothing yet. Charts you open or create will appear here.')}</p>
      ) : (
        <div className="th-recent">
          {shown.map((song) => {
            // 曲ごとに1つ（いちばん新しい難易度を出す。未保存はどれかの難易度に保存していない変更があるとき）
            const r = song.latest;
            const unsaved = song.entries.filter((x) => !x.saved).map((x) => x.fileName);
            return (
              <div key={song.key} className="th-recent-item">
                <button className="th-recent-open" onClick={() => void openRecent(r)}>
                  <RecentArt song={song} />
                  <span className="th-recent-text">
                    <span className="th-recent-row">
                      <b className="ellipsis">{r.title || tr('無題', 'Untitled')}</b>
                      <span className="lbl th-recent-ago">{ago(r.updatedAt)}</span>
                    </span>
                    <span className="lbl ellipsis">{[r.artist || tr('アーティスト未設定', 'No artist'), r.bpm && `${r.bpm} BPM`].filter(Boolean).join(' · ')}</span>
                    <span className="th-recent-pills">
                      <span className="pill mono">
                        {recentDiffName(r)} {formatLevel(r.level)}
                      </span>
                      {r.local && <span className="pill local">{localBadge()}</span>}
                      {r.drive && <span className="pill drive">Drive</span>}
                      {unsaved.length > 0 && (
                        <span className="pill warn" title={tr(`保存していない変更: ${unsaved.join('、')}`, `Unsaved changes: ${unsaved.join(', ')}`)}>
                          {tr('未保存', 'Unsaved')}
                        </span>
                      )}
                    </span>
                  </span>
                </button>
                <button
                  className="t-ib th-recent-del"
                  title={
                    r.local
                      ? tr(`一覧から消す（${localPlace()}に保存した音も消します）`, `Remove from the list (the audio kept in ${localPlace()} is removed too)`)
                      : tr('一覧から消す（曲フォルダのファイルは消えません）', 'Remove from the list (files in the song folder are kept)')
                  }
                  aria-label={tr('一覧から消す', 'Remove from the list')}
                  onClick={async () => {
                    if (await removeRecentSong(song)) setRecent(await listRecentSongs());
                  }}
                >
                  {Icon.close(16)}
                </button>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );

  return (
    <div className="home th-home">
      <header className="th-top">
        <span className="logo">
          <LogoMark />
          DTX Web Editor
        </span>
        <span className="grow" />
        <LangSwitch />
        <HelpButton look="tablet" />
        {hasDoc && (
          <button className="t-btn" onClick={() => useEditor.setState({ screen: 'editor' })}>
            {tr('編集中の譜面に戻る', 'Back to the open chart')}
          </button>
        )}
      </header>
      <main className="th-main">
        <MovedNotice />
        <NewsCard home />
        <div>
          <h1>{tr('新しい譜面をつくる・続きを編集する', 'Start a new chart or continue editing')}</h1>
          <p className="lbl">
            <PrivacyLine />
          </p>
        </div>

        {/* 最近の曲：続きを開くのがいちばん多いので、あれば最初に出す（2 行まで。残りは「すべて表示」）。はじめての人にはデモ曲 */}
        {songs.length > 0 && recentSection}
        {recent !== null && songs.length === 0 && <DemoCard look="tablet" />}

        {/* 開く所は 1 つ：原曲の音声・曲の ZIP・DTX と音のファイルのどれも、同じ「ファイルを選ぶ」から（選んだ物で決まる。app/fileActions の openPickedFiles） */}
        <section className="th-card primary th-open">
          <div className="th-card-head">
            <span className="th-card-icon blue">{Icon.wave(22)}</span>
            <b>{tr('ファイルを選んで始める', 'Choose files to start')}</b>
          </div>
          <div className="th-open-kinds">
            <div>
              <b>
                {Icon.wave(16)}
                {tr('原曲の音声・動画', 'The original audio or video')}
                <span className="pill th-pill">{tr('おすすめ', 'Recommended')}</span>
              </b>
              <span className="lbl">
                {tr(
                  'WAV・OGG・MP3 か動画（MP4）。曲名・テンポ・試聴まで「おまかせで準備」して、打ち込みを始められます。Moises で分けたステムは、まとめて選びます。',
                  'A WAV, OGG, MP3 or a video (MP4). "Set up for me" gets the title, tempo and preview ready so you can start placing notes. Pick stems split with Moises all together.',
                )}
              </span>
            </div>
            <div>
              <b>
                {Icon.zip(16)}
                {NO_FOLDER_PICK ? tr('曲の ZIP', 'A song ZIP') : tr('曲フォルダ・曲の ZIP', 'A song folder or its ZIP')}
              </b>
              <span className="lbl">
                {NO_FOLDER_PICK
                  ? tr('曲フォルダを ZIP にしたもの。音ごと開いて、続きを編集できます。', 'A ZIP of the song folder. It opens with its audio so you can keep editing.')
                  : tr('曲フォルダは「フォルダを選ぶ」から、ZIP にしたものは「ファイルを選ぶ」から。音ごと開いて、続きを編集できます。', 'Use Choose folder for a song folder, or Choose files for a ZIP of it. It opens with its audio so you can keep editing.')}
              </span>
            </div>
            <div>
              <b>
                {Icon.file(16)}
                {tr('DTX と音のファイル', 'A DTX and its sound files')}
              </b>
              <span className="lbl">{tr('まとめて選ぶと、曲として開きます（DTX だけでは音が鳴りません）。', 'Select them together to open them as a song (a DTX on its own has no sound).')}</span>
            </div>
          </div>
          <div className="th-actions">
            <button className="t-btn primary" onClick={() => openFilesPicker('any')}>
              {Icon.file(18)}
              <span>{tr('ファイルを選ぶ', 'Choose files')}</span>
            </button>
            {!NO_FOLDER_PICK && (
              <button className="t-btn" onClick={() => void openFolderPicker(folderInput.current)}>
                {Icon.folder(18)}
                <span>{tr('フォルダを選ぶ', 'Choose folder')}</span>
              </button>
            )}
          </div>
        </section>

        <section className="th-card row">
          <span className="th-plus">{Icon.plus(20)}</span>
          <span className="th-card-text">
            <b>{tr('空の譜面から', 'Start from an empty chart')}</b>
            <span className="lbl">{tr('原曲なしで、内蔵キットの音だけで作ります', 'No original audio, only the built-in kit')}</span>
          </span>
          <button className="t-btn" onClick={() => void newEmptySong()}>
            {tr('空の譜面を作る', 'Create empty chart')}
          </button>
        </section>

        {/* 案内は 1 枚（iPad で使うとき）。曲を開く所と最近の曲を下へ押さないよう、その下に置く */}
        <HomeGuide />

        {recent !== null && songs.length === 0 && recentSection}

        <GamePromoCard tablet />
        <LocalStorageCard tablet />
        <DriveHomeCard tablet />
        <AiHomeCard tablet />

        <section className="th-section">
          <div className="th-section-head">
            <h2>{tr('タッチの操作のきほん', 'Touch basics')}</h2>
          </div>
          <div className="th-basics">
            <div>
              <span className="th-basics-i">{Icon.pencil(20)}</span>
              <span>
                <b>{tr('置く・消す', 'Place and delete')}</b>
                <span className="lbl">{tr('レーンをタップで置く、ダブルタップで消す。強さは左の 強・中・弱。', 'Tap a lane to place, double-tap to delete. Set strength with Hard, Mid, Soft on the left.')}</span>
              </span>
            </div>
            <div>
              <span className="th-basics-i">{Icon.hand(20)}</span>
              <span>
                <b>{tr('長押し＝メニュー', 'Long-press for menus')}</b>
                <span className="lbl">{tr('チップ・空き・小節番号を長押しすると、ベロシティやグリッドのメニュー。', 'Long-press a chip, an empty spot, or a bar number for velocity, grid, and bar menus.')}</span>
              </span>
            </div>
            <div>
              <span className="th-basics-i">{Icon.selectBox(20)}</span>
              <span>
                <b>{tr('選ぶ・動かす', 'Select and move')}</b>
                <span className="lbl">{tr('左の「選ぶ」でなぞって範囲選択。長押しして持ち上げるとドラッグで動かせます。', 'Use Select on the left and drag to select. Long-press to lift chips, then drag to move.')}</span>
              </span>
            </div>
            <div>
              <span className="th-basics-i">{Icon.move(20)}</span>
              <span>
                <b>{tr('スクロール・拡大', 'Scroll and zoom')}</b>
                <span className="lbl">{tr('指でなぞってスクロール、2本指でも。ピンチで拡大・縮小。2本指タップで元に戻す。', 'Drag to scroll, or use two fingers. Pinch to zoom. Two-finger tap to undo.')}</span>
              </span>
            </div>
          </div>
        </section>
        <HomeLinks />
      </main>
      <FolderInput inputRef={folderInput} />
    </div>
  );
}
