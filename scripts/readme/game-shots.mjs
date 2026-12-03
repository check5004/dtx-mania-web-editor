// DTXManiaST（このエディタの作者が作っているドラムのゲーム）の画面写真を、ゲームのリポジトリの README の写真から作る。
// 使い方: node scripts/readme/game-shots.mjs [DTXManiaST のリポジトリのフォルダ]
//   フォルダを渡さなければ .readme-demo/dtxmaniast に浅く取ってくる（git が要る）。作るのに ffmpeg（libwebp）が要る。
// 作る物（英語の画面と日本語の画面。日本語は名前に .ja が付く）:
//   public/promo/game-play.webp・game-play.ja.webp … ホームの DTXManiaST のカード（src/ui/GamePromo.tsx）の写真。演奏画面の 1 枚（800×450）
//   docs/readme/game/play.webp・play.ja.webp       … README（英語・日本語）の DTXManiaST の節の、動く演奏画面（6 秒をくり返す）
// 元は DTXManiaST の docs/readme/shots/play.gif（英語の README）と play.ja.gif（日本語の README。判定のずれの目盛りが「早・遅」）。
// 曲「Neon Skyline」はこのエディタの README のデモ曲で、ゲームの README も同じ曲で撮っている。ゲームの絵は CC BY 4.0（表記は DTXManiaST）。
// 写真に「NX」の文字が無いことを目で確かめる。
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const REPO = 'https://github.com/check5004/DTXManiaST';

let game = process.argv[2];
if (!game) {
  game = path.join(root, '.readme-demo/dtxmaniast');
  if (!existsSync(path.join(game, '.git'))) {
    mkdirSync(path.dirname(game), { recursive: true });
    execFileSync('git', ['clone', '--depth', '1', '--filter=blob:none', '--no-checkout', REPO, game], { stdio: 'inherit' });
  } else {
    execFileSync('git', ['-C', game, 'fetch', '--depth', '1', 'origin', 'main'], { stdio: 'inherit' });
    execFileSync('git', ['-C', game, 'update-ref', 'HEAD', 'FETCH_HEAD']);
  }
}

const out = (rel) => {
  const p = path.join(root, rel);
  mkdirSync(path.dirname(p), { recursive: true });
  return p;
};

const made = [];
for (const suffix of ['', '.ja']) {
  const tmp = path.join(root, `.readme-demo/play${suffix}.gif`);
  mkdirSync(path.dirname(tmp), { recursive: true });
  execFileSync('sh', ['-c', `git -C "${game}" show HEAD:docs/readme/shots/play${suffix}.gif > "${tmp}"`]);
  const ffmpeg = (args) => execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-i', tmp, ...args]);

  // ホームのカード：まん中あたりの 1 枚（PERFECT が 2 つ並び、コンボが 102 の所）
  const still = out(`public/promo/game-play${suffix}.webp`);
  ffmpeg(['-vf', 'select=eq(n\\,60)', '-frames:v', '1', '-c:v', 'libwebp', '-quality', '84', '-compression_level', '6', still]);
  // README：動く写真（元の 20 コマ/秒のまま、800×450）
  const anim = out(`docs/readme/game/play${suffix}.webp`);
  ffmpeg(['-c:v', 'libwebp_anim', '-lossless', '0', '-quality', '70', '-compression_level', '6', '-loop', '0', anim]);
  made.push(still, anim);
}

for (const p of made) console.log(path.relative(root, p), `${(statSync(p).size / 1024).toFixed(0)} KB`);
