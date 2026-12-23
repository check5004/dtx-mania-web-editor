# このリポジトリで作業するとき

- 画面に出す文は `tr('日本語', 'English')` で両方書き、`node scripts/i18n-check.mjs` を 0 件にする。
- ゲームは「DTXMania」と呼ぶ。画面の文・README・説明書・README の図に「NX」「DTXManiaNX」と書かない（楯さんの決め。`npm test` の `src/gameName.test.ts` が見張る）。コードの名前（nxlib など）とコメントはそのままでよい。楯さんのゲームは「DTXManiaST」（https://github.com/check5004/DTXManiaST）と、この綴りで書く（2026-12-03 楯さん。2026-12-01 に DTXmaniaNXT から改名した。前の名前とほかの綴りは見張りが止める）。
- DTXMania の作者への敬意から、ほかのソフトと比べる書き方（上位互換・置き換え・比べっこに読める言い方。「ゼロから作り直した」「公平な判定」「〜ではなく」など）をしない。このエディタと DTXManiaST は、非公式のファンの作品と書く（2026-12-03 楯さん。決まった言い方は `npm test` の `src/gameName.test.ts` の `COMPARISONS` が見張る。広い言い方は自分で気をつける）。
- PC どうしの同期は PC が何台でもよく、PC に役割は無い（どの PC も作れて遊べる）。画面の文・README・説明書で PC を役割の名前（作る PC・遊ぶ PC・エディタ PC など）や「2 台目」「両方の PC」で呼ばず、「この PC」「ほかの PC」と書く（楯さんの決め。`npm test` の `src/pcRoles.test.ts` が見張る）。
- 確かめは `npx tsc -b` と `npm test`。公開は `npm run deploy`（テストとビルドを通してから gh-pages に置く）。
- アプリのアドレスは独自ドメイン https://dtxeditor.tates.app/ のいちばん上（v0.68.0〜。base は `/`）。`public/CNAME` を消さない（消すと公開のたびに独自ドメインが外れる）。アドレスを変えるときは docs/manual.md の「公開のアドレスと紹介ページ・検索」の手順。
- JS 無しの紹介ページ（検索向け。`public/about/`・`public/ja/about/`）は英語と日本語の中身をそろえる。大きな機能を足したら README と一緒に直し、README の画面写真を撮り直したら `node scripts/site/make-images.mjs` で紹介ページの写真と OG 画像も作り直す。
- 使う人が気づける物が増えた版では、`src/help/whatsNew.ts` のいちばん上に足す（ヘルプの「この版で増えたこと」と、更新のあとの知らせに出る。1 つの版に 3 つまで、iPad だけ・iPhone だけの物は `on` に端末を書く。直しだけの版は書かない）。キーを足した・替えたら `src/help/shortcuts.ts`（キーの一覧）も直す。
- 窓・メニュー・小さい窓を足したら、その class を `src/app/appHistory.ts` の `WINDOWS`（Esc で閉じる物）か `POPS`（外を押すと閉じる物）に足す。ブラウザの「戻る」で、画面を動かさずにそれだけが閉じる。
- アプリに入る依存（package.json の dependencies）を足した・替えたら、`node scripts/third-party-notices.mjs` でライブラリのライセンスの一覧（public/THIRD-PARTY-NOTICES.txt）を作り直す（`npm test` の `src/thirdParty.test.ts` が見張る）。

## Safari・iPad（詳しくは docs/safari.md）

確かめているのは Chrome。Safari（ホーム画面のアプリ、iPad のほかのブラウザも同じ WebKit）は実機で確かめられないので、次を守る。`npm test` が見張っている（`scripts/safari-check.mjs`）。

- 音を鳴らし始めるのは、タップ・クリック・キーの操作の中。最初の `await` より前に `engine.ensure()` を呼ぶ。`setTimeout`・`.then`・購読・読み込みのあとで初めて鳴らさない。指は `pointerdown` では操作にならない（エンジンが `pointerup` でも起こす）。
- 鳴らす所を足したら、操作の中かを確かめて `scripts/safari-check.mjs` の `GESTURE_OK` に理由と足す。
- `new AudioContext` は `src/audio/engine.ts` だけ。音の読み込みは `engine.decodeAudio()`。
- Safari に無い API（フォルダ選択・Web MIDI・タブの音・`requestIdleCallback` など）は、有無を確かめてから使い、無いときの道を用意する。
- ブラウザの判定は `src/platform.ts`（動きの分岐は `IS_WEBKIT`、案内の文は `IS_SAFARI`）。
- スマホの全画面の画面を足したら、横は中身を左右の切り欠きの内側（`env(safe-area-inset-left/right)`）に、縦は上のバーの中身を上から 6px より下に置く（上端の帯 `.p-edge-top` が Safari のぼかしを消している）。docs/safari.md の「画面（iPhone）」。
- Safari のためだけに大きく作り直さない（Chrome で使えれば足りる要望。うまく動かないときは Chrome を案内する）。迷ったら docs/safari.md。

## README と説明書

- README は英語の README.md（GitHub で最初に出る）と日本語の README.ja.md の 2 つ。中身をそろえ、片方を直したらもう片方も直す（上の言語の切り替えのリンクも残す）。アプリのホームの説明書のリンクは画面の言語の方を開く（src/ui/HomeLinks.tsx）。
- README は使う人向けの入口。図と画面写真が主で、開発者向けは最後に少しだけ。機能を足したら細かい説明は docs/manual.md に書き、README は大きな機能のときだけ足す。
- README の図（docs/readme/*.svg）と画面写真（docs/readme/shots/）は scripts/readme/ で作り直す（make-svgs.mjs・demo-song.mjs・shots.mjs・devices.mjs・shrink.py。使い方は各ファイルの頭）。写真はオリジナルのデモ曲で撮り、実在の曲を写さない。英語の README は `名前.svg`・`shots/名前.png`、日本語の README は `名前.ja.svg`・`shots/名前.ja.png`。make-svgs.mjs は両方の言語を作り、ほかは `README_LANG=ja` を付けると日本語の画面で作る（付けなければ英語）。
- アプリのアイコンは scripts/icon-art.mjs（絵）と scripts/make-pwa-images.mjs（PWA の各サイズ・ファビコン・iPad の起動画面）。
