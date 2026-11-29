// アプリと一緒に配る（gh-pages に置く）ライブラリの、著作権の表示とライセンスの一覧を作る。
//   node scripts/third-party-notices.mjs   public/THIRD-PARTY-NOTICES.txt を作り直す
// npm test（src/thirdParty.test.ts）が、今の node_modules から作った物とファイルが同じかを見張る。
// 依存を足した・替えたら、npm install のあとでこれを走らせ、できたファイルもコミットする。
//
// - 載せるのは package-lock.json の、開発用でない（dev でない）パッケージ全部。型だけの物（TYPES_ONLY）はアプリに入らないので外す。
// - 文は各パッケージの LICENSE・LICENCE・COPYING・NOTICE のファイルをそのまま。ファイルの無いパッケージは、
//   package.json の license と NO_FILE の著作権表示から作る。
// - WASM の中に入っていて npm のパッケージにライセンスのファイルが無い物は EMBEDDED に書く（文は scripts/third-party/）。
// - 開発のときだけ使う物（Vite・TypeScript・キットの音を作る spessasynth_core など）は配らないので載せない。
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const root = new URL('..', import.meta.url).pathname;

/** できるファイル（リポジトリの頭から） */
export const OUT = 'public/THIRD-PARTY-NOTICES.txt';

/** 型だけで、アプリには入らないパッケージ */
const TYPES_ONLY = (name) => name.startsWith('@types/') || name === 'csstype' || name === 'undici-types';

/** ライセンスのファイルが入っていないパッケージの著作権表示（文は package.json の license から作る） */
const NO_FILE = {
  'onnxruntime-common': 'Copyright (c) Microsoft Corporation.',
  'onnxruntime-web': 'Copyright (c) Microsoft Corporation.',
  'guid-typescript': 'Copyright (c) nicolas (NicolasDeveloper)',
};

/** WASM の中に入っている物（npm のパッケージにライセンスのファイルが無い） */
const EMBEDDED = [
  {
    name: 'libvorbis',
    license: 'BSD-3-Clause',
    url: 'https://xiph.org/vorbis/',
    where: 'In ogg.wasm of wasm-media-encoders (the Ogg Vorbis encoder) / wasm-media-encoders の ogg.wasm（Ogg Vorbis の書き出し）の中',
    file: 'scripts/third-party/libvorbis-COPYING.txt',
  },
  {
    name: 'libogg',
    license: 'BSD-3-Clause',
    url: 'https://xiph.org/ogg/',
    where: 'In ogg.wasm of wasm-media-encoders (the Ogg Vorbis encoder) / wasm-media-encoders の ogg.wasm（Ogg Vorbis の書き出し）の中',
    file: 'scripts/third-party/libogg-COPYING.txt',
  },
  {
    name: 'Components of ONNX Runtime',
    license: 'various',
    url: 'https://github.com/microsoft/onnxruntime/blob/main/ThirdPartyNotices.txt',
    where: 'In the WASM files of onnxruntime-web (ort-wasm-simd-threaded*.wasm) / onnxruntime-web の WASM の中',
    text:
      'ONNX Runtime includes code from other open-source projects. Their notices are listed in\n' +
      'ONNX Runtime の中に入っているほかのプロジェクトの表示は、次の一覧にあります。\n' +
      'https://github.com/microsoft/onnxruntime/blob/main/ThirdPartyNotices.txt',
  },
];

const MIT = (c) => `MIT License

${c}

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.`;

const ISC = (c) => `ISC License

${c}

Permission to use, copy, modify, and/or distribute this software for any
purpose with or without fee is hereby granted, provided that the above
copyright notice and this permission notice appear in all copies.

THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES
WITH REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF
MERCHANTABILITY AND FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR
ANY SPECIAL, DIRECT, INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES
WHATSOEVER RESULTING FROM LOSS OF USE, DATA OR PROFITS, WHETHER IN AN
ACTION OF CONTRACT, NEGLIGENCE OR OTHER TORTIOUS ACTION, ARISING OUT OF
OR IN CONNECTION WITH THE USE OR PERFORMANCE OF THIS SOFTWARE.`;

const TEMPLATES = { MIT, ISC };

/** 改行をそろえ、行末と前後の空白を落とす */
const tidy = (s) =>
  s
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((l) => l.replace(/\s+$/, ''))
    .join('\n')
    .trim();

/** package.json の repository・homepage から見せる URL */
function urlOf(pkg) {
  const r = typeof pkg.repository === 'string' ? pkg.repository : pkg.repository?.url;
  const u = r ? r.replace(/^git\+/, '').replace(/^git:\/\//, 'https://').replace(/\.git$/, '') : pkg.homepage;
  if (!u) return '';
  return /^[\w-]+\/[\w.-]+$/.test(u) ? `https://github.com/${u}` : u.replace(/^github:/, 'https://github.com/');
}

/** 配るパッケージ（名前の順） */
export function packages(dir = root) {
  const lock = JSON.parse(readFileSync(join(dir, 'package-lock.json'), 'utf8'));
  const seen = new Map();
  for (const [key, entry] of Object.entries(lock.packages ?? {})) {
    if (!key.startsWith('node_modules/') || entry.dev) continue;
    const name = key.slice(key.lastIndexOf('node_modules/') + 'node_modules/'.length);
    if (TYPES_ONLY(name) || seen.has(name)) continue;
    seen.set(name, join(dir, key));
  }
  return [...seen.entries()].sort(([a], [b]) => a.localeCompare(b, 'en')).map(([name, path]) => ({ name, path }));
}

/** パッケージのライセンスの文（ファイルが無ければ作る） */
function licenseText(name, path, pkg) {
  const files = readdirSync(path)
    .filter((f) => /^(licen[cs]e|copying|notice)([.-].*)?$/i.test(f))
    .sort((a, b) => a.localeCompare(b, 'en'));
  if (files.length) return files.map((f) => tidy(readFileSync(join(path, f), 'utf8'))).join('\n\n');
  const make = TEMPLATES[pkg.license];
  const c = NO_FILE[name];
  if (!make || !c) throw new Error(`${name} にライセンスのファイルがありません。scripts/third-party-notices.mjs の NO_FILE に著作権表示を足してください`);
  return make(c);
}

/** public/THIRD-PARTY-NOTICES.txt の中身 */
export function buildNotices(dir = root) {
  const items = packages(dir).map(({ name, path }) => {
    if (!existsSync(join(path, 'package.json'))) throw new Error(`${name} が node_modules にありません（npm install してから走らせてください）`);
    const pkg = JSON.parse(readFileSync(join(path, 'package.json'), 'utf8'));
    return { name, license: String(pkg.license ?? 'see below'), url: urlOf(pkg), where: '', text: licenseText(name, path, pkg) };
  });
  for (const e of EMBEDDED) items.push({ name: e.name, license: e.license, url: e.url, where: e.where, text: e.text ?? tidy(readFileSync(join(dir, e.file), 'utf8')) });

  const rule = '-'.repeat(80);
  const head = [
    'DTX Web Editor - サードパーティーのライセンス / Third-party notices',
    '='.repeat(68),
    '',
    'このアプリ（https://check5004.github.io/dtx-mania-web-editor/）と一緒に配っているライブラリの、著作権の表示とライセンスです。',
    'These are the copyright notices and licenses of the libraries distributed with this app.',
    '',
    'DTX Web Editor 自身は MIT ライセンスです（https://github.com/check5004/dtx-mania-web-editor/blob/main/LICENSE）。',
    'AI のモデルと標準キットの音のライセンスは、README の「クレジットと権利」と kits/CREDITS.txt にあります。',
    'DTX Web Editor itself is under the MIT License (https://github.com/check5004/dtx-mania-web-editor/blob/main/LICENSE).',
    'For the AI models and the built-in kit sounds, see "Credits and rights" in the README and kits/CREDITS.txt.',
    '',
    '画面の文字（IBM Plex Sans JP・JetBrains Mono、SIL Open Font License 1.1）は Google Fonts から読み込んでいて、ここには入れていません。',
    'The fonts (IBM Plex Sans JP and JetBrains Mono, SIL Open Font License 1.1) are loaded from Google Fonts and are not distributed here.',
    '',
    'このファイルは scripts/third-party-notices.mjs で作っています。 / Generated by scripts/third-party-notices.mjs.',
    '',
    '',
    '一覧 / Contents',
    '---------------',
    ...items.map((it) => `${it.name} (${it.license})`),
  ];
  const body = items.flatMap((it) => ['', '', rule, `${it.name} (${it.license})`, ...(it.url ? [it.url] : []), ...(it.where ? [it.where] : []), rule, '', it.text]);
  return [...head, ...body].join('\n') + '\n';
}

if (process.argv[1] && new URL(import.meta.url).pathname === process.argv[1]) {
  const text = buildNotices();
  writeFileSync(join(root, OUT), text);
  console.log(`${OUT}: ${packages().length} packages + ${EMBEDDED.length} embedded, ${(Buffer.byteLength(text) / 1024).toFixed(1)} KB`);
}
