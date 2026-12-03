// ホームの DTXManiaST のカード（このエディタの作者が作っている、DTX の譜面で遊べるドラムのゲーム兼練習ソフトの紹介。2026-12-03 楯さん「ゲームのほうの宣伝も入れたい」）。
// PC は演奏画面の写真・特長 3 つ・ダウンロードのボタン。たたむと 1 行の帯になり、このブラウザに覚える（帯からひらき直せる）。
// iPad・iPhone では遊べない（PC のゲーム）ので、写真を小さくして「くわしく」だけ。ダウンロードのボタンは PC の OS で出し分ける（src/platform.ts の PC_OS）。
// 書いてよいことはゲームの README（https://github.com/check5004/DTXManiaST）にある物だけ。ゲームの名前は DTXManiaST（src/gameName.test.ts が見張る）。
// 写真は scripts/readme/game-shots.mjs でゲームの README の写真から作る（public/promo/game-play.webp、日本語の画面は game-play.ja.webp）。
import { useState } from 'react';
import { getLang, tr } from '../i18n';
import { PC_OS } from '../platform';
import { GAME_URL } from './HomeLinks';
import { Icon } from './icons';
import './gamePromo.css';

/** ゲームの README（画面の言語の方） */
export function gameReadmeUrl(): string {
  return getLang() === 'ja' ? `${GAME_URL}/blob/main/README.ja.md` : GAME_URL;
}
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

function MoreLink({ cls, short = false }: { cls: string; short?: boolean }) {
  return (
    <a className={cls} href={gameReadmeUrl()} target="_blank" rel="noreferrer">
      {short ? tr('くわしく', 'Learn more') : tr('くわしく（GitHub）', 'Learn more (GitHub)')}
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

  // スマホ：写真の小さい 1 枚と名前・一言。押すとゲームの README（たたまない）
  if (phone)
    return (
      <a className="gp gp-phone" href={gameReadmeUrl()} target="_blank" rel="noreferrer" aria-label={label}>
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
        <MoreLink cls={`${btn} ${tablet ? '' : 'small'} ghost`} short />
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
            'このエディタの作者が作っている、DTX の譜面で遊べるドラムのゲーム兼練習ソフトです。ここで保存した曲のフォルダが、そのまま遊べます。',
            'A drum game and practice app for DTX charts, made by the author of this editor. Song folders you save here play there as they are.',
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
            <a className="gp-sub" href={GAME_RELEASES_URL} target="_blank" rel="noreferrer">
              {tr('macOS・Linux 版も', 'macOS and Linux too')}
            </a>
          ) : PC_OS === null ? (
            <span className="lbl">{tr('PC（Windows・macOS・Linux）で遊ぶゲームです', 'A game for PC (Windows, macOS and Linux)')}</span>
          ) : null}
        </div>
        <p className="gp-fine">
          {tr('DTXMania の流れをくむ非公式のファンメイド作品で、Rust でゼロから書いています。', 'An unofficial fan project in the DTXMania family, written from scratch in Rust.')}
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
