import { tr, pl, locale, isJa } from '../i18n';
import { useEffect, useRef, useState } from 'react';
import { listRecentSongs, newEmptySong, openDropped, openFolderPicker, openPickedFiles, openRecent, removeRecentSong } from '../app/fileActions';
import { hasFiles, readDrop } from '../fs/dropped';
import { supportsDirectWrite } from '../fs/folder';
import type { RecentSong } from '../fs/recent';
import { useDevice } from '../store/device';
import { useEditor } from '../store/editor';
import { localBadge, localPlace, useLocalSongs } from '../store/localSongs';
import { LocalStorageCard } from './LocalStorage';
import { DriveHomeCard, PrivacyLine } from './DriveUi';
import { AiHomeCard } from './aiGuide/AiHomeCard';
import { FolderInput } from './Editor';
import { formatLevel } from './format';
import { Icon } from './icons';
import { LangSwitch } from './LangSwitch';
import { MovedNotice } from './MovedNotice';
import { SafariNotice } from './SafariNotice';
import { HomeTablet } from './tablet/HomeTablet';
import { HomePhone } from './phone/HomePhone';
import { InstallCard } from './pwa/InstallCard';
import { LogoMark } from './LogoMark';
import { HomeLinks } from './HomeLinks';
import { GamePromoCard } from './GamePromo';
import { DemoCard } from './DemoCard';
import { HelpButton } from './help/HelpMenu';
import { NxHomeCard } from './nxlib/NxHomeCard';
import { useNxLib } from '../nxlib/store';
import { SyncChip } from './sync/parts';
import { PcSyncBanner } from './sync/home';

function ago(t: number): string {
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

/** 最近の曲の最初に出す数（3 列で 2 行） */
const RECENT_TOP = 6;

/**
 * 最近の曲の 1 曲。画像（#PREIMAGE など。自動保存のときに作っておいたもの）・曲名・アーティスト・BPM・Lv・場所・いつ。
 * Lv と「いつ」は切らない（長いアーティスト名・ファイル名のほうを詰める）
 */
function RecentCard({ song, onRemoved }: { song: RecentSong; onRemoved: () => void }) {
  // 曲ごとに1つ（いちばん新しい難易度を出す。未保存はどれかの難易度に保存していない変更があるとき）
  const r = song.latest;
  const unsaved = song.entries.filter((x) => !x.saved).map((x) => x.fileName);
  const art = song.entries.find((x) => x.art)?.art;
  return (
    <div style={{ position: 'relative' }}>
      <button className="recent-item" style={{ width: '100%' }} onClick={() => void openRecent(r)}>
        <span className="song-art recent-art">{art ? <img src={art} alt="" /> : Icon.file(16)}</span>
        <span className="recent-text">
          <span className="ellipsis recent-title">{r.title || tr('無題', 'Untitled')}</span>
          <span className="lbl recent-line">
            <span className="ellipsis">{r.artist || tr('アーティスト未設定', 'No artist')}</span>
            {r.bpm && <span className="keep">· {r.bpm} BPM</span>}
            <span className="keep">· Lv {formatLevel(r.level)}</span>
          </span>
          <span className="lbl recent-line">
            {r.local && (
              <span className="pill local mini keep" title={tr(`音ごと${localPlace()}に保存しています`, `Kept in ${localPlace()} with its audio`)}>
                {localBadge()}
              </span>
            )}
            {r.drive && (
              <span className="pill drive mini keep" title={tr('Google Drive にも保存しています', 'Also saved on Google Drive')}>
                Drive
              </span>
            )}
            <span className="ellipsis">
              {r.folderName ? `${r.folderName}/` : ''}
              {r.fileName}
            </span>
            <span className="keep">· {ago(r.updatedAt)}</span>
          </span>
        </span>
        {unsaved.length > 0 && (
          <span className="pill warn" title={tr(`保存していない変更: ${unsaved.join('、')}`, `Unsaved changes: ${unsaved.join(', ')}`)}>
            {tr('未保存', 'Unsaved')}
          </span>
        )}
      </button>
      <button
        className="ib recent-x"
        title={
          r.local
            ? tr(`一覧から消す（${localPlace()}に保存した音も消します）`, `Remove from the list (the audio kept in ${localPlace()} is removed too)`)
            : tr('一覧から消す（曲フォルダのファイルは消えません）', 'Remove from the list (files in the song folder are kept)')
        }
        aria-label={tr('一覧から消す', 'Remove from the list')}
        onClick={async () => {
          if (await removeRecentSong(song)) onRemoved();
        }}
      >
        ✕
      </button>
    </div>
  );
}

export function Home() {
  const tablet = useDevice((s) => s.tablet);
  const phone = useDevice((s) => s.phone);
  return phone ? <HomePhone /> : tablet ? <HomeTablet /> : <HomeDesktop />;
}

function HomeDesktop() {
  const folderInput = useRef<HTMLInputElement>(null);
  const audioInput = useRef<HTMLInputElement>(null);
  const [recent, setRecent] = useState<RecentSong[]>([]);
  /** 最近の曲を読み終えたか（読むまでは「はじめての人」とみなさない） */
  const [loaded, setLoaded] = useState(false);
  const [allRecent, setAllRecent] = useState(false);
  // ファイル・フォルダを重ねているカード（どこに落としても開くが、落とせることを見せる）
  const [over, setOver] = useState<'file' | 'folder' | null>(null);
  const hasDoc = useEditor((s) => s.doc.header.length > 0 || s.doc.chips.length > 0);
  const direct = supportsDirectWrite();
  const local = useLocalSongs((s) => s.ready);
  const nxPlaced = useNxLib((s) => s.ready && s.supported && !!s.place);
  // 本体の曲が増えた・消えたら一覧を読み直す
  const localVer = useLocalSongs((s) => s.ver);

  useEffect(() => {
    void listRecentSongs().then((r) => {
      setRecent(r);
      setLoaded(true);
    });
  }, [localVer]);

  // 最近の曲：続きを開くのがいちばん多いので、あれば最初に出す（2 行まで。残りは「すべて表示」）
  const shown = allRecent ? recent : recent.slice(0, RECENT_TOP);
  const recentSection = (
    <section>
      <div className="row" style={{ marginBottom: 10 }}>
        <h3 style={{ margin: 0, fontSize: 15 }}>{tr('最近の曲', 'Recent songs')}</h3>
        <span className="lbl">{tr('ブラウザ内に自動保存されています', 'Autosaved in this browser')}</span>
        <span className="grow" />
        {recent.length > RECENT_TOP && (
          <button className="btn small ghost" onClick={() => setAllRecent(!allRecent)} aria-expanded={allRecent}>
            {allRecent ? tr('少なく表示', 'Show fewer') : tr(`すべて表示（${recent.length} 曲）`, `Show all (${recent.length} ${pl(recent.length, 'song')})`)}
          </button>
        )}
      </div>
      {recent.length === 0 ? (
        <p className="lbl">{tr('まだありません。譜面を開くか作ると、ここに並びます。', 'Nothing yet. Charts you open or create will appear here.')}</p>
      ) : (
        <div className="recent-list">
          {shown.map((song) => (
            <RecentCard key={song.key} song={song} onRemoved={async () => setRecent(await listRecentSongs())} />
          ))}
        </div>
      )}
    </section>
  );

  // ホームのどこに落としても開く：フォルダは曲フォルダとして、ファイルは原曲・DTX・ZIP として
  const onDrop = (e: React.DragEvent) => {
    if (!hasFiles(e.dataTransfer)) return;
    e.preventDefault();
    setOver(null);
    void readDrop(e.dataTransfer).then((d) => openDropped(d, openPickedFiles));
  };

  return (
    <div className="home" onDragOver={(e) => hasFiles(e.dataTransfer) && e.preventDefault()} onDrop={onDrop}>
      <header className="topbar">
        <span className="logo">
          <LogoMark />
          DTX Web Editor
        </span>
        <span className="lbl hide-narrow">{tr('DTXMania 向けのドラム譜面エディタ', 'Drum chart editor for DTXMania')}</span>
        <span className="grow" />
        <SyncChip />
        <LangSwitch small />
        <HelpButton />
        {hasDoc && (
          <button className="btn small" onClick={() => useEditor.setState({ screen: 'editor' })}>
            {tr('編集中の譜面に戻る', 'Back to the open chart')}
          </button>
        )}
      </header>
      <main className="home-main">
        <MovedNotice />
        <SafariNotice />
        <PcSyncBanner />
        <div>
          <h1>{tr('新しい譜面をつくる・続きを編集する', 'Start a new chart or continue editing')}</h1>
          <p className="lbl" style={{ fontSize: 12.5 }}>
            <PrivacyLine />
          </p>
        </div>
        <InstallCard />
        {recent.length > 0 && recentSection}
        {loaded && recent.length === 0 && <DemoCard />}
        {!direct && (
          <div className="notice">
            <span style={{ flex: 'none' }}>{Icon.warn(14)}</span>
            <span>
              {local
                ? tr(
                    'このブラウザは曲フォルダへ直接保存できないため、曲は音ごとこのブラウザの中に保存します。DTXMania へ渡すときは「ファイル › 曲フォルダを ZIP でダウンロード」を使ってください。Chrome か Edge なら曲フォルダに直接上書き保存できます。',
                    "This browser can't save into the song folder, so songs are kept inside this browser with their audio. To move one to DTXMania, use File › Download song folder as ZIP. In Chrome or Edge, saving overwrites the files in the song folder.",
                  )
                : tr(
                    'このブラウザは曲フォルダへの直接保存に対応していないため、保存はダウンロードになります。Chrome か Edge なら曲フォルダに直接上書き保存できます。',
                    "This browser can't save directly into the song folder, so saving downloads the files instead. In Chrome or Edge, saving overwrites the files in the song folder.",
                  )}
            </span>
          </div>
        )}
        {/* DTXMania のフォルダを選んだら、DTXMania の曲のカードを 3 つの入口の上に（エディタから戻ってすぐ続きの曲が見えるように） */}
        {nxPlaced && <NxHomeCard />}

        <div className="home-cards">
          <div
            className={`home-card drop ${over === 'file' ? 'over' : ''}`}
            onDragOver={(e) => {
              e.preventDefault();
              setOver('file');
            }}
            onDragLeave={() => setOver(null)}
          >
            <span className="pill" style={{ alignSelf: 'flex-start', background: '#10202b', color: 'var(--accent)' }}>
              {tr('おすすめ', 'Recommended')}
            </span>
            <h3>{tr('原曲の音声ファイルから', 'From the song audio file')}</h3>
            <p>
              {tr(
                '原曲（WAV・OGG・MP3）か動画（MP4）を選ぶかここに落とすと、曲名・テンポ・試聴・ステム分解まで「おまかせで準備」して打ち込みを始められます。Moises などで分けたステムは、まとめて選んでください。DTXファイルを落とすとそのまま開きます。',
                'Choose or drop the original song (WAV, OGG or MP3) or a video (MP4) here, and "Set up for me" gets the title, tempo, preview and stem separation ready so you can start placing notes. Choose stems split with an app like Moises all together. Drop a DTX file to open it as is.',
              )}
            </p>
            <div className="actions">
              <button className="btn primary" onClick={() => audioInput.current?.click()}>
                {tr('ファイルを選ぶ', 'Choose file')}
              </button>
            </div>
            <input
              ref={audioInput}
              type="file"
              accept=".ogg,.wav,.mp3,.m4a,.flac,.opus,.mp4,.m4v,.mov,.webm,.mkv,.dtx,.zip"
              multiple
              hidden
              onChange={(e) => {
                void openPickedFiles([...(e.target.files ?? [])]);
                e.target.value = '';
              }}
            />
          </div>
          <div
            className={`home-card ${over === 'folder' ? 'drop over' : ''}`}
            onDragOver={(e) => {
              e.preventDefault();
              setOver('folder');
            }}
            onDragLeave={() => setOver(null)}
          >
            <h3>{tr('曲フォルダを開く', 'Open a song folder')}</h3>
            <p>
              {tr('既存のDTXと音をまとめて読み込みます（フォルダをここに落としても開けます）。', 'Loads an existing DTX together with its sounds (you can also drop the folder here). ')}
              {direct
                ? tr('保存するとそのフォルダに上書きされます。', 'Saving overwrites the files in that folder. ')
                : local
                  ? tr(`曲は音ごと${localPlace()}の中に保存します。`, `The song is kept in ${localPlace()} with its audio. `)
                  : tr('保存はダウンロードになります。', 'Saving downloads the files. ')}
              {tr('DTXが無いフォルダなら新しい譜面を作ります。', 'If the folder has no DTX, a new chart is created.')}
            </p>
            <div className="actions">
              <button className="btn" onClick={() => void openFolderPicker(folderInput.current)}>
                {Icon.folder()} {tr('フォルダを選ぶ', 'Choose folder')}
              </button>
            </div>
          </div>
          <div className="home-card">
            <h3>{tr('空の譜面から', 'From an empty chart')}</h3>
            <p>
              {tr(
                '原曲なしで、内蔵キットの音だけで譜面を作ります。原曲はあとから曲フォルダに入れてWAVリストに追加できます。',
                'Make a chart with only the built-in kit sounds, without the original song. You can add the song to the song folder and the WAV list later.',
              )}
            </p>
            <div className="actions">
              <button className="btn" onClick={() => void newEmptySong()}>
                {Icon.file()} {tr('空の譜面を作る', 'Create empty chart')}
              </button>
            </div>
          </div>
        </div>

        {!nxPlaced && <NxHomeCard />}

        {recent.length === 0 && recentSection}

        {/* 作者のドラムのゲーム DTXManiaST（作る入口と最近の曲の下、Drive・AI のカードの上。たたむと 1 行） */}
        <GamePromoCard />

        <LocalStorageCard />
        <DriveHomeCard />
        <AiHomeCard />

        <section>
          <h3 style={{ margin: '0 0 10px', fontSize: 15 }}>{tr('操作のきほん', 'Basics')}</h3>
          {isJa() ? (
            <div className="flow">
              <div>
                <b>置く・消す</b>レーンをクリックで置く、ダブルクリックで消す。<kbd>Shift</kbd>でHHオープン・左バスドラム。
              </div>
              <div>
                <b>右クリック</b>チップの上ならベロシティ・HHオープン/クローズ・レーン・削除のメニュー。何もない所ならグリッドをボタン1回で切り替え。
              </div>
              <div>
                <b>選ぶ・動かす</b>空いた所をドラッグで範囲選択、チップをドラッグか矢印キーで移動。<kbd>Ctrl</kbd>+<kbd>C</kbd>/<kbd>V</kbd>でコピー。
              </div>
              <div>
                <b>聴く</b>
                <kbd>Space</kbd>で再生と停止。止めると青い ▶（再生を始める位置）に戻ります。<kbd>Shift</kbd>+<kbd>Space</kbd>はその場で止めます。<kbd>F5</kbd> 最初から、<kbd>F6</kbd> ▶ から、<kbd>F7</kbd> 停止。
              </div>
              <div>
                <b>保存</b>
                <kbd>Ctrl</kbd>+<kbd>S</kbd>で曲フォルダにShift_JISで保存。DTXMania でそのまま読めます。
              </div>
            </div>
          ) : (
            <div className="flow">
              <div>
                <b>Place / delete</b>Click a lane to place a chip, double-click to delete it. Hold <kbd>Shift</kbd> for HH open and the left bass drum.
              </div>
              <div>
                <b>Right-click</b>On a chip: velocity, HH open/closed, lane and delete. On an empty spot: switch the grid in one click.
              </div>
              <div>
                <b>Select / move</b>Drag on an empty spot to box-select. Move chips by dragging or with the arrow keys. <kbd>Ctrl</kbd>+<kbd>C</kbd>/<kbd>V</kbd> to copy.
              </div>
              <div>
                <b>Listen</b>
                <kbd>Space</kbd> plays and stops. Stopping returns to the blue ▶ (where playback starts). <kbd>Shift</kbd>+<kbd>Space</kbd> stops right there. <kbd>F5</kbd> from the top, <kbd>F6</kbd> from ▶, <kbd>F7</kbd> stop.
              </div>
              <div>
                <b>Save</b>
                <kbd>Ctrl</kbd>+<kbd>S</kbd> saves to the song folder in Shift_JIS, ready for DTXMania.
              </div>
            </div>
          )}
        </section>
        <HomeLinks />
      </main>
      <FolderInput inputRef={folderInput} />
    </div>
  );
}
