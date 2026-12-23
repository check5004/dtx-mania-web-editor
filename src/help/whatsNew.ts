// この版で増えたこと（ヘルプ ›「この版で増えたこと」と、更新のあとに一度だけ出す知らせ）。
// - 使う人が気づける物だけを、1 つの版に 3 つまで。直しただけの版は書かない（知らせも出ない）
// - 版を上げるときに、いちばん上に足す（package.json の版と同じ番号で。src/help/whatsNew.test.ts が見張る）
import { tr } from '../i18n';
import { useDevice } from '../store/device';

/** 知らせの行から行ける所 */
export type NewsGo = 'keys' | 'demo' | 'report' | 'steps';

export interface NewsItem {
  text: string;
  sub?: string;
  go?: NewsGo;
  /** PC だけの物（iPad・iPhone の画面には出さない） */
  pc?: true;
}

export interface News {
  v: string;
  /** 出した日（YYYY-MM-DD） */
  date: string;
  items: NewsItem[];
}

/** 版ごとの「増えたこと」（新しい順。touch：iPad・iPhone の画面） */
export function whatsNew(touch = useDevice.getState().tablet): News[] {
  const all: News[] = [
    {
      v: '0.74.0',
      date: '2026-12-24',
      items: [
        { text: tr('デモ曲ですぐに試せる', 'Try it right away with a demo song'), sub: tr('4 つの難易度・ステム入りの曲をホームから開けます', 'Open a song with 4 difficulties and stems from the home screen'), go: 'demo' },
        { text: tr('難易度を「＋」で足せる', 'Add a difficulty with “+”'), sub: tr('空・写し・AI から。DTXMania の選曲にも出ます', 'Start empty, from a copy or with AI. DTXMania lists it too') },
        { text: tr('ブラウザの「戻る」で前の画面へ', 'The browser’s Back button works'), sub: tr('設定などのページから譜面へ、曲から一覧へ', 'From settings back to the chart, from a song back to its list') },
      ],
    },
    {
      v: '0.73.0',
      date: '2026-12-23',
      items: [
        { text: tr('曲フォルダを落として開ける', 'Drop a song folder to open it'), sub: tr('ホームでもエディタでも、どこに落としても', 'Anywhere on the home screen or in the editor'), pc: true },
        { text: tr('曲を ZIP に書き出せる', 'Export a song as a ZIP'), sub: tr('PC の曲フォルダの曲。ファイル › ZIP に書き出す…', 'For songs in a folder on your PC. File › Export as ZIP…'), pc: true },
        { text: tr('更新しても、開いていた所に戻る', 'Updates bring you back where you were'), sub: tr('曲・難易度・位置と、保存していない続きも', 'Same song, difficulty and position, with your unsaved changes') },
      ],
    },
    {
      v: '0.71.0',
      date: '2026-12-08',
      items: [{ text: tr('ライドのベルを決められる', 'Choose the ride bell'), sub: tr('曲情報の DTXManiaST の欄で', 'In Song info, under DTXManiaST') }],
    },
    {
      v: '0.70.0',
      date: '2026-12-07',
      items: [{ text: tr('シンバルのチョークを置ける', 'Cymbal chokes'), sub: tr('左右のシンバルとライドの列で Shift+クリック', 'Shift+Click on the cymbal and ride lanes'), pc: true }],
    },
    {
      v: '0.66.0',
      date: '2026-12-03',
      items: [{ text: tr('データの書き出し・読み込み', 'Back up and restore your data'), sub: tr('設定・曲・音源をほかのブラウザへ移せます', 'Move settings, songs and sounds to another browser') }],
    },
    {
      v: '0.63.0',
      date: '2026-12-03',
      items: [{ text: tr('参照映像を大きく出せる', 'Bigger reference video'), sub: touch ? tr('動画の上の「大きく」から', 'Tap “Enlarge” above the video') : tr('Y キー、または動画の上の「大きく」', 'Press Y, or “Enlarge” above the video') }],
    },
    {
      v: '0.62.0',
      date: '2026-11-30',
      items: [{ text: tr('このアプリで曲を消せる', 'Delete songs from this app'), sub: touch ? tr('☰ のファイルから', 'From File in the ☰ menu') : tr('DTXMania の曲の一覧とファイルメニューから', 'From the DTXMania song list and the File menu') }],
    },
  ];
  return all.map((n) => (touch ? { ...n, items: n.items.filter((i) => !i.pc) } : n)).filter((n) => n.items.length > 0);
}

/** 版の番号を比べる（a が新しければ正） */
export function cmpVer(a: string, b: string): number {
  const x = a.split('.').map(Number);
  const y = b.split('.').map(Number);
  for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) - (y[i] || 0);
  return 0;
}
