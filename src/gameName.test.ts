import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseAst } from 'rolldown/parseAst';
import { describe, expect, it } from 'vitest';

// ゲームの名前は「DTXMania」と書く（2026-11-13 楯さん「NX って呼んでるとこ、DTXMania って呼んで欲しい」）。
// 画面に出る文（src の文字列・テンプレート・JSX の文字。AI へのプロンプトも）と、README（英語・日本語）・説明書・README の図・ページの説明に
// 「NX」「DTXManiaNX」が無いかを npm test のたびに調べる。コードの名前（nxlib・NxPreview など）とコメントは見ない。
// 楯さんのゲームは DTXManiaST（https://github.com/check5004/DTXManiaST）と、この綴りで書く（2026-12-03 楯さん）。
// 2026-12-01 に前の名前（DTX・mania・NXT）から改名した。前の名前は NX を含むので、NX の見張りが止める。
// DTXMania の作者への敬意から、ほかのソフトと比べる書き方（上位互換・置き換え・比べっこに読める言い方）をしない（2026-12-03 楯さん）。
// このエディタと DTXManiaST は、非公式のファンの作品と書く。見張るのは比べっこに読める決まった言い方だけ（「〜ではなく」のような広い言い方は人が見る）。
// 見る所は、画面に出る文と、README・説明書・README の図・ページの説明・public の HTML（紹介ページ・プライバシーポリシーなど）。HTML のコメントは見ない。

const root = fileURLToPath(new URL('..', import.meta.url));

/** 「NX」とだけ書いた所（ONNX・NX_FILTERS・save-nx は除く）と「DTXManiaNX」（楯さんのゲームの前の名前も） */
const callsItNx = (text: string) => /(?<![A-Za-z0-9_])NX(?![A-Za-z0-9_])/.test(text) || /DTX\s*Mania\s*NX/i.test(text);

/** 楯さんのゲームの名前（リポジトリの名前と同じ綴り） */
const GAME = 'DTXManiaST';
/** 楯さんのゲームの紹介サイトのアドレス（ホスト名なので小文字。書き違いとは見ない） */
const GAME_SITE_HOST = /\bdtxmaniast\.tates\.app\b/g;
/** 楯さんのゲームの名前の書き違い（DTXmaniaST・dtxmaniast・DTXMania ST など）。「DTXMania style」のような語と、
 *  README の見出しへのリンク（GitHub が小文字にする #play-your-charts-in-dtxmaniast など）と、紹介サイトのアドレスは見ない */
const misspellsGame = (text: string) =>
  [...text.replace(/(?:href="|\]\()#[^"')\s]*/g, '').replace(GAME_SITE_HOST, '').matchAll(/DTX\s*Mania\s*ST(?![A-Za-z0-9_])/gi)].some((m) => m[0] !== GAME);

/** ほかのソフトと比べる書き方（上位互換・置き換え・比べっこに読める言い方）。2026-12-03 楯さん「DTXMania の開発者への敬意を保つ」 */
const COMPARISONS: RegExp[] = [
  /ゼロから/,
  /上位互換/,
  /(?:公平|正確)な判定/,
  /DTXMania\S*\s?の?(?:置き換え|代わり|後継)/,
  /\bfrom scratch\b/i,
  /\b(?:fair|accurate)\s+(?:timing|judge?ments?)\b/i,
  /\b(?:replace(?:s|ment)?(?:\s+for)?|instead of|successor (?:to|of)|superior to|better than)\s+DTXMania/i,
];
const comparesWithOthers = (text: string) => COMPARISONS.some((re) => re.test(text));

/** 見張る物：NX と呼んでいるか、楯さんのゲームの名前を書き違えているか */
type Check = { test: (text: string) => boolean; quick: RegExp };
const NX: Check = { test: callsItNx, quick: /NX/i };
const GAME_NAME: Check = { test: misspellsGame, quick: /Mania\s*ST/i };
const RESPECT: Check = { test: comparesWithOthers, quick: /ゼロ|上位|判定|DTXMania|scratch|timing|judg/i };

function sources(dir: string, out: string[] = []): string[] {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) sources(p, out);
    else if (/\.tsx?$/.test(e.name) && !/\.(test|d)\.ts$/.test(e.name)) out.push(p);
  }
  return out;
}

/** src の文字列・テンプレート・JSX の文字のうち、check に当たる物（ファイル:行: 文） */
function inSources(check: Check): string[] {
  const found: string[] = [];
  for (const file of sources(join(root, 'src'))) {
    const src = readFileSync(file, 'utf8');
    if (!check.quick.test(src)) continue;
    const lineOf = (pos: number) => src.slice(0, pos).split('\n').length;
    const visit = (node: unknown): void => {
      if (!node || typeof node !== 'object') return;
      if (Array.isArray(node)) return node.forEach(visit);
      const n = node as { type?: string; value?: unknown; start?: number };
      const text =
        n.type === 'Literal' && typeof n.value === 'string'
          ? n.value
          : n.type === 'TemplateElement'
            ? ((n.value as { cooked?: string; raw: string }).cooked ?? (n.value as { raw: string }).raw)
            : n.type === 'JSXText'
              ? String(n.value)
              : null;
      if (text !== null && check.test(text)) found.push(`${relative(root, file)}:${lineOf(n.start ?? 0)}: ${text.trim().slice(0, 80)}`);
      for (const v of Object.values(node)) if (v && typeof v === 'object') visit(v);
    };
    visit(parseAst(src, { lang: file.endsWith('.tsx') ? 'tsx' : 'ts' }));
  }
  return found;
}

/** public の中の HTML（紹介ページ・プライバシーポリシー・利用規約・YouTube の窓） */
function publicPages(dir = 'public', out: string[] = []): string[] {
  for (const e of readdirSync(join(root, dir), { withFileTypes: true })) {
    const p = `${dir}/${e.name}`;
    if (e.isDirectory()) publicPages(p, out);
    else if (e.name.endsWith('.html')) out.push(p);
  }
  return out;
}

/** README・説明書・README の図・ページの説明・public の HTML。ファイルの一覧は試験でも確かめる */
function docFiles(): string[] {
  return [
    ...readdirSync(root).filter((f) => /^README(\.[a-z]{2})?\.md$/.test(f)),
    'index.html',
    'bench.html',
    'package.json',
    'public/manifest.webmanifest',
    ...publicPages(),
    ...readdirSync(join(root, 'docs')).filter((f) => f.endsWith('.md')).map((f) => `docs/${f}`),
    ...readdirSync(join(root, 'docs/readme')).filter((f) => f.endsWith('.svg')).map((f) => `docs/readme/${f}`),
  ];
}

/** HTML のコメント（<!-- … -->）を消す。行の番号が変わらないよう、改行だけ残す */
const withoutComments = (text: string) => text.replace(/<!--[\s\S]*?-->/g, (c) => c.replace(/[^\n]/g, ''));

/** README（README.md・README.ja.md）・説明書（docs/*.md）・README の図・ページの説明・public の HTML の、check に当たる行 */
function inDocs(check: Check): string[] {
  return docFiles().flatMap((f) =>
    withoutComments(readFileSync(join(root, f), 'utf8'))
      .split('\n')
      .flatMap((l, i) => (check.test(l) ? [`${f}:${i + 1}: ${l.trim().slice(0, 80)}`] : [])),
  );
}

describe('ゲームの名前は DTXMania（NX と書かない）', () => {
  const hint = '（ゲームは「DTXMania」と書きます。NX・DTXManiaNX と書かない。README の図は scripts/readme/make-svgs.mjs で作り直す）';

  it('画面に出る文に NX が無い', () => {
    const found = inSources(NX).join('\n');
    expect(found, `\n${found}\n${hint}`).toBe('');
  });

  it('README・説明書・README の図・ページの説明に NX が無い', () => {
    const found = inDocs(NX).join('\n');
    expect(found, `\n${found}\n${hint}`).toBe('');
  });

  it('見つけ方：NX だけの所と DTXManiaNX は見つけ、ONNX やコードの名前は見ない', () => {
    expect(['NX風プレビュー', 'NX で遊ぶ', 'NX-style preview', 'Shift_JIS (NX)', 'DTXManiaNX.exe', 'DTXmania NX'].map(callsItNx)).toEqual([true, true, true, true, true, true]);
    expect(['DTXMania風プレビュー', 'ONNX Runtime', 'NX_FILTERS', 'NxPreview', 'save-nx.svg', 'src/nxlib/'].map(callsItNx)).toEqual([false, false, false, false, false, false]);
  });

  it('見つけ方：楯さんのゲームの前の名前は NX として見つけ、DTXManiaST は通す', () => {
    expect(['DTXmaniaNXT', '[DTXmaniaNXT](https://github.com/check5004/DTXmaniaNXT)', 'DTXManiaNXT', 'github.com/check5004/dtxmanianxt'].map(callsItNx)).toEqual([true, true, true, true]);
    expect(['DTXManiaST', '[DTXManiaST](https://github.com/check5004/DTXManiaST)', 'DTXManiaST-Setup.exe'].map(callsItNx)).toEqual([false, false, false]);
  });
});

describe('楯さんのゲームは DTXManiaST と書く（2026-12-03 楯さん）', () => {
  const hint = '（楯さんのゲームは「DTXManiaST」と、この綴りで書きます。リンクは https://github.com/check5004/DTXManiaST）';

  it('画面に出る文で、名前を書き違えていない', () => {
    const found = inSources(GAME_NAME).join('\n');
    expect(found, `\n${found}\n${hint}`).toBe('');
  });

  it('README・説明書・README の図・ページの説明で、名前を書き違えていない', () => {
    const found = inDocs(GAME_NAME).join('\n');
    expect(found, `\n${found}\n${hint}`).toBe('');
  });

  it('見つけ方：紹介サイトのアドレス（dtxmaniast.tates.app、ホスト名なので小文字）は書き違いと見ない', () => {
    expect(['https://dtxmaniast.tates.app/', '[DTXManiaST](https://dtxmaniast.tates.app/ja/)', '<a href="https://dtxmaniast.tates.app/">DTXManiaST</a>'].map(misspellsGame)).toEqual([false, false, false]);
    expect(['dtxmaniast.example.com', '[dtxmaniast](https://dtxmaniast.tates.app/)', 'https://dtxmaniast.tates.app/ の dtxmaniast'].map(misspellsGame)).toEqual([true, true, true]);
  });

  it('見つけ方：DTXManiaST は通し、ほかの綴りは見つけ、DTXMania style などの語は見ない', () => {
    expect(['DTXManiaST', '[DTXManiaST](https://github.com/check5004/DTXManiaST/releases/latest)', 'DTXManiaST-Setup.exe', 'DTXManiaST で遊ぶ'].map(misspellsGame)).toEqual([false, false, false, false]);
    expect(['DTXmaniaST', 'dtxmaniast', 'DTXMania ST', 'DTXMANIAST', 'github.com/check5004/dtxmaniast'].map(misspellsGame)).toEqual([true, true, true, true, true]);
    expect(['DTXMania style', 'DTXMania風', 'DTXMania stores', 'DTXMania Studio'].map(misspellsGame)).toEqual([false, false, false, false]);
    expect(['<a href="#play-your-charts-in-dtxmaniast">DTXManiaST</a>', '[DTXManiaST](#dtxmaniast作った譜面で遊ぶ)', '<a href="#x">dtxmaniast</a>'].map(misspellsGame)).toEqual([false, false, true]);
  });
});

describe('DTXMania の作者への敬意：ほかのソフトと比べる書き方をしない（2026-12-03 楯さん）', () => {
  const hint = '（上位互換・置き換え・比べっこに読める書き方をせず、非公式のファンの作品と書きます。CLAUDE.md の「DTXMania の作者への敬意」）';

  it('画面に出る文に、ほかのソフトと比べる書き方が無い', () => {
    const found = inSources(RESPECT).join('\n');
    expect(found, `\n${found}\n${hint}`).toBe('');
  });

  it('README・説明書・README の図・ページの説明・紹介ページに、ほかのソフトと比べる書き方が無い', () => {
    const found = inDocs(RESPECT).join('\n');
    expect(found, `\n${found}\n${hint}`).toBe('');
  });

  it('見る所に、紹介ページ（英語・日本語）とプライバシーポリシー・利用規約が入っている', () => {
    expect(docFiles()).toEqual(expect.arrayContaining(['public/about/index.html', 'public/ja/about/index.html', 'public/privacy.html', 'public/terms.html', 'index.html']));
  });

  it('見つけ方：比べっこに読める言い方は見つけ、ふつうの言い方は見ない', () => {
    expect(
      [
        'Rust でゼロから書いています',
        'DTXMania の上位互換',
        '公平な判定',
        '正確な判定で遊べる',
        'DTXMania の置き換えに',
        'DTXManiaの代わりに',
        'written from scratch in Rust',
        'Fair timing',
        'accurate judgement',
        'a replacement for DTXMania',
        'instead of DTXMania',
        'better than DTXMania',
      ].map(comparesWithOthers),
    ).toEqual(Array(12).fill(true));
    expect(
      [
        'DTX 譜面で遊べる、ドラム専用の無料のゲーム兼練習ソフト',
        'DTXMania のファンが個人で作っている、非公式のサイドプロジェクトです',
        'An unofficial side project made by a fan of DTXMania',
        'チップを置き換える',
        'DTXMania の曲のフォルダの代わりに Drive を使う',
        '判定ラインまでの時間',
        'Timing offset',
      ].map(comparesWithOthers),
    ).toEqual(Array(7).fill(false));
    expect(withoutComments('a\n<!-- ゼロから\n上位互換 -->\nb')).toBe('a\n\n\nb');
  });
});
