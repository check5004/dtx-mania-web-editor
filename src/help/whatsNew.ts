// この版で増えたこと（ヘルプ ›「この版で増えたこと」と、更新のあとに一度だけ出す知らせ）。
// - 使う人が気づける物だけを、1 つの版に 3 つまで。直しただけの版は書かない（空なら知らせも出ない）
// - 版を上げるときに、いちばん上に足す（package.json の版と同じ番号で。src/help/whatsNew.test.ts が見張る）
import { tr } from '../i18n';

/** 知らせの行から行ける所 */
export type NewsGo = 'keys' | 'demo' | 'report' | 'steps';

export interface NewsItem {
  text: string;
  sub?: string;
  go?: NewsGo;
}

export interface News {
  v: string;
  /** 出した日（YYYY-MM-DD） */
  date: string;
  items: NewsItem[];
}

export function whatsNew(): News[] {
  return [
    {
      v: '0.73.0',
      date: '2026-12-24',
      items: [
        { text: tr('デモ曲ですぐに試せる', 'Try it right away with a demo song'), sub: tr('4 つの難易度・ステム入りの曲をホームから開けます', 'Open a song with 4 difficulties and stems from the home screen'), go: 'demo' },
        { text: tr('難易度を「＋」で足せる', 'Add a difficulty with “+”'), sub: tr('空・写し・AI から作り、DTXMania の難易度の一覧にも載せます', 'Start empty, from a copy or with AI; it is listed for DTXMania too') },
        { text: tr('ブラウザの「戻る」で前の画面へ', 'The browser’s Back button works'), sub: tr('設定・ステムなどのページから譜面へ、一覧から開いた曲は一覧へ', 'From settings and stems back to the chart, and from a song back to its list') },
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
      items: [{ text: tr('シンバルのチョークを置ける', 'Cymbal chokes'), sub: tr('左右のシンバルとライドの列で Shift+クリック', 'Shift+Click on the cymbal and ride lanes') }],
    },
    {
      v: '0.66.0',
      date: '2026-12-03',
      items: [{ text: tr('データの書き出し・読み込み', 'Back up and restore your data'), sub: tr('設定・曲・音源をほかのブラウザへ移せます', 'Move settings, songs and sounds to another browser') }],
    },
    {
      v: '0.63.0',
      date: '2026-12-03',
      items: [{ text: tr('参照映像を大きく出せる', 'Bigger reference video'), sub: tr('Y キー、または動画の上の「大きく」', 'Press Y, or “Enlarge” above the video') }],
    },
    {
      v: '0.62.0',
      date: '2026-11-30',
      items: [{ text: tr('このアプリで曲を消せる', 'Delete songs from this app'), sub: tr('DTXMania の曲の一覧とファイルメニューから', 'From the DTXMania song list and the File menu') }],
    },
  ];
}

/** 版の番号を比べる（a が新しければ正） */
export function cmpVer(a: string, b: string): number {
  const x = a.split('.').map(Number);
  const y = b.split('.').map(Number);
  for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) - (y[i] || 0);
  return 0;
}
