// アプリに入れるデモ曲（ホームの「デモ曲で試す」）を作る：public/demo/neon-skyline.zip と、カードの絵 neon-skyline.webp。
// 使い方: node scripts/make-demo-zip.mjs
// - 曲は README の写真と同じオリジナルの「Neon Skyline」（scripts/readme/demo-song.mjs）。.readme-demo/ に無ければ、先に両方の言語で作る
// - 音と譜面はどの言語も同じなので ZIP は 1 つ。セクションとステムの名前を書いた作業ファイルだけ、英語（mstr.dtxe.json）と
//   日本語（mstr.dtxe.ja.json）を入れ、開くときに画面の言語の方を使う（src/app/demoSong.ts）
// - 作り直したら、画面に出す大きさ（src/app/demoSong.ts の DEMO_MB）も合わせる（npm test の src/app/demoSong.test.ts が見張る）
// ffmpeg（demo-song.mjs は Playwright も）が要る。
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { zipSync } from 'fflate';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const NAME = 'Neon Skyline';
const WORK = 'mstr.dtxe.json';
const dirOf = (lang) => path.join(root, '.readme-demo', lang, NAME);

for (const lang of ['en', 'ja']) {
  if (existsSync(path.join(dirOf(lang), WORK))) continue;
  console.log(`デモ曲を作っています（${lang}）…`);
  execFileSync(process.execPath, [path.join(root, 'scripts/readme/demo-song.mjs')], { stdio: 'inherit', env: { ...process.env, README_LANG: lang } });
}

const filesIn = (dir, base = '') =>
  readdirSync(path.join(dir, base), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? filesIn(dir, `${base}${e.name}/`) : [`${base}${e.name}`]));

const en = dirOf('en');
const ja = dirOf('ja');
const list = filesIn(en).sort();
// 言語で変わってよいのは作業ファイルだけ（音は作るたびに ogg の通し番号が変わるので、譜面と set.def を比べる）
for (const f of list.filter((x) => /\.(dtx|def)$/.test(x)))
  if (!readFileSync(path.join(en, f)).equals(readFileSync(path.join(ja, f)))) throw new Error(`${f} が言語で違います。.readme-demo/ を消して作り直してください`);

/** 文字のファイルだけ縮める（音と画像は、もう縮めてある） */
const entry = (file) => [new Uint8Array(readFileSync(file)), { level: /\.(dtx|def|json)$/.test(file) ? 9 : 0, mtime: '2026-12-24T00:00:00' }];
const zip = {};
for (const f of list) {
  zip[`${NAME}/${f}`] = entry(path.join(en, f));
  if (f === WORK) zip[`${NAME}/${WORK.replace(/\.json$/, '.ja.json')}`] = entry(path.join(ja, f));
}
const out = path.join(root, 'public/demo');
mkdirSync(out, { recursive: true });
const bytes = zipSync(zip);
writeFileSync(path.join(out, 'neon-skyline.zip'), bytes);
execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', path.join(en, 'jacket.png'), '-vf', 'scale=320:320:flags=lanczos', '-c:v', 'libwebp', '-quality', '82', path.join(out, 'neon-skyline.webp')]);
console.log(`public/demo/neon-skyline.zip  ${(bytes.length / 1e6).toFixed(2)} MB（${Object.keys(zip).length} 個）`);
