// ホームのいちばん下に目立たせずに置く、紹介ページ・説明書（README）と GitHub のリンク、楯さんのゲーム DTXManiaST、データの書き出し・読み込み、プライバシーポリシー・利用規約、いまの版。PC・タブレット・スマホで同じ物を出す。
// 紹介ページ（public/about/・public/ja/about/）は JS 無しで読める検索向けのページで、画面の言語の方を開く。
// README は使う人向けの入口（図と画面写真）で、すべての機能の説明 docs/manual.md へもそこから行ける。README は英語（README.md）と日本語（README.ja.md）で、画面の言語の方を開く
// プライバシーポリシー・利用規約は public/privacy.html・public/terms.html（日本語と English の 1 枚ずつ）。Google の OAuth 同意画面に同じ URL を書いていて、
// Google はアプリのホームからリンクしていることを求めるので、ここから外さない（docs/drive.md の「Google Cloud の設定」）
import { getLang, tr } from '../i18n';
import { APP_VERSION } from '../store/pwa';
import { openBackupDialog } from './BackupSettings';
import { Icon } from './icons';

/** このアプリのリポジトリ */
export const REPO_URL = 'https://github.com/check5004/dtx-mania-web-editor';
/** 説明書（README を GitHub で開く。日本語の画面は日本語の README、英語の画面は英語の README） */
export function manualUrl(): string {
  return `${REPO_URL}/blob/main/${getLang() === 'ja' ? 'README.ja.md' : 'README.md'}`;
}

/** 紹介ページ（JS 無しで読める。今の言語で開く） */
export function aboutUrl(): string {
  return `${import.meta.env.BASE_URL}${getLang() === 'ja' ? 'ja/about/' : 'about/'}`;
}

/** 楯さんが作っているドラムのゲーム DTXManiaST のリポジトリ（DTX の譜面で遊べる。2026-12-01 に前の名前から改名）。綴りは src/gameName.test.ts が見張る。
 *  ダウンロードはここのリリースから、案内は紹介サイト（gameSiteUrl） */
export const GAME_URL = 'https://github.com/check5004/DTXManiaST';
/** DTXManiaST の紹介サイト（今の言語の方。英語 https://dtxmaniast.tates.app/、日本語 https://dtxmaniast.tates.app/ja/） */
export const GAME_SITE = 'https://dtxmaniast.tates.app/';
export function gameSiteUrl(): string {
  return getLang() === 'ja' ? `${GAME_SITE}ja/` : GAME_SITE;
}

/** プライバシーポリシー（今の言語で開く）。part に 'google' を渡すと「Google のデータの扱い」から */
export function privacyUrl(part?: 'google'): string {
  const l = getLang();
  return `${import.meta.env.BASE_URL}privacy.html?lang=${l}${part ? `#${part}-${l}` : ''}`;
}

/** 利用規約（今の言語で開く） */
export function termsUrl(): string {
  return `${import.meta.env.BASE_URL}terms.html?lang=${getLang()}`;
}

export function HomeLinks() {
  return (
    <footer className="home-links">
      <a href={aboutUrl()} target="_blank" rel="noreferrer" title={tr('このアプリの紹介ページ（できること・画面・使える環境・クレジット）', 'The page about this app (what it does, screens, where it runs, credits)')}>
        {Icon.info(14)}
        {tr('このアプリについて', 'About')}
      </a>
      <a href={manualUrl()} target="_blank" rel="noreferrer" title={tr('説明書（GitHub の README）を開きます', 'Opens the manual (the README on GitHub)')}>
        {Icon.book(15)}
        {tr('説明書', 'Manual')}
      </a>
      <a href={REPO_URL} target="_blank" rel="noreferrer" title={tr('ソースコードと不具合の報告（Issues）', 'Source code and bug reports (Issues)')}>
        {Icon.github(14)}
        GitHub
      </a>
      <a
        href={gameSiteUrl()}
        target="_blank"
        rel="noreferrer"
        title={tr(
          'DTXManiaST：DTX 譜面で遊べる、ドラム専用の無料のゲーム兼練習ソフト。このエディタの作者（DTXMania のファン）が個人で作っている、非公式のサイドプロジェクトです',
          'DTXManiaST: a free, drums-only game and practice app for DTX charts. An unofficial side project made by the author of this editor, a fan of DTXMania',
        )}
      >
        {Icon.drum(14)}
        DTXManiaST
      </a>
      <button
        className="home-links-btn"
        onClick={openBackupDialog}
        title={tr('設定・このブラウザの曲・音源ライブラリを書き出す（ほかのブラウザ・アドレスへ移すとき）と、読み込む', 'Export settings, songs kept in this browser and the sound library (to move to another browser or address), and load them back')}
      >
        {Icon.download(14)}
        {tr('データの書き出し・読み込み', 'Back up and restore')}
      </button>
      <a href={privacyUrl()} target="_blank" rel="noreferrer" title={tr('このアプリがデータをどう扱うか（Google Drive につないだときも）', 'How this app handles your data (including when you connect Google Drive)')}>
        {tr('プライバシーポリシー', 'Privacy Policy')}
      </a>
      <a href={termsUrl()} target="_blank" rel="noreferrer">
        {tr('利用規約', 'Terms of Use')}
      </a>
      <span className="home-links-ver" title={tr('いまの版', 'Current version')}>
        v{APP_VERSION}
      </span>
    </footer>
  );
}
