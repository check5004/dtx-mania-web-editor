// ホームの DTXManiaST のカード（このエディタの作者が作っている、DTX の譜面で遊べるドラムのゲーム兼練習ソフトの紹介。2026-12-03 楯さん「ゲームのほうの宣伝も入れたい」）。
// PC は演奏画面の写真・特長 3 つ・ダウンロードのボタン。たたむと 1 行の帯になり、このブラウザに覚える（帯からひらき直せる）。
// iPad・iPhone では遊べない（PC のゲーム）ので、写真を小さくして「くわしく」だけ。ダウンロードのボタンは PC の OS で出し分ける（src/platform.ts の PC_OS）。
// 「くわしく」はゲームの紹介サイト（https://dtxmaniast.tates.app/、日本語は /ja/）。ダウンロードはリリースから。
// 書いてよいことはゲームの README（https://github.com/check5004/DTXManiaST）と紹介サイトにある物だけ。ゲームの名前は DTXManiaST（src/gameName.test.ts が見張る）。
// DTXMania の作者への敬意から、ほかのソフトと比べる書き方（ゼロから・正確な判定など）をしない（2026-12-03 楯さん。同じ所が見張る）。
// 写真は scripts/readme/game-shots.mjs でゲームの README の写真から作る（public/promo/game-play.webp、日本語の画面は game-play.ja.webp）。
import { useState } from 'react';
import { getLang, tr } from '../i18n';
import { PC_OS } from '../platform';
import { GAME_URL, gameSiteUrl } from './HomeLinks';
import { Icon } from './icons';
import './gamePromo.css';

/** Windows のインストーラー（いちばん新しいリリース） */
export const GAME_SETUP_URL = `${GAME_URL}/releases/latest/download/DTXManiaST-Setup.exe`;
/** いちばん新しいリリース（macOS・Linux の版もここ） */
export const GAME_RELEASES_URL = `${GAME_URL}/releases/latest`;

/** たたんだかを覚える所（このブラウザだけ） */
const FOLD_KEY = 'dtxe.gamePromo';
function loadFolded(): boolean {
  try {
    return localStorage.getItem(FOLD_KEY) === 'folded';
  } catch {
    return false;
  }
}
function saveFolded(folded: boolean) {
  try {
    if (folded) localStorage.setItem(FOLD_KEY, 'folded');
    else localStorage.removeItem(FOLD_KEY);
  } catch {
    // 覚えられないブラウザ（プライベートモードなど）は、開き直すとひらいたまま
  }
}

/** 演奏画面の写真（ゲームの README と同じく、画面の言語の方。日本語は判定のずれの目盛りが「早・遅」） */
const shotUrl = () => `${import.meta.env.BASE_URL}promo/game-play${getLang() === 'ja' ? '.ja' : ''}.webp`;

/** 名前（ST だけゲームの色に） */
function GameName() {
  return (
    <span className="gp-name">
      DTXMania<span className="st">ST</span>
    </span>
  );
}

function Shot({ caption = true }: { caption?: boolean }) {
  return (
    <figure className="gp-shot">
      <img
        src={shotUrl()}
        width={800}
        height={450}
        loading="lazy"
        decoding="async"
        alt={tr(
          'DTXManiaST の演奏画面。このエディタのデモ曲「Neon Skyline」のチップが 10 色のレーンを判定ラインへ流れてきて、PERFECT が出ている',
          'DTXManiaST playing “Neon Skyline”, the demo song of this editor: notes come down ten coloured lanes onto the judgement line and PERFECT pops up',
        )}
      />
      {caption && <figcaption>{tr('このエディタのデモ曲「Neon Skyline」を遊んでいる所', '“Neon Skyline”, the demo song of this editor, being played')}</figcaption>}
    </figure>
  );
}

/** ダウンロードのボタン（PC の OS で出し分け。iPad・iPhone・Android は出さない） */
function DownloadButton({ cls }: { cls: string }) {
  if (PC_OS === 'windows')
    return (
      <a className={`${cls} gp-dl`} href={GAME_SETUP_URL} rel="noreferrer">
        {Icon.download(16)}
        {tr('Windows 版をダウンロード', 'Download for Windows')}
      </a>
    );
  if (PC_OS === 'mac' || PC_OS === 'linux')
    return (
      <a className={`${cls} gp-dl`} href={GAME_RELEASES_URL} target="_blank" rel="noreferrer">
        {Icon.download(16)}
        {PC_OS === 'mac' ? tr('macOS 版（リリースから）', 'Get the macOS build') : tr('Linux 版（リリースから）', 'Get the Linux build')}
      </a>
    );
  return null;
}

function MoreLink({ cls }: { cls: string }) {
  return (
    <a className={cls} href={gameSiteUrl()} target="_blank" rel="noreferrer">
      {tr('くわしく', 'Learn more')}
      {Icon.external(13)}
    </a>
  );
}

/** ホームのカード。tablet は iPad の画面、phone は iPhone の画面（どちらも PC の OS ならダウンロードも出す） */
export function GamePromoCard({ tablet = false, phone = false }: { tablet?: boolean; phone?: boolean }) {
  const [folded, setFolded] = useState(loadFolded);
  const fold = (v: boolean) => {
    setFolded(v);
    saveFolded(v);
  };
  const btn = tablet || phone ? 't-btn' : 'btn';
  const label = tr('DTXManiaST（作者のドラムのゲーム）', 'DTXManiaST (the author’s drum game)');

  // スマホ：写真の小さい 1 枚と名前・一言。押すとゲームの紹介サイト（たたまない）
  if (phone)
    return (
      <a className="gp gp-phone" href={gameSiteUrl()} target="_blank" rel="noreferrer" aria-label={label}>
        <Shot caption={false} />
        <span className="gp-phone-text">
          <span className="gp-eyebrow">{tr('作った譜面で遊ぶ', 'Play your charts')}</span>
          <GameName />
          <span className="lbl">{tr('作者が作っている、PC のドラムのゲーム兼練習ソフト（無料・ベータ版）', 'The author’s drum game and practice app for PC (free, beta)')}</span>
        </span>
        <span className="gp-chev">{Icon.chevronRight(18)}</span>
      </a>
    );

  if (folded)
    return (
      <section className={`gp gp-folded ${tablet ? 't' : ''}`} aria-label={label}>
        <span className="gp-fold-i">{Icon.drum(tablet ? 20 : 16)}</span>
        <GameName />
        <span className="lbl ellipsis">{tr('作った譜面で遊べる、作者のドラムのゲーム（無料・ベータ版）', 'Play your charts in the author’s drum game (free, beta)')}</span>
        <span className="grow" />
        <MoreLink cls={`${btn} ${tablet ? '' : 'small'} ghost`} />
        <button className={`${btn} ${tablet ? 'icon' : 'small'} ghost`} onClick={() => fold(false)} title={tr('ひらく', 'Expand')} aria-label={tr('ひらく', 'Expand')}>
          {Icon.chevronDown(tablet ? 20 : 14)}
        </button>
      </section>
    );

  return (
    <section className={`gp ${tablet ? 't' : ''}`} aria-label={label}>
      <Shot />
      <div className="gp-main">
        <div className="gp-h">
          <span className="gp-ttl">
            <span className="gp-eyebrow">{tr('作った譜面で遊ぶ', 'Play your charts')}</span>
            <GameName />
          </span>
          <span className="gp-pill">{tr('無料', 'Free')}</span>
          <span className="gp-pill">{tr('ベータ版', 'Beta')}</span>
          <span className="grow" />
          <button className={`${btn} ${tablet ? 'icon' : 'small'} ghost gp-fold`} onClick={() => fold(true)} title={tr('たたむ（1 行にする）', 'Collapse to one line')} aria-label={tr('たたむ', 'Collapse')}>
            {Icon.chevronUp(tablet ? 20 : 14)}
          </button>
        </div>
        <p className="gp-lead">
          {tr(
            'DTX 譜面で遊べる、ドラム専用の無料のゲーム兼練習ソフトです。このエディタの作者が作っていて、ここで保存した曲のフォルダが、そのまま遊べます。',
            'A free, drums-only game and practice app for DTX charts, made by the author of this editor. Song folders you save here play there as they are.',
          )}
        </p>
        <ul className="gp-feats">
          <li>
            {Icon.midi(15)}
            <span>{tr('電子ドラムを USB-MIDI でつないで叩けます。ハイハットの開き具合・リム・強さも読み取ります', 'Plug in your e-drums by USB-MIDI. Hi-hat openness, rim shots and velocity are read')}</span>
          </li>
          <li>
            {Icon.loop(15)}
            <span>{tr('苦手な小節をくり返して、70 → 100% と速さを上げながら練習できます', 'Loop the bars you miss and climb from 70% to 100% speed')}</span>
          </li>
          <li>
            {Icon.chart(15)}
            <span>{tr('叩いた音をすべて記録して、苦手な所と叩き方のくせを見せます', 'Every note you play is recorded to show your weak spots and timing habits')}</span>
          </li>
        </ul>
        <div className="gp-actions">
          <DownloadButton cls={`${btn} primary`} />
          <MoreLink cls={`${btn} ghost`} />
          {PC_OS === 'windows' ? (
            <a className="gp-sub" href={GAME_RELEASES_URL} target="_blank" rel="noreferrer" title={tr('macOS 版と Linux 版は、今のところ自動テストで確かめているだけです', 'The macOS and Linux builds have only been checked by automated tests so far')}>
              {tr('macOS・Linux 版も', 'macOS and Linux too')}
            </a>
          ) : PC_OS === null ? (
            <span className="lbl">{tr('PC（Windows・macOS・Linux）で遊ぶゲームです', 'A game for PC (Windows, macOS and Linux)')}</span>
          ) : null}
        </div>
        <p className="gp-fine">
          {tr('DTXMania のファンが個人で作っている、非公式のサイドプロジェクトです。', 'An unofficial side project made by a fan of DTXMania.')}
          {(PC_OS === 'mac' || PC_OS === 'linux') &&
            tr('macOS 版と Linux 版は、今のところ自動テストで確かめているだけです。', ' The macOS and Linux builds have only been checked by automated tests so far.')}
          {PC_OS === 'windows' &&
            tr(
              'インストーラーにはまだ署名が無いので、Windows に止められたら「詳細情報」→「実行」で始まります。',
              ' The installer isn’t code-signed yet, so if Windows stops it, choose More info, then Run anyway.',
            )}
        </p>
      </div>
    </section>
  );
}
