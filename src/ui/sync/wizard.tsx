// PC どうしの同期をはじめる窓（どの入口からもこれ）：① Google にログイン → ② DTXMania のフォルダ → ③ この PC の名前と、送る曲 → ④ 下見して始める → 終わり。
// 上から順に進み、始める前に曲ごとに何が起きるかを見せる（それまで何も書き換えない）。ほかの PC から取るのは、いつも全部で、選ぶのは送る曲だけ。
// 名前は Drive で同期している PC を読んでから、重ならない物を出す。途中でやめても、ログイン（Drive のつなぎ）と選んだフォルダ（DTXMania の曲の場所）は
// 残るので、開き直すと続きから。始めたあとの設定は setup.tsx（送る曲・一緒に合わせるもの・空きの部品は、ここと同じ物）。
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { isJa, pl, tr } from '../../i18n';
import { loadGis, signIn, tokenValid, useDriveAuth } from '../../drive/auth';
import { openNxPage } from '../../nxlib/actions';
import { ensureNxPerm, pickNxPlace, rescanNx, useNxLib } from '../../nxlib/store';
import { bytesText } from '../../nxlib/view';
import { onlyHere, someNames, takeView, type TakeView } from '../../sync/firstPlan';
import { freeChips, freeName, nameChips, twinOf } from '../../sync/names';
import { loadDriveOverview, openSyncPanel, pcsOf, previewFirst, songKey, startFirst, syncNow, usePcSync } from '../../sync/store';
import type { PcInfo, RunReport } from '../../sync/types';
import { privacyUrl } from '../HomeLinks';
import { Icon } from '../icons';
import { otherPcs, pcNames, pcSeenText, progressText, useNow } from './common';
import { PreviewBody, previewAnswers, previewSum, previewWhat } from './first';
import { draftOf, ImportBoxSelect, SendOptions, useDriveSpace, useSendModel, WarnView, WithChecks, type Draft, type Space } from './setup';

type Phase = 'setup' | 'preview' | 'running' | 'done';
type StepState = 'now' | 'done' | 'todo';

/** 名前を 3 つまで並べる（多ければ「ほか 3 曲」） */
function names3(list: readonly string[]): string {
  return someNames(list, 3, (n) => tr(`ほか ${n} 曲`, `${n} more`), tr('・', ', '));
}

function Step({ n, state, title, sum, act, children }: { n: number; state: StepState; title: string; sum?: ReactNode; act?: ReactNode; children?: ReactNode }) {
  return (
    <div className={`wz-st ${state}`} aria-current={state === 'now' ? 'step' : undefined}>
      <span className="wz-n">{state === 'done' ? Icon.check(14) : n}</span>
      <div className="wz-b">
        <div className="wz-h">
          <b>{title}</b>
          {sum && <span className="sum">{sum}</span>}
          {act}
        </div>
        {children}
      </div>
    </div>
  );
}

/** ログインしたアカウントを変える（アカウントを選ぶ所から。操作の中で） */
function pickAccount() {
  void signIn({ action: 'sync', pick: true });
}

export function SyncWizard() {
  // Google Drive
  const token = useDriveAuth((a) => a.token);
  const email = useDriveAuth((a) => a.email);
  const connected = useDriveAuth((a) => a.connected);
  const signingIn = useDriveAuth((a) => a.signingIn);
  // DTXMania のフォルダ
  const supported = useNxLib((s) => s.supported);
  const ready = useNxLib((s) => s.ready);
  const place = useNxLib((s) => s.place);
  const perm = useNxLib((s) => s.perm);
  const scan = useNxLib((s) => s.scan);
  const songs = useNxLib((s) => s.songs);
  // 同期
  const settings = usePcSync((s) => s.settings);
  const overview = usePcSync((s) => s.overview);
  const overviewFor = usePcSync((s) => s.overviewFor);
  const overviewBusy = usePcSync((s) => s.overviewBusy);
  const overviewError = usePcSync((s) => s.overviewError);
  const pcs = usePcSync(pcsOf);
  const preview = usePcSync((s) => s.preview);
  const progress = usePcSync((s) => s.progress);
  const error = usePcSync((s) => s.error);
  const now = useNow();

  const [phase, setPhase] = useState<Phase>('setup');
  const [view, setView] = useState<'steps' | 'warn'>('steps');
  const [pickOpen, setPickOpen] = useState(false);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [compared, setCompared] = useState(false);
  const [report, setReport] = useState<RunReport | null>(null);

  const others = useMemo(() => otherPcs(pcs, settings), [pcs, settings]);
  const ov = overview && overviewFor === email ? overview : null;
  const [d, setD] = useState<Draft>(() => draftOf(settings, others));
  // 名前を自分で決めた（前に決めた名前もそのまま）。まだなら、Drive の PC を読んでから重ならない名前にする
  const [named, setNamed] = useState(!!settings.pc);
  const set = (p: Partial<Draft>) => setD((x) => ({ ...x, ...p }));
  const m = useSendModel(d);
  const space = useDriveSpace();

  // 押したときにすぐ Google の小窓を開けるよう、ログインの部品を先に読む
  useEffect(() => {
    void loadGis();
  }, []);
  // ログインした・アカウントを変えた（開いたときも）：Drive の様子を読む（何も書かない）
  useEffect(() => {
    if (token && tokenValid()) void loadDriveOverview();
  }, [token, email]);
  useEffect(() => {
    if (!named && ov) setD((x) => ({ ...x, pc: freeName(others) }));
  }, [named, ov, others]);

  // この PC の曲の Drive での並び（取る・送るの見積もり）
  const localKeys = useMemo(() => new Set([...m.keys.values()].filter((k): k is string => !!k)), [m.keys]);
  const titleOf = useMemo(() => {
    const t = new Map<string, string>();
    for (const s of m.folders) {
      const k = m.keys.get(songKey(s));
      if (k) t.set(k, s.title || s.path[s.path.length - 1] || k);
    }
    return t;
  }, [m.folders, m.keys]);
  const tv = useMemo(() => (ov ? takeView(ov, localKeys, d.importBox) : null), [ov, localKeys, d.importBox]);
  /** Drive の曲（同じ所の 2 つは 1 曲） */
  const onDrive = useMemo(() => (ov ? takeView(ov, new Set(), d.importBox).fresh : []), [ov, d.importBox]);
  const only = useMemo(() => (ov && m.ready ? onlyHere(localKeys, ov, d.importBox) : []), [ov, m.ready, localKeys, d.importBox]);

  const signedIn = !!token && tokenValid();
  const s1 = connected && !!ov;
  const s2 = supported && !!place && perm === 'granted' && ready && !scan;
  const at: 1 | 2 | 3 | 4 = phase === 'running' ? 4 : !s1 ? 1 : !s2 ? 2 : phase === 'setup' ? 3 : 4;
  const name = d.pc.trim();
  const folderCount = useMemo(() => new Set(songs.map(songKey)).size, [songs]);

  // 下見のあいだにフォルダを選び直した・ログインし直した：③ に戻す
  useEffect(() => {
    if (phase === 'preview' && at < 3) setPhase('setup');
  }, [phase, at]);

  const close = () => openSyncPanel(null);

  /** ③ の「次へ」：設定を残して、何が起きるかを下見する（ログインが切れていれば、操作の中でログインし直してから） */
  const toPreview = () => {
    const p = { ...d, pc: name };
    const login = tokenValid() ? Promise.resolve(true) : signIn({ action: 'sync' });
    setAnswers({});
    setCompared(false);
    setPhase('preview');
    void login.then(async (ok) => {
      if (!ok) {
        setPhase('setup');
        return;
      }
      await previewFirst(p);
      setCompared(true);
    });
  };

  /** ④ の「同期を始める」 */
  const start = () => {
    if (!preview) return;
    const ans = previewAnswers(preview, answers);
    const login = tokenValid() ? Promise.resolve(true) : signIn({ action: 'sync' });
    setPhase('running');
    void login
      .then((ok) => (ok ? startFirst(ans) : null))
      .catch(() => null)
      .then((rep) => {
        setReport(rep);
        setPhase('done');
      });
  };

  if (view === 'warn') {
    return (
      <WarnView
        all={m.totals.all}
        made={m.totals.made}
        space={space}
        onBack={() => setView('steps')}
        onMade={(addBox) => {
          set({ scope: 'made' });
          if (addBox) setPickOpen(true);
          setView('steps');
        }}
        onAll={(noVideo) => {
          set({ scope: 'all', ...(noVideo ? { video: false } : {}) });
          setView('steps');
        }}
      />
    );
  }
  if (phase === 'done') return <DoneView rep={report} pc={name} email={email} others={others} now={now} madeNone={d.scope === 'made' && m.totals.made.n === 0} />;

  // ---- ① Google にログイン ----
  const driveSum = email || tr('つないでいます', 'Connected');
  const changeBtn = (
    <button className="btn small ghost act" disabled={signingIn} onClick={pickAccount}>
      {tr('アカウントを変える', 'Change account')}
    </button>
  );
  let step1: ReactNode;
  if (s1 && at >= 3) {
    const pcText = others.length
      ? tr(`同期している PC ${others.length} 台（${pcNames(others.map((p) => p.name || '—'))}）`, `${others.length} ${pl(others.length, 'PC')} syncing (${pcNames(others.map((p) => p.name || '—'))})`)
      : tr('同期している PC はまだありません', 'No PC syncing yet');
    step1 = <Step n={1} state="done" title={tr('Google にログイン', 'Sign in to Google')} sum={`${driveSum} · ${pcText}`} act={changeBtn} />;
  } else if (s1) {
    step1 = (
      <Step n={1} state="done" title={tr('Google にログイン', 'Sign in to Google')} sum={driveSum} act={changeBtn}>
        <DriveSeen others={others} songs={onDrive} now={now} />
      </Step>
    );
  } else if (signedIn && !overviewError) {
    step1 = (
      <Step
        n={1}
        state="now"
        title={tr('Google にログイン', 'Sign in to Google')}
        sum={
          <>
            <span className="ps-spin">{Icon.refresh(13)}</span>
            {tr(`${driveSum} · Drive で同期している PC と曲を確かめています…`, `${driveSum} · Checking the PCs and songs syncing on Drive…`)}
          </>
        }
        act={changeBtn}
      />
    );
  } else if (signedIn) {
    step1 = (
      <Step n={1} state="now" title={tr('Google にログイン', 'Sign in to Google')} sum={driveSum} act={changeBtn}>
        <div className="wz-hint amber">
          {Icon.warn(14)}
          <span>{tr(`Drive を読めませんでした: ${overviewError}`, `Couldn't read Drive: ${overviewError}`)}</span>
        </div>
        <div className="wz-acts">
          <button className="btn primary" disabled={overviewBusy} onClick={() => void loadDriveOverview()}>
            {Icon.refresh(14)}
            {tr('もう一度', 'Try again')}
          </button>
        </div>
      </Step>
    );
  } else {
    step1 = (
      <Step n={1} state="now" title={tr('Google にログイン', 'Sign in to Google')}>
        <p className="wz-p">
          {connected && email
            ? isJa()
              ? (
                <>
                  前にログインした <b>{email}</b> でログインします。ほかの PC と<b>同じ Google アカウント</b>か確かめてください。Drive に、もう同期している PC と曲があるかを確かめます。
                </>
                )
              : (
                <>
                  Sign in again as <b>{email}</b>. Make sure it is <b>the same Google account</b> as your other PCs. Drive is then checked for PCs and songs already syncing.
                </>
                )
            : isJa()
              ? (
                <>
                  ほかの PC と<b>同じ Google アカウント</b>を選んでください。Drive に、もう同期している PC と曲があるかを確かめます。
                </>
                )
              : (
                <>
                  Choose <b>the same Google account</b> as your other PCs. Drive is then checked for PCs and songs already syncing.
                </>
                )}
        </p>
        <div className="wz-acts">
          <button className="btn primary" disabled={signingIn} onClick={() => void signIn({ action: 'sync' })}>
            {Icon.cloud(15)} {signingIn ? tr('ログインしています…', 'Signing in…') : tr('Google でログイン', 'Sign in with Google')}
          </button>
          {connected && email ? (
            <button className="btn ghost" disabled={signingIn} onClick={pickAccount}>
              {tr('別のアカウントにする', 'Use another account')}
            </button>
          ) : (
            <span className="lbl">{tr('Google のアカウントを選ぶ窓が開きます', 'A window opens to choose your Google account')}</span>
          )}
        </div>
        <div className="wz-lines">
          <div className="wz-line">
            {Icon.info(13)}
            <span>
              {tr('Drive には「DTX Web Editor」フォルダを作り、このアプリが作った物だけを読み書きします。', 'A "DTX Web Editor" folder is made on Drive, and only what this app made is read and written.')}{' '}
              <a href={privacyUrl('google')} target="_blank" rel="noreferrer">
                {tr('データの扱い', 'How your data is handled')}
              </a>
            </span>
          </div>
        </div>
      </Step>
    );
  }

  // ---- ② DTXMania のフォルダ ----
  const placeSum = place ? (
    <>
      {Icon.folder(13)}
      <span className="ellipsis">
        {place.name}
        {place.kind === 'game' ? tr('（ゲームのフォルダ）', ' (game folder)') : ''}
      </span>
      {s2 && tr(` · 曲 ${folderCount}`, ` · ${folderCount} ${pl(folderCount, 'song')}`)}
    </>
  ) : null;
  const repick = (
    <button className="btn small ghost act" onClick={() => void pickNxPlace()}>
      {tr('選び直す', 'Choose again')}
    </button>
  );
  // 曲が 0 で、ゲームのフォルダでも DTXFiles でもない（選び間違えたかもしれない）
  const oddEmpty = !!place && s2 && folderCount === 0 && place.kind === 'dtxfiles' && !/^dtxfiles$/i.test(place.name);
  const oddHint = oddEmpty && (
    <div className="wz-hint amber">
      {Icon.warn(14)}
      <span>
        {tr(
          `「${place!.name}」には曲がありません。Drive の曲は、このフォルダの中に取ってきます。DTXMania のフォルダ（.exe のある所）か DTXFiles か、確かめてください。`,
          `"${place!.name}" has no songs. Songs from Drive will be put inside this folder. Check that it is the DTXMania folder (where its .exe is) or DTXFiles.`,
        )}
      </span>
    </div>
  );
  let step2: ReactNode;
  if (s2) {
    step2 = (
      <Step n={2} state="done" title={tr('DTXMania のフォルダ', 'DTXMania folder')} sum={placeSum} act={repick}>
        {at <= 3 && oddHint}
      </Step>
    );
  } else if (at !== 2) {
    step2 = <Step n={2} state="todo" title={tr('DTXMania のフォルダ', 'DTXMania folder')} sum={placeSum ?? tr('曲を取ってくる場所', 'Where songs are put')} />;
  } else if (!supported) {
    step2 = (
      <Step n={2} state="now" title={tr('DTXMania のフォルダ', 'DTXMania folder')}>
        <div className="wz-hint amber">
          {Icon.warn(14)}
          <span>{tr('この端末では DTXMania のフォルダを読み書きできません。PC の Chrome か Edge で開いてください。', "This device can't read and write the DTXMania folder. Open the app in Chrome or Edge on a PC.")}</span>
        </div>
      </Step>
    );
  } else if (place && perm !== 'granted') {
    step2 = (
      <Step n={2} state="now" title={tr('DTXMania のフォルダ', 'DTXMania folder')} sum={placeSum}>
        <p className="wz-p">
          {tr(`前に選んだ「${place.name}」を読み書きする許可が要ります。`, `Access to read and write "${place.name}", chosen before, is needed.`)}
        </p>
        <div className="wz-acts">
          <button className="btn primary" onClick={() => void ensureNxPerm().then((ok) => ok && void rescanNx())}>
            {Icon.folder(15)} {tr('許可して続ける', 'Allow and continue')}
          </button>
          <button className="btn ghost" onClick={() => void pickNxPlace()}>
            {tr('別のフォルダを選ぶ…', 'Choose another folder…')}
          </button>
          <span className="lbl">{tr('Chrome が読み書きの許可を聞きます', 'Chrome asks for read and write access')}</span>
        </div>
      </Step>
    );
  } else if (place) {
    step2 = (
      <Step
        n={2}
        state="now"
        title={tr('DTXMania のフォルダ', 'DTXMania folder')}
        sum={
          <>
            <span className="ps-spin">{Icon.refresh(13)}</span>
            {scan ? tr(`${place.name} の曲を読んでいます… ${scan.songs} 曲`, `Reading the songs in ${place.name}… ${scan.songs}`) : tr('読んでいます…', 'Reading…')}
          </>
        }
      />
    );
  } else {
    step2 = (
      <Step n={2} state="now" title={tr('DTXMania のフォルダ', 'DTXMania folder')}>
        <p className="wz-p">
          {tr(
            'この PC の DTXMania のフォルダ（.exe のある所）を選びます。Drive の曲は、この中の DTXFiles に取ってきます。DTXFiles を選んでもかまいません。',
            'Choose the DTXMania folder on this PC (where its .exe is). Songs from Drive are put into DTXFiles inside it. Choosing DTXFiles itself is fine too.',
          )}
        </p>
        <div className="wz-acts">
          <button className="btn primary" onClick={() => void pickNxPlace()}>
            {Icon.folder(15)} {tr('フォルダを選ぶ…', 'Choose the folder…')}
          </button>
          <span className="lbl">{tr('選ぶと、Chrome が読み書きの許可を聞きます', 'Chrome then asks for read and write access')}</span>
        </div>
        <div className="wz-lines">
          <div className="wz-line">
            {Icon.info(13)}
            <span>
              {tr(
                'DTXMania をまだ入れていない PC は、先に DTXMania を入れてください。入れたばかりで曲が 0 でもかまいません（Drive の曲を取ってきます）。',
                'If DTXMania is not installed on this PC yet, install it first. A fresh install with no songs is fine (songs come from Drive).',
              )}
            </span>
          </div>
        </div>
      </Step>
    );
  }

  // ---- ③ この PC の名前と、送る曲 ----
  const chips = freeChips(d.pc, others);
  const taken = nameChips().filter((n) => !chips.includes(n));
  const twin = twinOf(name, others);
  const withText = [d.scores && tr('成績とゴースト', 'records and ghosts'), d.video && tr('動画', 'videos')].filter(Boolean).join(tr('・', ' and '));
  const sendSum =
    d.scope === 'all'
      ? tr(`送るのは全部の曲（${m.totals.all.n} 曲）`, `Sending all songs (${m.totals.all.n})`)
      : tr(`送るのは作った曲（いまは ${m.totals.made.n} 曲）`, `Sending songs you made (${m.totals.made.n} now)`);
  let step3: ReactNode;
  if (at < 3) {
    step3 = <Step n={3} state="todo" title={tr('この PC の名前と、送る曲', 'Name of this PC, and what to send')} sum={tr('名前は、ほかの PC と同じにならないように', 'A name different from your other PCs')} />;
  } else if (at > 3) {
    step3 = (
      <Step
        n={3}
        state="done"
        title={tr('この PC の名前と、送る曲', 'Name of this PC, and what to send')}
        sum={`${name} · ${sendSum}${withText ? tr(` · ${withText}も`, ` · with ${withText}`) : ''}`}
        act={
          phase === 'preview' && (
            <button className="btn small ghost act" onClick={() => setPhase('setup')}>
              {tr('変える', 'Change')}
            </button>
          )
        }
      />
    );
  } else {
    const chosen = d.boxes.length + d.songs.length > 0;
    const madeNone = d.scope === 'made' && m.totals.made.n === 0 && !chosen;
    step3 = (
      <Step n={3} state="now" title={tr('この PC の名前と、送る曲', 'Name of this PC, and what to send')}>
        <div className="wz-name">
          <span className="k">{tr('名前', 'Name')}</span>
          <input
            className="ps-field"
            value={d.pc}
            maxLength={20}
            onChange={(e) => {
              setNamed(true);
              set({ pc: e.target.value });
            }}
            aria-label={tr('この PC の名前', 'Name of this PC')}
          />
          {chips.map((n) => (
            <button
              key={n}
              className={`ps-c ${d.pc === n ? 'on' : ''}`}
              onClick={() => {
                setNamed(true);
                set({ pc: n });
              }}
            >
              {n}
            </button>
          ))}
          {taken.length > 0 && (
            <span className="taken">
              {tr(`${taken.join('・')} はほかの PC の名前`, taken.length === 1 ? `${taken[0]} is another PC's name` : `${taken.join(', ')} are other PCs' names`)}
            </span>
          )}
        </div>
        {twin ? (
          <div className="wz-hint amber">
            {Icon.warn(14)}
            <span>
              {tr(
                `ほかの PC にも「${twin.name}」があります（前の同期 ${pcSeenText(twin, now)}）。同期はできますが、記録でどちらの PC か見分けやすいよう、別の名前がおすすめです。`,
                `Another PC is also called "${twin.name}" (last sync ${pcSeenText(twin, now)}). Syncing still works, but a different name makes the log easier to read.`,
              )}
            </span>
          </div>
        ) : null}
        <div className="wz-dirs">
          {tv && <TakeBox tv={tv} ready={m.ready} importBox={d.importBox} onImportBox={(v) => set({ importBox: v })} />}
          <div className="wz-dir up">
            <div className="wz-dh">
              <span className="ar">{Icon.arrowUp(14)}</span>
              {tr('この PC から送る', 'Send from this PC')}
            </div>
            <SendOptions
              d={d}
              set={set}
              m={m}
              onAll={() => setView('warn')}
              pickOpen={pickOpen}
              madeText={madeNone ? tr('いまは送る曲がありません。これから保存した曲を送ります。', 'Nothing to send right now. Songs you save from now on are sent.') : undefined}
              allText={allTextOf(m.ready, m.totals.all.n, only.map((k) => titleOf.get(k) ?? k.split('/').pop() ?? k))}
            />
            {madeNone && onDrive.length === 0 && m.totals.all.n > 0 && (
              <div className="wz-hint">
                {Icon.info(14)}
                <span>
                  {tr(
                    'Drive にもまだ曲がありません。このまま始めると何も送らず、これから保存した曲から合わせます。この PC の曲をほかの PC でも遊ぶなら、「DTXMania の全部の曲」か「曲・BOX を足す…」を選んでください。',
                    'There are no songs on Drive yet either. Starting like this sends nothing and syncs songs you save from now on. To play this PC’s songs on your other PCs, choose "All your DTXMania songs" or "Add songs or BOXes…".',
                  )}
                </span>
              </div>
            )}
            <div className="wz-with">
              <WithChecks d={d} set={set} m={m} short />
            </div>
            <SpaceLine space={space} need={m.need} />
          </div>
        </div>
      </Step>
    );
  }

  // ---- ④ 下見して始める ----
  let step4: ReactNode;
  if (at < 4) {
    step4 = <Step n={4} state="todo" title={tr('下見して始める', 'Preview and start')} sum={tr('曲ごとに何が起きるかを見せます（まだ書き換えません）', 'Shows what happens to each song (nothing changes yet)')} />;
  } else if (phase === 'running') {
    step4 = (
      <Step n={4} state="now" title={tr('下見して始める', 'Preview and start')}>
        <div className="ps-wait">
          <span className="ps-spin">{Icon.refresh(22)}</span>
          <b>{tr(`同期しています · ${progressText(progress)}`, `Syncing · ${progressText(progress)}`)}</b>
          <span className="lbl">{progress?.song ? `${progress.song}${progress.file ? ` · ${progress.file}` : ''}` : ' '}</span>
          <span className="lbl">{tr('閉じても、裏で続けます。終わったら知らせます。', 'You can close this; it carries on and lets you know when it is done.')}</span>
        </div>
      </Step>
    );
  } else if (!compared || (!preview && !error)) {
    step4 = (
      <Step n={4} state="now" title={tr('下見して始める', 'Preview and start')}>
        <div className="ps-wait">
          <span className="ps-spin">{Icon.refresh(22)}</span>
          <b>{tr('Drive の曲とこの PC の曲を比べています…', 'Comparing the songs on Drive with this PC…')}</b>
          <span className="lbl">
            {progressText(progress)}
            {progress?.song ? ` · ${progress.song}` : ''}
          </span>
          <span className="lbl">{tr('まだ何も書き換えません。', 'Nothing is changed yet.')}</span>
        </div>
      </Step>
    );
  } else if (!preview) {
    step4 = (
      <Step n={4} state="now" title={tr('下見して始める', 'Preview and start')}>
        <div className="wz-hint amber">
          {Icon.warn(14)}
          <span>{tr(`比べられませんでした: ${error}`, `Couldn't compare: ${error}`)}</span>
        </div>
        <div className="wz-acts">
          <button className="btn primary" onClick={toPreview}>
            {Icon.refresh(14)}
            {tr('もう一度', 'Try again')}
          </button>
        </div>
      </Step>
    );
  } else {
    step4 = (
      <Step n={4} state="now" title={tr('下見して始める', 'Preview and start')}>
        <p className="wz-p">
          {tr(
            `この PC（${name}）の DTXMania の曲 ${folderCount} 曲と、${email || 'Google'} の Drive の曲を比べました。まだ何も書き換えていません。`,
            `Compared the ${folderCount} DTXMania ${pl(folderCount, 'song')} on this PC (${name}) with the songs on ${email || 'Google'}'s Drive. Nothing has changed yet.`,
          )}
        </p>
        <PreviewBody preview={preview} answers={answers} onAnswer={(id, v) => setAnswers((x) => ({ ...x, [id]: v }))} />
      </Step>
    );
  }

  // ---- 下のボタン ----
  let foot: ReactNode;
  if (phase === 'running') {
    foot = (
      <>
        <span className="lbl">{tr('はじめの同期が終わると、ここに取った物・送った物を出します。', 'When the first sync finishes, what was got and sent shows here.')}</span>
        <button className="btn" onClick={close}>
          {tr('閉じる', 'Close')}
        </button>
      </>
    );
  } else if (at === 4) {
    const what = preview ? previewWhat(preview) : '';
    foot = (
      <>
        <span className="lbl">{tr('同期のあとは、アプリを開いている間 5 分ごとと、曲を保存したときに合わせます。', 'After this, syncing happens every 5 minutes while the app is open, and when you save a song.')}</span>
        <button className="btn ghost" onClick={close}>
          {tr('やめる', 'Cancel')}
        </button>
        <button className="btn" onClick={() => setPhase('setup')}>
          {tr('戻る', 'Back')}
        </button>
        <button className="btn primary" disabled={!preview || !compared} onClick={start}>
          {what ? tr(`同期を始める（${what}）`, `Start syncing (${what})`) : tr('同期を始める', 'Start syncing')}
        </button>
      </>
    );
  } else if (at === 3) {
    foot = (
      <>
        <span className="lbl">{tr('まだ何も書き換えていません。次で、曲ごとに何が起きるかを見せます。', 'Nothing has changed yet. Next, see what happens to each song.')}</span>
        <button className="btn ghost" onClick={close}>
          {tr('やめる', 'Cancel')}
        </button>
        <button className="btn primary" disabled={!name || !m.ready} onClick={toPreview}>
          {tr('次へ：何が起きるか見る', 'Next: see what happens')}
        </button>
      </>
    );
  } else {
    foot = (
      <>
        <span className="lbl">{tr('途中でやめても、ログインと選んだフォルダは覚えています。', 'If you stop partway, the sign-in and the chosen folder are remembered.')}</span>
        <button className="btn ghost" onClick={close}>
          {tr('やめる', 'Cancel')}
        </button>
      </>
    );
  }

  return (
    <div className={`ps-modal wz ${at === 4 && phase !== 'running' && preview ? 'wide' : ''}`} role="dialog" aria-modal="true" aria-label={tr('PC どうしの同期をはじめる', 'Start syncing between PCs')}>
      <div className="ps-mh">
        <span className="ps-mi">{Icon.cloud(20)}</span>
        <div className="grow">
          <h2>{tr('PC どうしの同期をはじめる', 'Start syncing between PCs')}</h2>
          <p>
            {tr(
              'DTXMania の曲と成績を、Google Drive を通して、ほかの PC と合わせます（PC は何台でも、どれでも作れて遊べます）。上から順に進むと、始める前に何が起きるかを見せます。それまで何も書き換えません。',
              'Keeps your DTXMania songs and records in step with your other PCs through Google Drive (any number of PCs, and each can make and play). Go through the steps from the top to see what will happen before it starts. Nothing changes until then.',
            )}
          </p>
        </div>
        <button className="ib" onClick={close} aria-label={tr('閉じる', 'Close')} title={tr('閉じる', 'Close')}>
          {Icon.close(14)}
        </button>
      </div>
      <div className="wz-steps">
        {step1}
        {step2}
        {step3}
        {step4}
      </div>
      <div className="ps-foot">{foot}</div>
    </div>
  );
}

/** 「DTXMania の全部の曲」の説明（この PC にしか無い曲も送る） */
function allTextOf(ready: boolean, all: number, onlyTitles: readonly string[]): string | undefined {
  if (!ready) return undefined;
  if (all === 0) return tr('この PC の DTXMania には、まだ曲がありません。', 'There are no songs in DTXMania on this PC yet.');
  if (!onlyTitles.length) return tr('この PC の曲は、どれも Drive にもあります。選ぶと、大きさと Drive の空きを確かめます。', 'Every song on this PC is on Drive too. Choosing it checks the size against your free Drive space.');
  const n = onlyTitles.length;
  return tr(
    `この PC にしか無い ${n} 曲（${names3(onlyTitles)}）も送ります。選ぶと、大きさと Drive の空きを確かめます。`,
    `The ${n} ${pl(n, 'song')} only on this PC (${names3(onlyTitles)}) are sent too. Choosing it checks the size against your free Drive space.`,
  );
}

/** ① のあと：この Drive で同期している PC と曲（まだ同期が無ければ、アカウントが違うかもしれないと知らせる） */
function DriveSeen({ others, songs, now }: { others: readonly PcInfo[]; songs: readonly { bytes: number }[]; now: number }) {
  const bytes = songs.reduce((a, s) => a + s.bytes, 0);
  const n = songs.length;
  const songText =
    n > 0 &&
    (isJa() ? (
      <span>
        · 曲 <span className="wz-num">{n}</span>
        {bytes > 0 && `（${bytesText(bytes)}）`}
        {others.length > 0 && 'と成績'}
      </span>
    ) : (
      <span>
        · <span className="wz-num">{n}</span> {pl(n, 'song')}
        {bytes > 0 && ` (${bytesText(bytes)})`}
        {others.length > 0 && ' and records'}
      </span>
    ));
  if (others.length === 0) {
    return (
      <>
        <div className="wz-drive">
          {n > 0
            ? tr('この Drive で同期している PC は、まだありません。この PC から同期を始めます。', 'No PC syncs with this Drive yet. Syncing starts from this PC.')
            : tr('この Drive には、まだ同期がありません。この PC から同期を始めます。', 'There is no sync on this Drive yet. Syncing starts from this PC.')}
          {n > 0 && (
            <span>
              {tr('Drive にある曲', 'Songs on Drive')} {songText}
            </span>
          )}
        </div>
        <div className="wz-hint amber">
          {Icon.warn(14)}
          <span>
            {tr(
              'ほかの PC で同期しているはずなら、そちらとアカウントが違うかもしれません。ほかの PC のホームの Google Drive のカードに、つないでいるアカウントが出ています。',
              'If another PC should already be syncing, it may use a different account. The Google Drive card on that PC’s home shows the account it is connected to.',
            )}
          </span>
        </div>
      </>
    );
  }
  const shown = others.slice(0, 3);
  return (
    <div className="wz-drive">
      {tr('この Drive で同期している PC', 'PCs syncing with this Drive')}
      {shown.map((p) => (
        <span key={p.id || p.name} className="wz-pcb">
          {Icon.pc(13)}
          <b>{p.name || '—'}</b>
          <span className="w">{pcSeenText(p, now)}</span>
        </span>
      ))}
      {others.length > shown.length && tr(`ほか ${others.length - shown.length} 台`, `and ${others.length - shown.length} more`)}
      {songText}
    </div>
  );
}

/** ③ の「ほかの PC から取る」（いつも全部）：新しい曲・同じ場所にある曲・iPad などで作った曲を入れる所 */
function TakeBox({ tv, ready, importBox, onImportBox }: { tv: TakeView; ready: boolean; importBox: string; onImportBox: (v: string) => void }) {
  const inBox = tv.fresh.filter((d) => d.lib);
  const sameNames = tv.same.map((d) => d.title);
  const outNames = tv.outside.map((d) => d.title);
  let body: ReactNode;
  if (!ready) body = tr('この PC の曲と比べています…', 'Comparing with the songs on this PC…');
  else if (!tv.fresh.length && !tv.same.length)
    body = tr('Drive にはまだ曲がありません。ほかの PC が送った曲は、これからの同期で全部この PC に取ってきます。', 'There are no songs on Drive yet. Whatever your other PCs send comes to this PC in later syncs.');
  else
    body = isJa() ? (
      <>
        Drive にある曲は、全部この PC の DTXMania に取ってきます。
        {inBox.length > 0 && (
          <>
            <b>新しい曲 {inBox.length}</b>（{names3(inBox.map((d) => d.title))}）は Drive と同じ BOX に入れます。
          </>
        )}
        {sameNames.length > 0 && (
          <>
            この PC にも同じ場所にある <b>{sameNames.length > 2 ? `${sameNames.length} 曲` : sameNames.join('・')}</b>
            {sameNames.length > 2 ? `（${names3(sameNames)}）` : ' '}は、ファイルごとに比べて新しい方にし、成績はまとめます。
          </>
        )}
      </>
    ) : (
      <>
        Every song on Drive comes into DTXMania on this PC.{' '}
        {inBox.length > 0 && (
          <>
            <b>
              {inBox.length} new {pl(inBox.length, 'song')}
            </b>{' '}
            ({names3(inBox.map((d) => d.title))}) go into the same BOX as on Drive.{' '}
          </>
        )}
        {sameNames.length > 0 && (
          <>
            <b>{sameNames.length > 2 ? `${sameNames.length} songs` : sameNames.join(', ')}</b>
            {sameNames.length > 2 && ` (${names3(sameNames)})`}, also in the same place here, {sameNames.length === 1 ? 'is' : 'are'} compared file by file to keep the newer one, and records are merged.
          </>
        )}
      </>
    );
  return (
    <div className="wz-dir">
      <div className="wz-dh">
        <span className="ar">{Icon.arrowDown(14)}</span>
        {tr('ほかの PC から取る', 'Get from your other PCs')}
        <span className="fixed">{tr('いつも全部', 'Always everything')}</span>
        {ready && tv.bytes > 0 && (
          <span className="sz">{tv.same.length ? tr(`新しい曲 ${bytesText(tv.bytes)}`, `New songs ${bytesText(tv.bytes)}`) : bytesText(tv.bytes)}</span>
        )}
      </div>
      <p>{body}</p>
      {ready && outNames.length > 0 && (
        <div className="wz-box">
          {Icon.info(13)}
          <span>
            {tr(
              `iPad などで作った曲 ${outNames.length}（${names3(outNames)}。Drive の BOX の外）は`,
              `${outNames.length} ${pl(outNames.length, 'song')} made on an iPad and so on (${names3(outNames)}, outside any BOX on Drive) go into`,
            )}
          </span>
          <ImportBoxSelect value={importBox} onChange={onImportBox} />
          {isJa() && <span>に入れます</span>}
        </div>
      )}
    </div>
  );
}

/** ③ の Drive の空き（1 行。足りなければ赤） */
function SpaceLine({ space, need }: { space: Space; need: number }) {
  if (space === undefined) return <div className="wz-space">{tr('Drive の空きを読んでいます…', 'Reading your free Drive space…')}</div>;
  if (space === null) return null;
  if (space.limit === null) return <div className="wz-space">{tr(`上限のない Drive です（使っている ${bytesText(space.usage)}）`, `Your Drive has no limit (${bytesText(space.usage)} used)`)}</div>;
  const free = Math.max(0, space.limit - space.usage);
  const over = Math.max(0, need - free);
  const whole = Math.max(space.limit, space.usage + need);
  const w = (n: number) => `${(Math.max(0, n) / whole) * 100}%`;
  return (
    <div className="wz-space">
      <span>{tr('Drive の空き', 'Free on Drive')}</span>
      <div className="ps-track">
        <i className="o" style={{ width: w(space.usage) }} />
        <i className="n" style={{ width: w(Math.min(need, free)) }} />
        {over > 0 && <i className="x" style={{ width: w(over) }} />}
      </div>
      {over > 0 ? (
        <span className="bad">{tr(`入りません（あと ${bytesText(over)}）`, `Won't fit (${bytesText(over)} short)`)}</span>
      ) : isJa() ? (
        <span>
          同期のあと <b>{bytesText(free - need)}</b>（{bytesText(space.limit)} のうち）
        </span>
      ) : (
        <span>
          <b>{bytesText(free - need)}</b> left after syncing (of {bytesText(space.limit)})
        </span>
      )}
    </div>
  );
}

/** 終わり：取った・送った物と、これからのこと（始められなかったら、そのわけと続け方） */
function DoneView({ rep, pc, email, others, now, madeNone }: { rep: RunReport | null; pc: string; email: string; others: readonly PcInfo[]; now: number; madeNone: boolean }) {
  const status = usePcSync((s) => s.status);
  const error = usePcSync((s) => s.error);
  const close = () => openSyncPanel(null);
  if (!rep || rep.error) {
    const why =
      rep?.error ??
      (status === 'auth'
        ? tr('Google のログインが切れました。', 'Your Google sign-in expired.')
        : status === 'perm'
          ? tr('DTXMania のフォルダの許可が要ります。', 'Access to the DTXMania folder is needed.')
          : error || tr('同期の途中で止まりました。', 'The sync stopped partway.'));
    return (
      <div className="ps-modal wz" role="dialog" aria-modal="true" aria-label={tr('同期が終わりませんでした', "The sync didn't finish")}>
        <div className="ps-mh">
          <span className="ps-mi amber">{Icon.warn(20)}</span>
          <div className="grow">
            <h2>{tr('同期が終わりませんでした', "The sync didn't finish")}</h2>
            <p>
              {why}{' '}
              {tr(
                '設定は残してあり、同期は始まっています。「今すぐ同期」か、ホームの上の帯の「同期する」で続けます。',
                'The settings are kept and syncing is on. Continue with "Sync now", or "Sync" in the bar at the top of the home screen.',
              )}
            </p>
          </div>
        </div>
        <div className="ps-foot">
          <span className="lbl" />
          <button className="btn ghost" onClick={() => openSyncPanel('log')}>
            {tr('記録を見る', 'See the log')}
          </button>
          <button className="btn" onClick={close}>
            {tr('閉じる', 'Close')}
          </button>
          <button
            className="btn primary"
            onClick={() => {
              close();
              syncNow();
            }}
          >
            {Icon.refresh(14)}
            {tr('今すぐ同期', 'Sync now')}
          </button>
        </div>
      </div>
    );
  }
  const sum = previewSum(rep);
  const newOnes = rep.songs.filter((s) => s.where === 'none' && s.got.length).map((s) => s.title);
  const fileSongs = rep.songs.filter((s) => s.where !== 'none' && s.got.length);
  const fileCount = fileSongs.reduce((a, s) => a + s.got.length, 0);
  const scoreGot = rep.songs.reduce((a, s) => a + s.scoresGot.length + s.merged.length, 0);
  const sentSongs = rep.songs.filter((s) => s.sent.length).map((s) => s.title);
  const later = rep.songs.reduce((a, s) => a + s.later.length, 0);
  const gotLine = [
    newOnes.length ? tr(`新しい曲 ${newOnes.length}（${names3(newOnes)}）`, `${newOnes.length} new ${pl(newOnes.length, 'song')} (${names3(newOnes)})`) : '',
    fileSongs.length === 1
      ? tr(`${fileSongs[0].title} のファイル ${fileCount}`, `${fileCount} ${pl(fileCount, 'file')} of ${fileSongs[0].title}`)
      : fileSongs.length
        ? tr(`${fileSongs.length} 曲のファイル ${fileCount}`, `${fileCount} ${pl(fileCount, 'file')} in ${fileSongs.length} songs`)
        : '',
    scoreGot ? tr(`成績 ${scoreGot} 譜面`, `records for ${scoreGot} ${pl(scoreGot, 'chart')}`) : '',
  ]
    .filter(Boolean)
    .join(' · ');
  const sentLine = [
    sentSongs.length ? tr(`曲 ${sentSongs.length}（${names3(sentSongs)}）`, `${sentSongs.length} ${pl(sentSongs.length, 'song')} (${names3(sentSongs)})`) : '',
    sum.scoreSent ? tr(`成績 ${sum.scoreSent} 譜面`, `records for ${sum.scoreSent} ${pl(sum.scoreSent, 'chart')}`) : '',
  ]
    .filter(Boolean)
    .join(' · ');
  return (
    <div className="ps-modal wz" role="dialog" aria-modal="true" aria-label={tr('同期しました', 'Synced')}>
      <div className="ps-mh">
        <span className="ps-mi">{Icon.checkCircle(20)}</span>
        <div className="grow">
          <h2>{tr('同期しました', 'Synced')}</h2>
          <p>
            {tr(
              `この PC（${pc}）の DTXMania と、${email || 'Google'} の Drive がそろいました。ほかの PC とも、この Drive を通して合います。`,
              `DTXMania on this PC (${pc}) and ${email || 'Google'}'s Drive are now in step. Your other PCs sync through this Drive too.`,
            )}
          </p>
        </div>
        <button className="ib" onClick={close} aria-label={tr('閉じる', 'Close')} title={tr('閉じる', 'Close')}>
          {Icon.close(14)}
        </button>
      </div>
      <div className="wz-drive">
        <span className="wz-pcb me">
          {Icon.pc(13)}
          <b>{pc}</b>
          <span className="w">{tr('この PC', 'this PC')}</span>
        </span>
        <span className="arr">⇄</span>
        <span className="wz-pcb drive">
          {Icon.cloud(13)}
          Google Drive
        </span>
        {others.length > 0 && <span className="arr">⇄</span>}
        {others.slice(0, 3).map((p) => (
          <span key={p.id || p.name} className="wz-pcb">
            {Icon.pc(13)}
            <b>{p.name || '—'}</b>
            <span className="w">{pcSeenText(p, now)}</span>
          </span>
        ))}
        {others.length > 3 && tr(`ほか ${others.length - 3} 台`, `and ${others.length - 3} more`)}
      </div>
      <div className="wz-done">
        <div className="wz-res">
          <span className="h">
            <span className="ps-ei down">{Icon.arrowDown(13)}</span>
            {tr('取った', 'Got')}
          </span>
          <span className="v">{bytesText(sum.gotBytes)}</span>
          <span className="s">{gotLine || tr('取る物はありませんでした', 'Nothing to get')}</span>
        </div>
        <div className="wz-res">
          <span className="h">
            <span className="ps-ei up">{Icon.arrowUp(13)}</span>
            {tr('送った', 'Sent')}
          </span>
          <span className="v">{bytesText(sum.sentBytes)}</span>
          <span className="s">
            {sentLine ||
              (madeNone
                ? tr('このアプリで作った・直した曲を保存すると、その曲を送ります', 'Songs you make or fix in this app are sent when you save them')
                : tr('送る物はありませんでした', 'Nothing to send'))}
          </span>
        </div>
      </div>
      {(later > 0 || rep.asks.length > 0) && (
        <div className="wz-hint amber">
          {Icon.info(14)}
          <span>
            {later > 0 &&
              tr(
                `DTXMania で開いていて書けなかったファイル ${later} は、次の同期で合わせます。`,
                `${later} ${pl(later, 'file')} open in DTXMania couldn't be written; they are synced next time. `,
              )}
            {rep.asks.length > 0 && tr(`確かめてほしいことが ${rep.asks.length} 件あります。記録で答えてください。`, `${rep.asks.length} ${pl(rep.asks.length, 'thing')} to check. Answer them in the log.`)}
          </span>
        </div>
      )}
      <div className="wz-next">
        <div>
          <h4>
            {Icon.play(14)}
            {tr('DTXMania で遊ぶ', 'Play in DTXMania')}
          </h4>
          <p>
            {tr(
              'DTXMania を開いているなら、Config → System の「Fast Reload」で、取った曲が選曲に出ます（開き直しても出ます）。',
              'If DTXMania is open, "Fast Reload" in Config → System shows the songs you got in song select (so does restarting it).',
            )}
          </p>
        </div>
        <div>
          <h4>
            {Icon.refresh(14)}
            {tr('これから合わせるとき', 'Syncing from now on')}
          </h4>
          <p>
            {isJa() ? (
              <>
                アプリを開いている間は 5 分ごとと、曲を保存したとき。閉じている間は合わせません。次に開いたとき、Google のログインが切れていたら、上の帯の <b>同期する</b> を 1 回押します（フォルダの許可も一緒に）。
              </>
            ) : (
              <>
                Every 5 minutes while the app is open, and when you save a song. Nothing syncs while it is closed. Next time you open it, if the Google sign-in has expired, press <b>Sync</b> in the bar at the top once (folder access is asked at the same time).
              </>
            )}
          </p>
        </div>
      </div>
      <div className="ps-foot">
        <span className="lbl" />
        <button className="btn ghost" onClick={() => openSyncPanel('log')}>
          {tr('記録を見る', 'See the log')}
        </button>
        <button
          className="btn"
          onClick={() => {
            close();
            void openNxPage();
          }}
        >
          {tr('DTXMania の曲を見る', 'See DTXMania songs')}
        </button>
        <button className="btn primary" onClick={close}>
          {tr('閉じる', 'Close')}
        </button>
      </div>
    </div>
  );
}
