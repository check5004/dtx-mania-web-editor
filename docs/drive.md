# Google Drive に保存する（v0.29.0〜）

曲フォルダ（ブラウザの中＝OPFS の曲も、PC の曲フォルダも）を、Google Drive の「DTX Web Editor/<曲フォルダ名>」と合わせます。

- 保存すると、変わったファイルだけ Drive に送る（初めて保存した曲は Drive に作ってつなぐ）。
- まだ保存していない続き（自動保存）も、20 秒ほど置いて送る（`.dtxe-autosave/<譜面>.json`）。
- 別の端末では、ホームやファイルメニューの「Drive から開く」で曲ごと取ってくる。続きの自動保存があれば、そこから開く。
- 両方の端末で変えたファイルは、保存のときに聞く。自動保存では送らずに置いておく。消したファイルは Drive からは消さない。

## 曲のフォルダの中身だけを合わせる（v0.37.0〜）

DTXMania の DTXFiles のように曲を集めたフォルダを曲フォルダとして選び、ほかの曲まで Drive に送ってしまったこと（v0.36.0 まで）があったので、次のようにしている。見分け方は `src/fs/songDir.ts`（DTXMania と同じく、譜面・set.def・box.def・成績 `*.score.ini` が直下にあるフォルダを1曲・曲のまとまりとみる）。

- 保存の場所を選ぶと、その中に曲のフォルダを作る（空のフォルダ・同じ名前の曲フォルダならそこへ。ほかの曲のフォルダなら聞く）。`src/app/songPlace.ts`
- ほかの曲も入ったフォルダ（DTXFiles など）で開いた曲は、Drive と合わせない。保存のときに、この曲だけのフォルダを作って移し（譜面が使うファイル・stems/・直下の譜面や音だけ）、Drive とのつなぎもそこへ移す。元の場所に残ったこの曲のファイルは、聞いてから消す（直下と stems/ の物だけ）。
- `pushSong` はほかの曲が入ったフォルダを送らない（`notSong`）。`pullSong` はそこへ取らない（`NotSongFolderError`）。
- Drive の曲フォルダに入ったほかの曲のフォルダは「新しいファイル」として出さず、送りも取りもしない（つなぎの記録からも外す）。知らせとフッターの「Drive にほかの曲」から、ゴミ箱に移せる（`trashJunk`。消さずにゴミ箱へ。30 日間は戻せる）。設定の「Drive の曲を点検する」で全部の曲を調べられる。
- ファイルメニューの「保存先のフォルダを変える…」で、曲を別の曲フォルダに写して付け替えられる（元のファイルは残す）。

## 曲ごと・保存したときだけ・大きい曲は聞く（v0.49.0〜）

「DTXMania の曲」（ゲームの曲をまとめて一覧にする。[説明書](manual.md#dtxmania-の曲pc)）で、Drive を無料の 15 GB で使い切らないように、次の決まりにした。

- 一覧の読み込み・曲を開いただけでは何も送らない（`src/nxlib/` は Drive を呼ばない）。送るのは今まで通り、保存した曲の、その曲のフォルダだけ。
- 「この曲は送らない」の印：つないでいない曲の `.dtxe-drive.json` に `{"v":1,"skip":true}` を書く（`writeDriveSkip`・`readDriveSkip`・`isSkipText`）。保存しても送らない（`skipped()`）。フッターの「Drive にも保存」で押して送ると、つなぎの記録で上書きされて消える。保存の画面のチェックを外したとき・一覧の詳しい所の「この曲は送らない」・下の 100 MB の確かめで「この曲は Drive に送らない」を選んだときに書く。つないだ曲の記録は上書きも消しもしない。
- 初めて送る曲が 100 MB（`BIG_FIRST`）をこえるときは、送る前に聞く（`firstPush()`、画面は `src/ui/DriveFirstDialog.tsx`）。Drive の空き（`storageQuota()`）と、このアプリで送った曲の大きさ（`listDriveSongs()` の `s`）も見せる。
  - 動画を除いて送る：つなぎの記録に `noVideo: true` を残し、次からも動画（`.mp4` `.mov` `.webm` `.avi` など）を送りも取りもしない（`localFiles(folder, noVideo)`）。動画はこの端末の曲フォルダに残り、ほかの機器では動画なしで開く。
  - 全部送る／この曲は Drive に送らない（印を書く。次からも聞かない）／あとで（閉じる。次の保存でまた聞く）。
  - 空きが足りない送り方は選べない。自動保存（`kind: 'autosave'`）はつないでいない曲を作らないので聞かない。

## PC どうしの同期（v0.54.0〜）

「DTXMania の曲」（`src/nxlib/`）で覚えたゲームの曲を、同じ Google アカウントの Drive で、何台かの PC と合わせる（[説明書](manual.md#pc-どうしの同期google-drive)）。上の「保存した曲だけ送る」とは別の道で、曲のフォルダの `.dtxe-drive.json` は同じ物を使う（どちらから送っても、つなぎの記録は 1 つ）。

- 台数と役割（v0.61.0〜。2026-11-17 楯さんの決め：台数を決めない・PC を役割で言い切らない）: PC は何台でもよく、役割は無い（どの PC も作れて遊べる）。Drive がまん中で、それぞれの PC が Drive と 3 つで比べて合わせる（前に合わせたとき・この PC・Drive）。Drive の版は「ほかの PC のどれか」が送った物で、何台あっても決め方は同じ。成績は前にまとめた成績からの増えた分を足すので、何台で遊んでも 1 回ずつ数える。画面・説明書では「この PC」「ほかの PC」と書き、PC を役割の名前や「何台目」で呼ばない（`src/pcRoles.test.ts` が見張る）。

- Drive の置き方: 「DTX Web Editor/DTXFiles/<BOX のフォルダ>/<曲のフォルダ>」（`libPath`。DTXMania の曲と同じ並び。ゲームのフォルダを選んだときは DTXFiles の中から）。曲のフォルダに `appProperties.dtxe = 'song'`（iPad の「Drive から開く」でも見つかる）、成績だけの曲は `play = '1'`、ファイルに送った PC の名前 `dev` と印 `devId`（v0.61.0〜。設定の `pcId`）。「DTX Web Editor」の直下の曲（iPad・前の版）は、`importBox` の BOX へ取り、Drive でも動かす。
- 控え: この PC とほかの PC の両方で直したファイルの残さなかった方を「DTX Web Editor/控え/<日付>/<曲>/」へ（`dtxe = 'bak'`。送った PC の `dev`・`devId` も写す）。30 日より古い控えは片付ける。戻すのは `restoreBackup`（控えの版を新しい方として送る。ほかの PC はそれぞれ次の同期で取る）。
- PC の印と一覧: 「DTX Web Editor/.sync/<pcId>.json」（`dtxe = 'pc'`、`pc` に名前、`devId` に印）を同期のたびに書き、その時刻で PC の時計と Drive の時計の差を測る（ずれていれば、両方で直したファイルの新しい方を決めずに聞く）。書いたあと .sync を読んで、同期している PC の一覧（`SyncState.pcs`、`PcInfo`。印ごとに 1 つ、前の同期の新しい順）にする。
  - PC は名前でなく印で見分ける（v0.60 までは名前の `dev` だけで、同じ名前の PC が送った物を「この PC の物」とみて、どの PC から取ったかを出せなかった）。取った物を送った PC の名前は、印から今の名前を引く（名前を変えた PC も今の名前で出る。印の無い前の版のファイルは `dev`）。
  - 下見（`dry`）は .sync を読むだけで書かない。設定の画面は開いたときに `listPcs` で読み直す（`refreshPcs`。書かない）。
  - 使わなくなった PC は設定の画面の × で一覧から外す（`forgetPc`・`removePc`。その PC の .sync のファイルをゴミ箱へ。曲と成績はそのまま）。その PC がまた同期すると、ゴミ箱のファイルに書いても一覧に出ないので、新しく書いて戻る。
  - 記録の `SongReport.from`（取った譜面・音を送った PC）と `scoresFrom`（取った・まとめた成績を送った PC）は名前の並び（何台からでも）。v0.60 までの記録の `from` は 1 つの文字なので、読むときは `fromNames`・画面は `sourcesOf`。
- 変化: Drive の changes で、ほかの PC が変えた曲だけ中を読み直す（この PC が書いた物は `mine` で除く）。設定が変わったとき（`settingsSig`）は全部読み直す。
  - この PC で変わった（足した・直した・消した）ファイルがある曲も、決める前に中を読み直す（v0.61.0〜）。changes を聞いたのは同期の始めなので、そのあとでほかの PC が同じファイルを送っていたとき、前の記録のままだと Drive は変わっていないとみて上書き・ゴミ箱にしていた。何台かが同時に同期しても、読み直した中身で両方で変わったとみて、成績はまとめ、作るファイルは新しい方＋控えにする（読み直してから送るまでの短い間は残る。Drive の更新に条件を付けられないため）。
- 組にする（`makeJobs`）: 前に合わせた曲は `.dtxe-drive.json` の id で（一覧の印は古いことがあるので、合わせる曲と Drive の同じ並びに曲がある曲はファイルを読む）、初めてなら DTXFiles からの並びで。「DTX Web Editor」の直下の曲は、取り込む BOX での並び（`libOfDrive`）で探す。
  - 1 つの曲のフォルダには Drive の曲を 1 つだけ合わせる（`claimed`）。Drive の同じ所に同じ曲が 2 つあれば、この PC がそのフォルダと合わせていた曲 → DTXFiles の中の曲 → 新しく送った曲 の順に 1 つ選び、もう一方は合わせない。Drive にだけある曲を置く所のフォルダが Drive の別の曲とつながっていたら、そのフォルダは書きかえない。
  - v0.55.0〜v0.57.0 は、前の「Drive にも保存」で直下に置いた曲と DTXFiles の同じ所の曲を別々に合わせて、Drive に 2 つ作っていた（2 つ目は曲をまるごと送り直し、フォルダのつなぎの記録を取り合った）。この PC の記録にあって使っていない方（フォルダはつなぎの記録で Drive のもう一方とつながっていて、曲名が同じ）は、残した方を合わせ終えたら、`appProperties.dup` に残した方の id を書いてゴミ箱へ（`dropDup`。記録の `SongReport.dup`）。曲名が違えば、前の曲を消して同じ所に別の曲を置いたとみて、今までどおり「この PC に無い」と聞く（片付けない）。ほかの PC は、つないでいた曲がゴミ箱にあって `dup` があれば、残した方につなぎ直す（同期から外さない）。iPad などの曲ごとの「Drive に保存」（`pushSong`）も、保存のときに残した方につなぎ直す（同じ名前の曲と合わせるときと同じで、中身が違うファイルは聞く。自動保存ではつながない）。
  - 「この PC に無い」（`gone`）は、この PC で合わせていた曲のフォルダが本当に無いときだけ聞く。一覧に出ていなくても、フォルダがあってこの曲とつながっていれば、そのまま合わせて一覧を読み直す。
- 決め方（`planSong`、1 曲のファイルごと）: この PC の今・Drive の今・前に合わせたとき（`.dtxe-drive.json` の `files`）の 3 つで比べる。大きさと更新時刻が記録と同じならそのまま、違えば MD5。
  - 片方だけ変わった → そちらへ合わせる。両方で変わった作るファイル → 新しく直した方（`keepLocal`・`keepRemote`）で、もう一方は控え。初めて合わせる曲で、この PC の版がほかの PC の作るファイルを置きかえるとき・時計がずれているときは聞く（`ask`）。
  - 遊ぶファイル（`kindOf` が `play`：`*.score.ini`・`*.ghost`）は別の扱い。score.ini は `mergeScoreIni`（回数は前にまとめた成績 `scores` から増えた分を足す。無ければ多い方。いい記録は良い方）、ゴーストはまとめた score.ini で良い方を選んだ側から。
  - 消えた: 記録にあって片方で消えた → もう一方も消す（Drive はゴミ箱、PC は消す）。消えた側で直していたら戻す。一度にたくさん消えていたら消さずに戻す（`guardMass`）。成績は消さない。曲のフォルダごと消えたときは聞く。
  - このアプリで曲を消したとき（v0.62.0〜。`src/app/removeSong.ts` → `dropRemovedSong`。同期の鍵 `withSyncState` の中で、フォルダを消す前に）は聞かない。「Drive の曲もゴミ箱へ」なら `trashRemovedSong`（`gone = '1'` を付けてゴミ箱へ。ゴミ箱へ移せなければ `gone` を戻して、この PC でも消さない）と索引・答えを外す（ほかの PC は `dropLinked` で、前に合わせたままなら消す）。残すなら索引に残して `g:<id>` を `leave`（この PC には取らない。ほかの PC が直しても）。消せずに残ったフォルダには `{"v":1,"skip":true}` を書き、`makeJobs` は skip の印のある曲を並びで組にしない（取りも送りもしない）。
  - 開いている曲（エディタで開いている）は、この PC の作るファイルを書きかえない（`wait`。エディタで「取り込む」→ `syncTake`）。DTXMania が開いていて書けないファイルは `later`（次の同期で）。
- いつ: アプリを開いたとき・開いている間 5 分ごと・曲を保存したとき（その曲だけ、`syncSaved`）・「今すぐ同期」（`syncNow`。押した操作の中でログインとフォルダの許可を聞く）。開いたとき・5 分ごとはログインの小窓を出せないので、切れていたら帯で知らせる。
- 記録: 設定は localStorage `dtxe.pcsync`、状態（`SyncState`：Drive の曲の索引・changes の印・聞いたことの答え）と同期の記録（30 日）は IndexedDB。記録の決まり（聞いていることは、いちばん新しい記録にだけ・1 曲だけの同期はほかの曲の分を残す・聞いているだけの同期は足さない・同じ失敗が続いたら 1 件）は `src/sync/runlog.ts`。
- 同じブラウザで窓・タブを 2 つ開いたとき（ホーム画面のアプリとタブなど。v0.57.3〜。前は窓ごとに記録を開いたときに 1 回だけ読み、5 分ごとに別々に同期して上書きし合っていた）:
  - 記録を書くことは 1 つずつ（`src/sync/lock.ts`。`navigator.locks` の鍵 `dtxe-pcsync`、無いブラウザは localStorage の札 `dtxe.pcsync.lock`）。順番を取ってから IndexedDB の記録と localStorage の設定を読み直し、書き終えてから離す。あとから頼んだ「今すぐ同期」・保存は「ほかの窓・タブの同期を待っています…」（`SyncProgressInfo.phase = 'wait'`）。
  - 書いたら localStorage `dtxe.pcsync.ping` で知らせる。ほかの窓は記録を読み直し、次の 5 分ごとをそこからにし、その同期の結果を開いている曲に映し（「取り込む」）、書いた曲の一覧を読み直す。設定（`dtxe.pcsync`）と Drive のトークン・設定（`src/drive/auth.ts`）も storage で映す。
  - 5 分ごとの同期は、どれかの窓が 5 分以内に全部の曲を同期していればしない（`SyncState.full`）。開いたときの同期は 1 分以内ならしない。
  - エディタで開いている DTXMania の曲は、共有の鍵 `dtxe-open:<場所の鍵>:<並びの小文字>` を持つ。同期はそれも見て（`LibAccess.isOpen` の `at`）、ほかの窓で開いている曲の作るファイルを書きかえない（`wait`）。
- 大きさ: 設定の画面で、合わせる曲の大きさを数え（`measureSongs`）、Drive の空き（`about.storageQuota`）と比べる。全部の曲が空きに入らなければ選べない。
- 同期をはじめる窓（v0.64.0〜。`src/ui/sync/wizard.tsx`。入口はどこからもこれで、始めたあとの「設定」は `setup.tsx`）: ① Google にログイン → ② DTXMania のフォルダ → ③ この PC の名前と、送る曲 → ④ 下見して始める。
  - ① のあと `driveOverview`（`src/sync/engine.ts`。読むだけで何も書かない）で、Drive で同期している PC と曲（曲ごとに BOX の並びと大きさ。前の版で同じ所に 2 つできた曲は 1 曲と数える）を読む。`loadDriveOverview`（`src/sync/store.ts`）はアカウントごとに覚え、読んでいる間にアカウントを変えたら読み直す。
  - ③ の名前は `src/sync/names.ts`（ほかの PC が使っていない名前から）。取る・送るの見積もりは `src/sync/firstPlan.ts`（この PC の曲の並びと、Drive の曲の BOX の並びを比べるだけ。ファイルの中は ④ で比べる）。
  - ④ は今までの `previewFirst`・`startFirst`。ログインしたアカウントが前と違えば、前の記録（`SyncState`）を使わずに比べる。窓を開いている間は、終わりの知らせを出さずに窓に出す。
  - 「Drive から開く」で、同期で合わせている曲は DTXMania の曲を開く（`src/sync/where.ts`。同期の記録の場所から一覧の曲を探す）。
  - 1 曲のフォルダを読み直すとき（同期で取った曲も）、途中の BOX が一覧に無ければ足す（`newBoxesAlong`。この PC に無かった BOX に曲を取ったとき、読み直さなくても左の BOX に出る）。

| 何 | どこ |
| --- | --- |
| 型・聞くこと・同期の結果 | `src/sync/types.ts` |
| 作るファイル・遊ぶファイルの見分け | `src/sync/kind.ts` |
| score.ini を読む・まとめる | `src/sync/scoreIni.ts` |
| 1 曲のファイルをどうするか | `src/sync/plan.ts` |
| 同期の本体（Drive の置き方・控え・PC の印・初めての比べ・実行） | `src/sync/engine.ts` |
| いつ動かすか・状態・記録・設定 | `src/sync/store.ts` |
| 窓・タブをまたいだ順番・開いている曲の印 | `src/sync/lock.ts` |
| 同期の記録に足す決まり | `src/sync/runlog.ts` |
| 同期をはじめる窓の名前・見積もり・Drive の曲がこの PC のどの曲か | `src/sync/names.ts`・`src/sync/firstPlan.ts`・`src/sync/where.ts` |
| 画面（同期をはじめる窓 `wizard.tsx`・始めたあとの設定と容量の警告 `setup.tsx`・下見 `first.tsx`・記録・帯とホームの行 `home.tsx`・一覧の印・曲の「同期」） | `src/ui/sync/`、`src/sync.css` |
| エディタで開いている曲との行き来（「取り込む」） | `src/app/driveActions.ts` |

試験: `src/sync/plan.test.ts`・`src/sync/scoreIni.test.ts`・`src/sync/engine.test.ts`（偽の Drive と、メモリの中のフォルダ `src/sync/memfs.testutil.ts` で 2 台・3 台の PC。3 台での行き来と成績の足し算・同じ名前の PC・名前を変えた PC・PC の一覧と外す・同期の途中でほかの PC が送ったとき）・`src/sync/lock.test.ts`（窓をまたいだ順番）・`src/sync/runlog.test.ts`（記録の決まり）・`src/sync/wizardPlan.test.ts`（同期をはじめる窓の名前・取る／送るの見積もり・Drive の曲がこの PC のどの曲か）・`src/pcRoles.test.ts`（画面・説明書で PC を役割で呼ばない）。窓 2 つは、Playwright の 1 つのブラウザ（同じ IndexedDB・localStorage・OPFS・navigator.locks）にページを 2 つ開いて、前の版と比べて確かめた（答えた確かめがまた出る・同時に同期すると Drive に同じ曲を 2 つ作る・ほかの窓で開いている曲を書きかえる、が直ったこと）。画面は、Playwright で 2 つのブラウザ（別々の OPFS に偽の DTXMania のフォルダ）と、Node の偽の Drive 1 つをつないで確かめた（初めての同期・成績の行き来・両方で直した譜面・容量の警告・ログイン切れ・開いている曲の「取り込む」）。

## コードの場所

| 何 | どこ |
| --- | --- |
| ログイン（GIS のトークン、小窓とページ切り替え） | `src/drive/auth.ts` |
| Drive REST v3 を直接呼ぶ（再送・大きいファイルの再開できる送り方） | `src/drive/api.ts` |
| 合わせ方（つなぎの記録 `.dtxe-drive.json`・MD5 で比べる・送る／取る） | `src/drive/sync.ts`、`src/drive/md5.ts` |
| 保存・自動保存・開くとのつなぎ、状態 | `src/app/driveActions.ts` |
| 画面（ホームのカード・設定・フッター・iPad の保存シート） | `src/ui/DriveUi.tsx` |
| 曲フォルダの見分け方・この曲のファイル | `src/fs/songDir.ts` |
| 大きい曲を初めて送る前に聞く画面 | `src/ui/DriveFirstDialog.tsx` |

つなぎの記録 `.dtxe-drive.json` と `.dtxe-autosave/` は曲フォルダの中に置き、Drive にも ZIP の書き出しにも入れない（`syncedPath()`）。

## Google Cloud の設定

- OAuth クライアント（ウェブ アプリケーション）: `918924939494-oirrr67hcpk8nps7ul494g6m720at5jv.apps.googleusercontent.com`（公開して良い値）
- 承認済みの JavaScript 生成元: `https://dtxeditor.tates.app`（v0.68.0 で独自ドメインに移した。前の `https://check5004.github.io` は、移ったあと前のアドレスの古い版からログインしなくなったら消してよい）
- 承認済みのリダイレクト URI: `https://dtxeditor.tates.app/`（ホーム画面のアプリで小窓が開けないときのページ切り替え用。`src/drive/auth.ts` の `REDIRECT_URI` と同じにする。前の `https://check5004.github.io/dtx-mania-web-editor/` も同じく消してよい）
- スコープは `drive.file` だけ（このアプリが作ったファイルだけ見える。Google の分け方では「機密性の低いスコープ」）。だから審査（確認）は要らず、「確認されていないアプリ」の警告も、100 人までの上限も無い。Google Auth Platform の「データアクセス」にも `drive.file` だけを入れる（機密性の高い・制限付きのスコープを入れると審査が要る。`drive` や `drive.readonly` は制限付き）。
- 公開ステータスは「本番環境」（2026-11-18〜。「対象」→「アプリを公開」）。「テスト」のままだと、テストユーザーに入れた人しかログインできず、許可も 7 日で切れる。「対象」の「OAuth ユーザー数の上限 100」は、どのアプリにも出る表示で、確認の済んでいない機密性の高い・制限付きのスコープを使うときだけかかる（`drive.file` だけなので、かからない）。
- 本番のアプリには、「ブランディング」にホームページ・プライバシーポリシー・利用規約のリンクが要る（v0.59.1〜）。
  - アプリのホームページ: `https://check5004.github.io/dtx-mania-web-editor/`（ホームのいちばん下から下の 2 つへリンクしている。`src/ui/HomeLinks.tsx`。JavaScript の無い紹介ページ `https://dtxeditor.tates.app/about/` からもリンクしている）
  - プライバシーポリシー: `https://check5004.github.io/dtx-mania-web-editor/privacy.html`（`public/privacy.html`）
  - 利用規約: `https://check5004.github.io/dtx-mania-web-editor/terms.html`（`public/terms.html`）
  - 3 つのリンクは、v0.68.0 で独自ドメインに移ったあとも前のアドレスのままにしている（前のアドレスは新しいアドレスへ転送される）。本番のアプリでリンク・アプリ名・ロゴを変えると、ブランドの確認（下）を通して公開するまで下書きのままになるため。確認を頼むときに `https://dtxeditor.tates.app/`・`/privacy.html`・`/terms.html` へ替える。
  - 承認済みドメイン: `check5004.github.io`（今の 3 つのリンクのドメイン。リンクを替えるまで消さない）と `tates.app`。OAuth クライアントの生成元・リダイレクト URI のドメインも、ここに入っていないと保存できないので、アドレスを変えるときは先にここへ足す。
  - アプリのロゴ: アイコンの絵（`scripts/icon-art.mjs` の `iconSvg({ mode: 'maskable' })`。丸く切り抜かれても欠けない）を 120×120 の PNG にした物。本番のアプリで上げるとブランドの確認が要るので、今は入れていない。前に用意した `/mnt/project-files/google-oauth/dtx-web-editor-logo-120.png` は v0.68.0 までの前のアイコンなので、上げるときに今の絵から作り直す。
  - 2 枚とも日本語と English を 1 枚に書き、`?lang=ja|en`・アプリで選んだ言語（localStorage `dtxe.lang`）・ブラウザの言語の順で片方を出す。Service Worker はこの 2 枚を取っておかず、ネットから読む（`skipFile`・`routeOf`）。Drive で読み書きする物・ほかのサービスへ送る物を変えたら、プライバシーポリシーも直して日付を新しくする。
- ブランドの確認（「ブランディング」の「ブランドを確認」→ 通ったら「ブランディングを公開」）はしていない。していないと、Google のログインの画面にはアプリの名前とロゴの代わりにドメイン（`dtxeditor.tates.app`）が出る（使うのには困らない）。v0.68.0 で独自ドメインに移し、`tates.app` は Search Console で確かめてあるので、名前とロゴを出したくなったら確認を頼める（前の `check5004.github.io` は共有のドメインで通りにくかった）。そのときに 3 つのリンクを新しいアドレスへ替え、ロゴを上げる。
- 生成元に無い所（`localhost` など）ではログインできない。開発中に本物の Drive で試すなら、生成元に足す。

## 試験

- `src/drive/sync.test.ts`：偽の Drive（`src/drive/fakeDrive.testutil.ts`、fetch の代わり）で、送る・取る・両方で変わった・自動保存・同じ名前の曲・Drive で消した曲・ログイン切れ・ほかの曲が入ったフォルダ（送らない・取らない・ゴミ箱へ）を確かめる。
- `src/fs/songDir.test.ts`：曲フォルダの見分け方・保存の場所の決め方・移すときに写す／消すファイル。
- 小窓・ページ切り替えのログインと、iPad（ホーム画面のアプリ）での動きは、実機でしか確かめられない。
