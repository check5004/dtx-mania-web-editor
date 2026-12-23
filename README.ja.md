<p align="center">
  <a href="README.md">English</a> · <b>日本語</b>
</p>

<p align="center">
  <img src="docs/readme/hero.ja.svg" alt="DTX Web Editor — 原曲を聴きながら、ブラウザでドラム譜面を作る。DTXMania 向けの、無料のドラム譜面エディタ">
</p>

<p align="center">
  <a href="https://dtxeditor.tates.app/?lang=ja"><img src="docs/readme/open.ja.svg" alt="ブラウザで開く（無料）" width="300"></a>
</p>

<p align="center">
  <b>インストールも登録もいりません。</b>曲と譜面はあなたの端末の中（つないだときは、あなたの Google Drive にも）に置き、開発者には何も届きません。<br>
  PC（Chrome・Edge がおすすめ）・iPad・iPhone で使えます。画面は日本語と English。<br>
  <sub>DTXMania の非公式のツールで、DTXMania の作者とは関係ありません。くわしくは<a href="#クレジットと権利">クレジットと権利</a>をご覧ください。</sub>
</p>

<p align="center">
  🥁 作った譜面は、このエディタの作者が作っている無料のドラムのゲーム兼練習ソフト <b><a href="#dtxmaniast作った譜面で遊ぶ">DTXManiaST</a></b> で遊べます（Windows・macOS・Linux）。
</p>

<p align="center">
  <img src="docs/readme/shots/editor.ja.png" alt="エディタの画面。真ん中に 10 レーンの譜面、その右に原曲の打点とスペクトル、下に楽器ごとのトラック">
  <br>
  <sub>デモ曲「Neon Skyline」のサビを A–B ループで聴いているところ（このエディタのために作ったオリジナル曲。ホームの「デモ曲を開く」で触れます）</sub>
</p>

## できること

<table>
<tr>
<td width="33%" valign="top">
<b>🎧 耳コピを助ける</b><br>
ループ・スロー・帯域をしぼって聴けます。ブラウザの中の採譜 AI が、原曲のドラムの打点を譜面の横に並べます。
</td>
<td width="33%" valign="top">
<b>⌨️ 先回りして書く</b><br>
TAB補完が、書いた小節から続きを予想します。✨ を押せば 1 小節まるごとの案も。
</td>
<td width="33%" valign="top">
<b>🎚️ 楽器ごとに分ける</b><br>
原曲をドラム・ベース・ボーカル・その他に分けて、ドラムだけを聴いたり、ドラム抜きを BGM にしたり。
</td>
</tr>
<tr>
<td valign="top">
<b>🥁 DTXMania と同じ 10 レーン</b><br>
左右のシンバル・ハイハット・ライドの 4 シンバルと左ペダルまで。ドラムキットは 28 種類。
</td>
<td valign="top">
<b>🤖 AI で難易度を作る</b><br>
MASTER から EXTREME・ADVANCED・BASIC をまとめて作り、並べて聴き比べて直せます。
</td>
<td valign="top">
<b>💾 DTXMania でそのまま遊べる</b><br>
DTX（Shift_JIS）と set.def・使った音を曲フォルダへ。DTXMania にそのまま置けます。
</td>
</tr>
</table>

## はじめかた

<p align="center"><img src="docs/readme/steps.ja.svg" alt="1. ブラウザで開く 2. 曲を入れる 3. 書いて保存"></p>

1. **[ブラウザで開く](https://dtxeditor.tates.app/?lang=ja)**　このリンクからは日本語の画面で開き、次からも日本語です。アドレスを直接開いたときは、初めは英語の画面です。ホームの右上の「日本語」で切り替えます（メニューの「表示」や設定の「言語」からも）。
2. **曲を入れる**　原曲の音声ファイル（WAV・OGG・MP3。MP4 などの動画なら音を取り出します）をホームにドロップして「おまかせで準備する」を押すと、曲名・テンポと曲の頭・試聴（サビ）・ドラム抜きの BGM・原曲の打点までそろえて、打ち込める譜面が開きます。Moises などで分けたステム（キック・スネア・ボーカル 2 などの細かい分け方も）をまとめて落とせば、ステム分解を飛ばして 30 秒ほどで準備できます。今ある曲は「曲フォルダを開く」で、DTX と音をまとめて読み込みます。
3. **書いて保存**　<kbd>Ctrl</kbd>+<kbd>S</kbd> で曲フォルダに保存します。DTXMania の曲のフォルダ（DTXFiles など）に置けば、そのまま遊べます。

**手元に曲が無くても試せます。**　ホームの「デモ曲を開く」を押すと、4 つの難易度とステムの入ったデモ曲が開きます（約 4.5 MB）。はじめてエディタを開いたときは、聴く・置く・続きを入れる・保存するの 4 つを、やりながら覚えられる案内が出ます。操作に迷ったら <kbd>F1</kbd> か <kbd>?</kbd> でキーの一覧を、メニューの「ヘルプ」で説明書・この版で増えたことを見られます。

<details>
<summary><b>おまかせで準備</b></summary>
<p align="center"><img src="docs/readme/shots/setup.ja.png" alt="おまかせで準備の画面。原曲のファイルと、やること（曲名・アーティスト・画像、テンポと曲の頭、試聴（サビ）、ステム分解、ドラムの打点）、最初に作る難易度、「自分で入れる」と「おまかせで準備する」のボタン"></p>
<p align="center"><img src="docs/readme/shots/setup-ready.ja.png" alt="準備が終わって開いたエディタ。上に「準備ができました」の帯があり、できた物と、テンポをクリックと一緒に聴いて ×2・÷2・1 拍ずらして直すボタンが並ぶ"></p>

やることは全部入った状態で出るので、外したい物だけ外します。待つ間とエディタが開いたあとに、決まったテンポをクリックと一緒に聴いて、倍・半分・1 拍ずらしで直せます。iPad・iPhone でも使えます。
</details>

<details>
<summary><b>ホームの画面</b></summary>
<p align="center"><img src="docs/readme/shots/home.ja.png" alt="ホームの画面。最近の曲、原曲の音声ファイルから・曲フォルダを開く・空の譜面からの 3 つの始め方と、DTXMania の曲をまとめて扱う入口"></p>
</details>

<details>
<summary><b>操作のきほん（PC）</b></summary>

| したいこと | 操作 |
| --- | --- |
| 置く・消す | レーンをクリックで置く、ダブルクリックで消す。<kbd>Shift</kbd> を押しながらで HH オープン・左バスドラム（シンバルのレーンではチョーク） |
| キーで置く | <kbd>A</kbd> <kbd>S</kbd> <kbd>Z</kbd> <kbd>D</kbd> <kbd>G</kbd> <kbd>F</kbd> <kbd>H</kbd> <kbd>J</kbd> <kbd>K</kbd> <kbd>L</kbd> が LC HH LP SD HT BD LT FT CY RD（カーソルの位置に置く） |
| 右クリック | チップの上なら強さ・HH の開閉・レーン・削除。何もない所ならグリッドの切り替え |
| 選ぶ・動かす | 空いた所をドラッグで範囲選択。チップはドラッグか矢印キーで動かす。<kbd>Ctrl</kbd>+<kbd>C</kbd> / <kbd>V</kbd> でコピー |
| 聴く | <kbd>Space</kbd> で再生と停止（止めると青い ▶ に戻る）。<kbd>Shift</kbd>+<kbd>Space</kbd> はその場で止める |
| くり返し聴く | 上のバーの「ループ」（<kbd>/</kbd>）で ▶ の小節を。A・B（<kbd>I</kbd>・<kbd>O</kbd>）で好きな範囲を |
| 元に戻す | <kbd>Ctrl</kbd>+<kbd>Z</kbd>（何回でも。時計のボタンで履歴から好きな所へ） |
| 保存 | <kbd>Ctrl</kbd>+<kbd>S</kbd> |
| 前の画面に戻る | ブラウザの「戻る」（<kbd>Alt</kbd>+<kbd>←</kbd>）。設定などのページから譜面へ、譜面から曲の一覧やホームへ |
| キーを調べる | <kbd>F1</kbd> か <kbd>?</kbd>（どの画面からでも。「複製」「ループ」のような言葉で探せます） |

</details>

## 耳コピする

<p align="center"><img src="docs/readme/ear-copy.ja.svg" alt="再生すると、原曲の波形と採譜 AI が聞き取った打点が譜面の横に並び、打点に合わせてチップを置いていく"></p>

- **ゆっくり、くり返し**　A–B ループ、スロー再生（25・50・75%。音の高さは変わりません）、低域（キック）・中域（スネア・タム）・高域（ハイハット・シンバル）だけを聴く。レーンごとのミュート・ソロも。
- **原曲の打点**　ブラウザの中で動く採譜モデルが、原曲からバスドラム・スネア・タム・ハイハット・シンバルの打点を聞き取り、譜面の右に並べます。音はブラウザの外に出しません。
- **波形とスペクトル**　譜面と同じ時間の物差しで、原曲の波形かスペクトルを並べます。
- **ずれを見張る**　置いたチップと原曲の打点がずれていると知らせ、開始位置のずれか BPM の違いかを教えます。
- **テンポ合わせ**　BPM の推定、タップでの計測、1 小節目の頭の位置合わせ。途中でテンポが変わる曲も、小節線をドラッグして合わせられます。
- **YouTube の映像を並べる**　演奏動画を譜面の再生に合わせて動かせます（Chrome・Edge なら原曲とのずれも自動で合わせます）。叩いてみた動画の中の譜面を読めるよう、譜面の横に出す・大きくする（Y）・いつも手前に出る別の窓に出す（Chrome・Edge）こともできます。

<details>
<summary><b>テンポと開始位置の画面</b></summary>
<p align="center"><img src="docs/readme/shots/tempo.ja.png" alt="テンポと開始位置の画面。曲全体のテンポマップと、1 小節目の頭を決める拡大波形、BPM の推定"></p>
</details>

## 書く

### TAB補完

<p align="center"><img src="docs/readme/tab-complete.ja.svg" alt="書いた 2 小節の続きが点線で出て、Tab キーでまとめて入る"></p>

チップを置くと、その先の空いた小節に続きを点線で出します。コードエディタの補完と同じで、<kbd>Tab</kbd> でまとめて入れ、<kbd>Shift</kbd>+<kbd>Tab</kbd> で 1 小節だけ、<kbd>Esc</kbd> で消します。続きは、この曲でもう書いた小節から写して作ります（直前と同じ並びの所や、原曲で同じに聞こえる所。1 番のサビ → 2 番のサビ など）。原曲で聞こえない所はオレンジの枠で「要確認」と知らせます。

<p align="center"><img src="docs/readme/shots/tab.ja.png" alt="エディタの TAB補完。小節 022〜024 に点線の案と「Tab 小節 022〜024 を入れる」の札" width="720"></p>

### ✨ 小節の生成

小節線の ✨ を押すと、その小節の案を出します。「写す」（この曲の似た小節）、「採譜」（原曲の打点から）、「AI」（キーが要ります）の 3 種類を <kbd>Tab</kbd> で切り替え、<kbd>Enter</kbd> で入れます。案を入れたまま再生して、音で確かめられます。

<p align="center"><img src="docs/readme/shots/gen.ja.png" alt="小節の生成。小節 022 に「写す 030」の案が点線で出ている" width="720"></p>

### 10 レーン・4 シンバル

<p align="center"><img src="docs/readme/lanes.ja.svg" alt="DTXMania と同じ 10 レーンの譜面と、上から見たドラムセット。叩いた所が光る"></p>

DTXMania と同じ 10 レーン（LC HH LP SD HT BD LT FT CY RD）。HH オープン、左バスドラム、スネアのリム（クロススティック）、シンバルのチョーク（握って音を止める所。録音中に電子ドラムのシンバルを握っても入ります）も書けます。レーンの並びは DTXMania の表示に合わせて入れ替えられます。

### 強さ・フラム・電子ドラム

- **強さ（ベロシティ）**　DTX には 1 打ごとの強さが無いので、音量違いの音（WAV）を自動で作って使い分けます。<kbd>V</kbd> で強さの編集。鉛筆や直線（クレッシェンド）でまとめて変えられます。
- **フラム**　装飾音をつけたチップを、1 打として扱えます。
- **電子ドラム・キーボードで録る**　再生しながら叩くと、グリッドに合わせて置きます。ループ中は周回ごとに重ねて録れます（電子ドラムは Web MIDI。PC の Chrome・Edge）。

<details>
<summary><b>強さの編集の画面</b></summary>
<p align="center"><img src="docs/readme/shots/velocity.ja.png" alt="強さの編集。譜面の右に強さの列が出て、右のパネルで選んだチップの強さを変える"></p>
</details>

## 音を整える

### ステム分解

<p align="center"><img src="docs/readme/stems.ja.svg" alt="原曲をドラム・ベース・ボーカル・その他に分け、ドラムだけ、ドラム抜きで聴く"></p>

原曲をブラウザの中で、ドラム・ベース・ボーカル・その他（モデルによってはギター・ピアノも）に分けます。GPU（WebGPU。Chrome・Edge）で動き、GPU が無くても軽いモデルなら動きます。分けた音はトラックごとにミュート・ソロ・音量を変えられ、ドラム抜きの音はそのまま BGM にできます。ステム分離ソフトで分けたファイルを入れることもできます。

<p align="center"><img src="docs/readme/shots/stems.ja.png" alt="ステムとミックスの画面。ドラム・ベース・ボーカル・その他の波形と書き出し"></p>

### ドラムキットと音源ライブラリ

- **28 種類の標準キット**　スタンダード・ロック・メタル・ジャズ・ファンク・エレクトロ・8 ビット・FM 音源など。GeneralUser GS と CC0 の音なので、作った譜面に入れて配れます。保存するときは、使った音だけを曲フォルダに書き出します。
- **音源ライブラリ**　手元の DTX の曲フォルダから音を取り込んで、自分のライブラリにできます。楽器の自動判定、似た音さがし、曲の音を集めた「曲名キット」も。
- **特殊ノーツと音の切り出し**　クラップなどの音を種類ごとに分けて書けます。ステムや原曲から音を切り出して、レーンの音にもできます。

<details>
<summary><b>音源ライブラリの画面</b></summary>
<p align="center"><img src="docs/readme/shots/library.ja.png" alt="音源ライブラリ。楽器ごとに絞り込んで試聴できる音の一覧"></p>
</details>

### チップのエフェクト

ハイカット・ローカット・ピッチのカーブを曲に引くと、かかる所のチップの音を作って差し替えます（B メロはこもらせて、サビで開く、など）。保存すると加工した音も曲フォルダに書き出すので、DTXMania でも同じ音で鳴ります。

<p align="center"><img src="docs/readme/shots/fx.ja.png" alt="エフェクトの編集。スペクトルの上にハイカットのカーブを引き、チップに周波数が出ている"></p>

## 確かめる

- **DTXMania風プレビュー**　<kbd>P</kbd> で右のパネルに、<kbd>Shift</kbd>+<kbd>P</kbd> で全画面に。再生に合わせてチップが判定ラインへ落ちてきます。
- **無理な配置の警告**　手が 3 本いる同時打ち、足りない足、ハイハットの開閉の同時、速すぎる連打を知らせます。
- **レベルの目安**　打数・密度・同時打ち・手の動きから、機械的にレベルの目安を出します（AI の判定も）。

<p align="center"><img src="docs/readme/shots/preview.ja.png" alt="DTXMania風プレビュー。右のパネルでチップが判定ラインへ落ちてくる"></p>

## AI で作る

<p align="center"><img src="docs/readme/ai-difficulty.ja.svg" alt="MASTER（Lv 7.45）から EXTREME 6.19・ADVANCED 5.70・BASIC 5.17 を作る。2・4 拍のスネアなどは残し、段ごとに間引く"></p>

- **AI難易度生成**　開いている譜面を MASTER にして、EXTREME・ADVANCED・BASIC をまとめて作ります。チップは、音の役割と拍の強さで決めた「省く順番」を曲全体に同じに当てて置くので、同じ形の所はどこでも同じに易しくなります。AI は方針の説明とレベルの判定を受け持ちます。並べて聴き比べ、手で直してからエディタに反映できます。キーが無くても、ルールだけで作れます。
- **曲情報を調べる**　原曲のファイル名やタグから、曲名・アーティスト・BPM・ジャケットなどを調べて埋めます（キーが無ければタグと iTunes で、キーがあれば AI が Web でも探します）。
- **フレーズ候補・小節の AI 案・レベル判定**　フィルやリズムの候補、手元の似た譜面を物差しにしたレベルの判定も。

AI は [OpenRouter](https://openrouter.ai/) を使います。キーは「設定 › AI」で入れ、このブラウザにだけ保存します。AI に送るのは、その頼みに要る譜面の特徴やチップの並び、打点の数値、曲の情報などで、音そのものは送りません。OpenRouter がはじめての人は、ホームの「AI（OpenRouter）」の札の「AI を使う準備（約 5 分）」で、アカウントを作ってからキーを貼るまでを、動く画面のイメージで案内します。

<p align="center"><img src="docs/readme/shots/ai.ja.png" alt="AI難易度生成の画面。4 つの難易度の譜面を並べ、右に方針と確かめた結果"></p>

<details>
<summary><b>曲情報の画面</b></summary>
<p align="center"><img src="docs/readme/shots/songinfo.ja.png" alt="曲情報の画面。曲名・アーティスト・レベル・試聴・ジャケットなど"></p>
</details>

## DTXMania へ保存

<p align="center"><img src="docs/readme/save-nx.ja.svg" alt="Ctrl+S で曲フォルダに set.def・4 難易度の DTX・原曲・試聴・ジャケット・使った音が並び、DTXMania の曲になる"></p>

- DTX は Shift_JIS・CRLF で書きます（DTXMania がそのまま読める形）。難易度の一覧（set.def）も作ります。
- 難易度は、難易度のタブの「＋」で足せます。いまの譜面の写し・空の譜面・AI難易度生成のどれかから始められ、set.def にも載るので、DTXMania の選曲に出ます。
- 使った音だけを曲フォルダに書き出します。DTXMania で読めない文字のファイル名は読める名前に直し、選曲画面の試聴が空なら原曲を入れます。
- 選曲画面の試聴は、曲情報の「サビから作る…」で、曲のサビを探して切り出した試聴にもできます（候補を試し聴きして選べます。AI もキーも使いません）。
- Chrome・Edge は曲フォルダへじかに保存します。ほかのブラウザ・iPad・iPhone は ZIP やダウンロードで。
- エディタが使わない行（#RANDOM・BGA・ギターやベースのチップなど）も、そのまま残します。DTXCreator で作った譜面も開けます。
- 曲は音ごとブラウザの中にも自動で保存されるので、リロードしても「最近の曲」から続きを開けます。Google Drive にも保存して、ほかの端末で続きを開けます。
- PC の Chrome・Edge では、DTXMania のフォルダ（.exe のある所か DTXFiles）を覚えると、ゲームに入っている曲を、画像・難易度・レベルの一覧から開いて直せます。曲名のフォルダが二重になった曲も読み、set.def が無い・ファイルが足りないなど DTXMania で困る所も点検します。新しい曲は BOX を選んでその中に保存できます。Google Drive には、保存した曲のフォルダだけを送ります（くわしくは[説明書](docs/manual.md#dtxmania-の曲pc)）。
- DTXMania を何台かの PC で使うなら、Google Drive で PC どうしを同期できます。PC は何台でもよく、どの PC でも作れて遊べます。どの PC で直した譜面も、どの PC で遊んだ成績も、ほかの PC の DTXMania へ届き、同時に進めても自動でまとめます（同じ譜面を 2 か所で直していたら新しい方を残し、もう一方は控えに）。始める前に、何が起きるかと Drive の空きを確かめられます（くわしくは[説明書](docs/manual.md#pc-どうしの同期google-drive)）。

## DTXManiaST：作った譜面で遊ぶ

<p align="center">
  <a href="https://dtxmaniast.tates.app/ja/"><img src="docs/readme/game/play.ja.webp" width="800" alt="DTXManiaST の演奏画面。「Neon Skyline」のチップが 10 色のレーンを判定ラインへ流れてきて、叩くたびに PERFECT が出て、コンボが伸びていく"></a>
  <br>
  <sub>この README のデモ曲「Neon Skyline」を DTXManiaST で遊んでいる所</sub>
</p>

<p align="center">
  <a href="https://github.com/check5004/DTXManiaST/releases/latest/download/DTXManiaST-Setup.exe"><img src="docs/readme/game-download.ja.svg" alt="DTXManiaST の Windows 版をダウンロード（無料）"></a>
</p>

[DTXManiaST](https://dtxmaniast.tates.app/ja/) は、DTX 譜面で遊べる、ドラム専用の無料のゲーム兼練習ソフトです。このエディタの作者でもある DTXMania のファンが個人で作っている、非公式のサイドプロジェクトです。ここで保存した曲のフォルダが、そのまま遊べます。1.0 になるまではベータ版で、画面は英語と日本語。DTXMania のコードは入っていません。

- **電子ドラムにしっかり対応**　USB-MIDI でつないで叩けます。ハイハットの開き具合・シンバルのチョーク・リムショットとクロススティック・ベロシティを読み取り、キーボードでも遊べます。
- **苦手な所を練習**　数小節をくり返し、70% から 100% まで速さを上げていきます。叩いた音はすべて記録し、リザルトで苦手な小節・フレーズと叩き方のくせを出します。曲の練習のやり方は 10 種類、曲の要らない短い基礎練習が 118 種類あります。
- **このエディタと組んで**　ここで作った譜面が、そのまま遊べます（DTX の形式とテスト譜面で互換を保っています）。DTXManiaST の設定の「曲」›「譜面エディタを開く」からも、このエディタを開けます。曲情報の画面では、スプラッシュ・チャイナ・カウベルなどの特殊な音を DTXManiaST のどの追加レーン（2 本まで）に出すかや、ライドのどの音がベル（カップ）かも決められます。

インストーラーは Windows（64bit）用です。まだコード署名をしていないため、「Windows によって PC が保護されました」と出たら「詳細情報」→「実行」と進んでください。macOS（Apple シリコン）・Linux の版は[リリース](https://github.com/check5004/DTXManiaST/releases/latest)からダウンロードできますが、今のところ自動テストで確かめているだけです。アプリのホームにも DTXManiaST のカードがあります。

## iPad・iPhone でも

<p align="center"><img src="docs/readme/shots/devices.ja.png" alt="iPad の横の画面（入力パッドを開いた所）と、iPhone の縦の画面 2 枚（譜面と、パッド）"></p>

指で使う端末では、自動でタブレット用・スマホ用の画面になります（設定の「タッチ操作」で切り替えも）。縦でも横でも使えます。

| したいこと | PC | iPad | iPhone |
| --- | --- | --- | --- |
| 置く | クリック | タップ | 指の上の吹き出しで確かめて離す |
| 消す | ダブルクリック | ダブルタップ | ダブルタップ |
| メニュー | 右クリック | 長押し | 長押し（下から出る） |
| スクロール・拡大 | ホイール・<kbd>Ctrl</kbd>+ホイール | なぞる（はじくと慣性）・ピンチ | なぞる・ピンチ |
| 元に戻す・やり直す | <kbd>Ctrl</kbd>+<kbd>Z</kbd>・<kbd>Ctrl</kbd>+<kbd>Y</kbd> | 2 本指タップ・3 本指タップ | 2 本指タップ・3 本指タップ |
| 叩いて入れる | キーボード・電子ドラム | 入力パッド（試し打ち・ステップ・録音） | パッドのタブ |

iPad・iPhone では、フォルダを選ぶこと・電子ドラム（Web MIDI）・YouTube の自動合わせは使えません。曲は ZIP で開いて ZIP で持ち出します（ブラウザの中にも自動で保存されます）。iPhone ではステム分解も使わないので、PC や iPad で分けた曲を持ってきてください。

<details>
<summary><b>指の操作の決まり（タブレット版・スマホ版を作ったときの設計図）</b></summary>
<p align="center"><img src="docs/readme/design/tablet-touch.png" alt="タブレット版のタッチ操作の決まり。押せる大きさ、指の操作の対応表、パネルの出し方、iPad でできないことと代わり、入力パッド"></p>
<p align="center"><img src="docs/readme/design/phone-touch.png" alt="スマホ版の触り方の決まり。幅と高さの内訳、吹き出しでの置き方、PC・タブレット・スマホの指の操作の対応表、スマホで外すもの"></p>
</details>

## アプリとして使う

- **iPad・iPhone**　Safari の共有ボタン › 「ホーム画面に追加」。バーの無い全画面のアプリになります。
- **PC**　Chrome・Edge のアドレスバーの「インストール」で、専用の窓のアプリに。
- 一度開けば、ネットが無くても開けます（AI・曲情報の検索・YouTube はネットが要ります）。新しい版は、開いたときに自動で入ります。

## よくある質問

<details>
<summary><b>無料ですか？ 曲のデータはどこに送られますか？</b></summary>

無料です。曲・譜面・音は、ブラウザの中と、あなたが選んだフォルダ、つないだときは Google Drive だけで扱います。開発者はサーバーを持たず、何も受け取りません。ほかのサービスは、それを使う機能のときだけ使います。

- **AI（OpenRouter）**　譜面の特徴やチップの並び、打点の数値、曲名などの曲の情報を、あなたのキーで送ります。音は送りません。
- **曲情報を調べる（Apple の iTunes Search API）**　曲名・アーティスト（無ければファイル名）を送ります。AI のキーが無くても、「おまかせで準備」などで使います。
- **YouTube**　YouTube の URL を入れたとき、プレーヤーと、動画の題名・サムネイルを読み込みます。
- **Hugging Face**　採譜とステム分解のモデルを、初めて使うときに読み込みます。あなたのデータは送りません。
- **GitHub（不具合・要望を送る）**　「GitHub で開く」を押したとき、書いた文と、窓に出ている 6 つの情報（アプリの版・ブラウザなど）を入れて、Issue の画面を開きます。

画面の文字は Google Fonts から読み込み、アプリは GitHub Pages から配信しています。くわしくは[プライバシーポリシー](https://dtxeditor.tates.app/privacy.html?lang=ja)に書いています。

</details>

<details>
<summary><b>どのブラウザで使えばいいですか？</b></summary>

PC は Chrome か Edge がおすすめです。曲フォルダへのじかの保存、電子ドラム、GPU でのステム分解、YouTube の自動合わせは Chrome・Edge だけです。iPad・iPhone は Safari で使えます。

</details>

<details>
<summary><b>AI のキーがないと使えませんか？</b></summary>

使えます。耳コピのアシスト、TAB補完、小節の生成（写す・採譜）、AI難易度生成（ルールだけで作る）、曲情報を調べる（タグと iTunes で）はキーなしで動きます。キーを入れると、AI の案、曲情報の Web 検索、AI のレベル判定が増えます。キーが要るボタンには鍵の印が付き、押すとキーで増えることと、準備の案内への入口が出ます。

</details>

<details>
<summary><b>作った譜面が DTXMania で読めない・音が鳴らない</b></summary>

保存した曲フォルダを、そのまま DTXMania の曲のフォルダ（DTXFiles など）に置いてください。保存は Shift_JIS で、Shift_JIS で書けない文字（♡・絵文字など）のファイル名は保存のときに直します。それでも読めないときは、譜面と曲フォルダを添えて Issue で教えてください。

</details>

<details>
<summary><b>不具合や要望は、どこに送ればいいですか？</b></summary>

メニューの「ヘルプ」›「不具合・要望を送る」に書いてください（ホームでは右上の「ヘルプ」）。書いた文と、調べるのに要る 6 つの情報を入れた GitHub の Issue の画面が開くので、見直してから送れます。曲名・譜面・音・AI のキーは入りません。GitHub のアカウントが要り、送った文はだれでも読めます。[Issue](https://github.com/check5004/dtx-mania-web-editor/issues) を直接開いて書いてもかまいません。

</details>

## もっと詳しく

- [説明書（すべての機能）](docs/manual.md) … 置き方・耳コピ・強さ・ステム・キット・AI・iPad・iPhone の細かい説明
- [耳コピの精度の測り方と結果](docs/bench.md)
- [Safari・iPad のメモ](docs/safari.md)
- [Google Drive への保存のしくみ](docs/drive.md)
- [プライバシーポリシー](https://dtxeditor.tates.app/privacy.html?lang=ja)・[利用規約](https://dtxeditor.tates.app/terms.html?lang=ja)
- [DTXManiaST](https://dtxmaniast.tates.app/ja/) … 作者が作っている、DTX 譜面で遊べるドラム専用の無料のゲーム兼練習ソフト（Windows・macOS・Linux）
- [ライブラリのライセンスの一覧](public/THIRD-PARTY-NOTICES.txt) … アプリに入っているライブラリの著作権の表示とライセンス

## クレジットと権利

DTX Web Editor は、ファンが作った DTXMania の非公式のツールで、DTXMania の作者とは関係ありません。DTXMania と DTX 形式を生んだ FROM さんと、DTXMania を支えてきたみなさんに感謝します。

- **コード**　[MIT ライセンス](LICENSE)です。下のモデル・キットの音・ライブラリには、それぞれのライセンスがあります。
- **ドラムの採譜**　[ADTOF](https://github.com/MZehren/ADTOF)（M. Zehren, M. Alunno, P. Bientinesi）を ONNX にしたモデル（[thebluescreen/adtof-drums-onnx](https://huggingface.co/thebluescreen/adtof-drums-onnx)、CC BY-NC-SA 4.0）。非商用に限るライセンスなので、商用で使うときは採譜を切ってください。
- **ステム分解**　BS-RoFormer SW（jarredou。BS-RoFormer は W.-T. Lu ほか）と SCNet XL・small（SCNet は W. Tong ほか）を、[unblend](https://github.com/Ryan5453/unblend)（R. Fahey）がブラウザ用にしたもの（[Hugging Face のページ](https://huggingface.co/Ryan5453/unblend)から読みます）。重みのライセンスははっきりしない（そのページでは BS-RoFormer SW が CC BY-NC-SA 4.0、SCNet は明示なし。unblend の一覧ではどちらも unlicensed）ので、ステム分解は非商用の個人利用で使ってください。
- **標準キットの音**　GeneralUser GS（S. Christian Collins）と、CC0 の音源（Karoryfer Samples・FreePats・Sonic Pi など）、このエディタで合成した音（CC0）。出どころは [public/kits/CREDITS.txt](public/kits/CREDITS.txt)。
- **ライブラリ**　React・Zustand・Immer・fflate・ONNX Runtime Web・wasm-media-encoders（Ogg Vorbis の書き出しに Xiph.Org の libvorbis・libogg）など。MIT・BSD・Apache 2.0 などのライセンスで、表示は [public/THIRD-PARTY-NOTICES.txt](public/THIRD-PARTY-NOTICES.txt) にまとめ、アプリと一緒にも配っています。
- **文字**　IBM Plex Sans JP・JetBrains Mono（SIL Open Font License）を Google Fonts から読み込みます。
- **ほかのサービス**　Google Drive・YouTube・OpenRouter・Apple の iTunes Search API は、それを使う機能のときだけ、それぞれの規約に従って使います（[利用規約](https://dtxeditor.tates.app/terms.html?lang=ja)・[プライバシーポリシー](https://dtxeditor.tates.app/privacy.html?lang=ja)）。
- **取り込む物**　取り込んだ原曲・動画や、ほかの曲から取り込んだ音の権利は、それぞれの権利を持つ人にあります。譜面を配るときは、その権利を守ってください。標準キットの音は、そのまま譜面に入れて配れます。
- **デモ曲**　アプリの「デモ曲を開く」と README の画面に出てくる「Neon Skyline」とそのジャケットは、このエディタのために作ったものです（実在の曲ではありません）。
- **DTXManiaST の画面写真**　この README とアプリのホームに出す DTXManiaST の演奏画面は、[DTXManiaST の README](https://github.com/check5004/DTXManiaST/blob/main/README.ja.md) の画面写真から作りました。ゲームの絵は [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/deed.ja)（表記：DTXManiaST）です。

ここに載っている物の権利をお持ちで、直してほしい・外してほしいときは、[Issue](https://github.com/check5004/dtx-mania-web-editor/issues) で知らせてください。

## 開発者向け

React・TypeScript・Vite で作っています。

```sh
npm install
npm run dev      # 開発サーバー（http://localhost:5173/）
npm test         # テスト（Safari で動かなくなる書き方の見張りも）
npm run build    # 型チェックとビルド
npm run deploy   # テストとビルドを通して gh-pages に公開
```

フォルダの構成と作りのメモは [説明書の「開発」](docs/manual.md#開発)、作業の決まりは [CLAUDE.md](CLAUDE.md) にあります。README は英語（README.md）と日本語（README.ja.md）の 2 つで、図と画面写真は `scripts/readme/` で両方の言語を作り直せます。アプリのアイコンは `scripts/icon-art.mjs` と `scripts/make-pwa-images.mjs` で作り直せます。依存を足した・替えたら、`node scripts/third-party-notices.mjs` でライブラリのライセンスの一覧を作り直します（`npm test` が見張ります）。

ライセンスは [MIT](LICENSE) です（モデル・標準キットの音・ライブラリは、それぞれのライセンスに従います。[クレジットと権利](#クレジットと権利)）。
