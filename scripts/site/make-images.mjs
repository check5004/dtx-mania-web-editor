// 紹介ページ（public/about/・public/ja/about/）の画像を作る。node scripts/site/make-images.mjs
// - 画面写真: README の画面写真（docs/readme/shots/。英語は 名前.png、日本語は 名前.ja.png）を WebP にして public/site/shots/ へ（名前.webp・名前.ja.webp）
// - OG 画像（SNS やチャットで共有したときに出る 1200×630）: public/site/og.jpg（英語。アプリの index.html も使う）・og.ja.jpg（日本語）
//   文字はアプリと同じ IBM Plex Sans JP と JetBrains Mono を Google Fonts から読むので、ネットが要る（プロキシの内側では HTTPS_PROXY を使う）
// Playwright の Chromium で描いて書き出す（WebP は canvas の書き出し）。README の画面写真を撮り直したら、これも作り直す。
// 写真はオリジナルのデモ曲「Neon Skyline」で撮った物だけを使う（実在の曲を写さない）。
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const SHOTS = path.join(root, 'docs/readme/shots');
const OUT = path.join(root, 'public/site');
mkdirSync(path.join(OUT, 'shots'), { recursive: true });

/** 紹介ページで使う写真と、書き出す幅（px）。いちばん上の editor は大きく、ほかは 2 列に並べる */
const PICKS = [
  ['editor', 1600],
  ['home', 1200],
  ['tempo', 1200],
  ['tab', 1200],
  ['stems', 1200],
  ['ai', 1200],
  ['preview', 1200],
  ['devices', 1600],
];
const QUALITY = 0.82;

const proxy = process.env.HTTPS_PROXY || process.env.https_proxy;
const browser = await chromium.launch(proxy ? { proxy: { server: proxy, bypass: '127.0.0.1,localhost' } } : {});
const page = await browser.newPage();

const dataUrl = (file) => `data:image/png;base64,${readFileSync(file).toString('base64')}`;

// ---- 画面写真を WebP に ----
await page.setContent('<!doctype html><canvas id="c"></canvas>');
for (const lang of ['en', 'ja']) {
  for (const [name, width] of PICKS) {
    const src = path.join(SHOTS, lang === 'ja' ? `${name}.ja.png` : `${name}.png`);
    const out = path.join(OUT, 'shots', lang === 'ja' ? `${name}.ja.webp` : `${name}.webp`);
    const b64 = await page.evaluate(
      async ({ url, width, q }) => {
        const img = new Image();
        img.src = url;
        await img.decode();
        const w = Math.min(width, img.naturalWidth);
        const h = Math.round((img.naturalHeight * w) / img.naturalWidth);
        const c = document.getElementById('c');
        c.width = w;
        c.height = h;
        const g = c.getContext('2d');
        g.imageSmoothingQuality = 'high';
        g.drawImage(img, 0, 0, w, h);
        return c.toDataURL('image/webp', q).split(',')[1];
      },
      { url: dataUrl(src), width, q: QUALITY },
    );
    const buf = Buffer.from(b64, 'base64');
    writeFileSync(out, buf);
    console.log(`${path.relative(root, out)}: ${Math.round(buf.length / 1024)} KB`);
  }
}

// ---- OG 画像 ----
const MARK = readFileSync(path.join(root, 'public/icons/mark.svg'), 'utf8');
const TEXT = {
  en: {
    head: 'Write drum charts by ear,<br>right in your browser.',
    sub: 'A free drum chart editor for DTXMania.<br>No install, no sign-up.',
  },
  ja: {
    head: '原曲を聴きながら、<br>ブラウザでドラム譜面を作る。',
    sub: 'DTXMania 向けの、無料のドラム譜面エディタ。<br>インストールも登録もいりません。',
  },
};
await page.setViewportSize({ width: 1200, height: 630 });
for (const lang of ['en', 'ja']) {
  const t = TEXT[lang];
  const shot = dataUrl(path.join(SHOTS, lang === 'ja' ? 'editor.ja.png' : 'editor.png'));
  await page.setContent(`<!doctype html>
<html lang="${lang}"><head><meta charset="utf-8">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+JP:wght@400;600;700&family=JetBrains+Mono:wght@500&display=block">
<style>
  html, body { margin: 0; width: 1200px; height: 630px; overflow: hidden; }
  body {
    position: relative;
    background:
      radial-gradient(ellipse 620px 420px at 92% 8%, rgba(90, 68, 184, 0.42), transparent 70%),
      radial-gradient(ellipse 520px 380px at 6% 100%, rgba(44, 127, 196, 0.30), transparent 70%),
      #0b0e13;
    color: #e7ebf1;
    font-family: 'IBM Plex Sans JP', sans-serif;
  }
  .shot {
    position: absolute; left: 640px; top: 106px; width: 600px; height: 418px; overflow: hidden;
    border-radius: 16px; border: 1px solid #2c3440; box-shadow: 0 28px 80px rgba(0, 0, 0, 0.65);
  }
  /* 写真の真ん中（譜面のレーン・原曲の打点・スペクトル）を切り出す。元は 2160×1350。下のトラックの一覧は入れない */
  .shot img { position: absolute; left: -${Math.round(430 * 0.47)}px; top: -${Math.round(150 * 0.47)}px; width: ${Math.round(2160 * 0.47)}px; }
  .text { position: absolute; left: 64px; top: 70px; width: 560px; }
  .brand { display: flex; align-items: center; gap: 16px; font-size: 34px; font-weight: 700; letter-spacing: -0.2px; }
  .brand svg { width: 68px; height: 68px; }
  h1 { margin: 44px 0 0; font-size: ${lang === 'ja' ? 40 : 46}px; line-height: 1.28; font-weight: 700; letter-spacing: ${lang === 'ja' ? 0 : -0.5}px; }
  p { margin: 26px 0 0; font-size: ${lang === 'ja' ? 23 : 25}px; line-height: 1.55; color: #c9d1dc; }
  .url { position: absolute; left: 64px; bottom: 58px; font-family: 'JetBrains Mono', monospace; font-weight: 500; font-size: 24px; color: #4cc2ff; }
</style></head>
<body>
  <div class="shot"><img src="${shot}" alt=""></div>
  <div class="text">
    <div class="brand">${MARK}<span>DTX Web Editor</span></div>
    <h1>${t.head}</h1>
    <p>${t.sub}</p>
  </div>
  <div class="url">dtxeditor.tates.app</div>
</body></html>`);
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(300);
  const out = path.join(OUT, lang === 'ja' ? 'og.ja.jpg' : 'og.jpg');
  await page.screenshot({ path: out, type: 'jpeg', quality: 88 });
  console.log(`${path.relative(root, out)}: ${Math.round(readFileSync(out).length / 1024)} KB`);
}

await browser.close();
