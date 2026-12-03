// PC どうしの同期：ホームの帯（同期した・している・ログインが切れた）、ホームの「Google Drive」のカードの同期の 1 行、
// 設定の「Google Drive」の PC どうしの同期。
import { useMemo, useState } from 'react';
import { pl, tr } from '../../i18n';
import { tokenValid, useDriveAuth } from '../../drive/auth';
import { pickNxPlace, useNxLib } from '../../nxlib/store';
import { openSyncPanel, pcsOf, stopPcSync, syncNow, usePcSync } from '../../sync/store';
import { confirmDialog } from '../dialogs';
import { Icon } from '../icons';
import { updText } from '../nxlib/parts';
import { agoText, hm, otherPcs, pcNames, progressText, runSentence, runSum, runTitle, scopeName, useNow } from './common';
import { openSetup, syncedFolders } from './parts';

/** 帯を閉じた（その同期より新しい同期まで出さない） */
let hiddenAt = 0;

/**
 * ホーム（PC）の上の帯：開いたときの同期の結果・同期中・押すと同期（ログインが切れた・フォルダの許可）・確かめてほしいこと。
 * 押すと同期は、開いたときのいつものことなので、落ち着いた青で 1 つにまとめ、「同期する」1 回でログインと許可を続けて聞く
 */
export function PcSyncBanner() {
  const on = usePcSync((s) => s.settings.on);
  const status = usePcSync((s) => s.status);
  const log = usePcSync((s) => s.log);
  const progress = usePcSync((s) => s.progress);
  const at = usePcSync((s) => s.state.at);
  const error = usePcSync((s) => s.error);
  const pc = usePcSync((s) => s.settings.pc);
  const pcId = usePcSync((s) => s.settings.pcId);
  const pcs = usePcSync(pcsOf);
  const place = useNxLib((s) => !!s.place);
  const perm = useNxLib((s) => s.perm);
  const email = useDriveAuth((a) => a.email);
  const token = useDriveAuth((a) => a.token);
  const [hidden, setHidden] = useState(hiddenAt);
  const now = useNow();
  if (!on) return null;
  const hide = (t: number) => {
    hiddenAt = t;
    setHidden(t);
  };
  const latest = log.find((l) => !l.dry);
  const asks = log[0]?.asks.length ?? 0;
  const prev = at ? tr(`前の同期は ${updText(at)}。`, `Last sync: ${updText(at)}. `) : '';

  if (status === 'busy') {
    const pct = progress && progress.total && progress.phase !== 'list' ? (progress.done / progress.total) * 100 : 0;
    return (
      <section className="ps-ban run" role="status">
        <div className="ps-bh">
          <span className="ps-bi">
            <span className="ps-spin">{Icon.refresh(18)}</span>
          </span>
          <span className="ps-bt">
            <b>{progress?.phase === 'wait' ? progressText(progress) : tr(`同期しています · ${progressText(progress)}`, `Syncing · ${progressText(progress)}`)}</b>
            <span>
              {progress?.song
                ? `${progress.song}${progress.file ? ` · ${progress.file}` : ''}`
                : progress?.phase === 'wait'
                  ? tr('同じ PC で開いているほかの窓・タブ（ホーム画面のアプリなど）が同期しています。終わったら続けます', 'Another window or tab on this PC (such as the home screen app) is syncing. This continues when it finishes')
                  : tr('Drive の変化とこの PC の曲を比べています', 'Comparing changes on Drive with the songs on this PC')}
            </span>
          </span>
        </div>
        <div className="ps-track">
          <i className="n" style={{ width: `${pct}%`, background: 'var(--accent)' }} />
        </div>
        <div className="ps-howto">
          {tr(
            'DTXMania は開いたままで大丈夫です。取り終えた曲から書き込み、遊んでいる曲は次の同期で合わせます。',
            'DTXMania can stay open. Songs are written as they arrive; the one being played is synced next time.',
          )}
        </div>
      </section>
    );
  }
  if ((status === 'auth' || status === 'perm') && hidden !== -1) {
    if (!place) {
      // DTXMania のフォルダを覚えていない（忘れた）：選び直すと続ける
      return (
        <section className="ps-ban wz-daily">
          <div className="ps-bh">
            <span className="ps-bi">{Icon.folder(18)}</span>
            <span className="ps-bt">
              <b>{tr('DTXMania のフォルダを選ぶと、同期を続けます', 'Choose the DTXMania folder to keep syncing')}</b>
              <span>
                {prev}
                {tr('この PC の DTXMania のフォルダ（.exe のある所）か DTXFiles を選んでください。', 'Choose the DTXMania folder on this PC (where its .exe is) or DTXFiles.')}
              </span>
            </span>
            <button className="btn ghost" onClick={() => hide(-1)}>
              {tr('あとで', 'Later')}
            </button>
            <button className="btn primary" onClick={() => void pickNxPlace()}>
              {Icon.folder(14)}
              {tr('フォルダを選ぶ…', 'Choose the folder…')}
            </button>
          </div>
        </section>
      );
    }
    const needAuth = !token || !tokenValid();
    const needPerm = perm !== 'granted';
    const login = email ? tr(`Google のログイン（${email}）`, `Google sign-in (${email})`) : tr('Google のログイン', 'Google sign-in');
    const what =
      needAuth && needPerm
        ? tr(`${login}と、DTXMania のフォルダの許可が続けて出ます。`, `${login} and access to the DTXMania folder are asked one after the other.`)
        : needAuth
          ? tr(`${login}が出ます。`, `${login} is asked.`)
          : tr('DTXMania のフォルダの許可が出ます。', 'Access to the DTXMania folder is asked.');
    const nOther = otherPcs(pcs, { pc, pcId }).length;
    const last = at
      ? nOther
        ? tr(`前の同期は${updText(at)}（ほかの PC ${nOther} 台）。`, `Last sync: ${updText(at)} (${nOther} other ${pl(nOther, 'PC')}). `)
        : tr(`前の同期は${updText(at)}。`, `Last sync: ${updText(at)}. `)
      : '';
    return (
      <section className="ps-ban wz-daily">
        <div className="ps-bh">
          <span className="ps-bi">{Icon.refresh(18)}</span>
          <span className="ps-bt">
            <b>{tr('押すと同期します', 'Press to sync')}</b>
            <span>
              {last}
              {what}
            </span>
          </span>
          <button className="btn ghost" onClick={() => hide(-1)}>
            {tr('あとで', 'Later')}
          </button>
          <button className="btn primary" onClick={syncNow}>
            {Icon.refresh(14)}
            {tr('同期する', 'Sync')}
          </button>
        </div>
        <div className="ps-howto">
          {tr(
            'Chrome で「毎回許可する」を選ぶと、フォルダの許可は次から聞かれません。Google のログインはしばらくすると切れるので、そのときはここで 1 回押します。',
            'Choose "Allow on every visit" in Chrome and folder access won’t be asked again. Google sign-in expires after a while; when it does, press here once.',
          )}
        </div>
      </section>
    );
  }
  if (status === 'error') {
    return (
      <section className="ps-ban warn">
        <div className="ps-bh">
          <span className="ps-bi">{Icon.warn(18)}</span>
          <span className="ps-bt">
            <b>{tr('同期できませんでした', "Couldn't sync")}</b>
            <span>{error}</span>
          </span>
          <button className="btn" onClick={() => openSyncPanel('log')}>
            {tr('記録を見る', 'See the log')}
          </button>
          <button className="btn ps-amber" onClick={syncNow}>
            {tr('もう一度', 'Try again')}
          </button>
        </div>
      </section>
    );
  }
  if (asks) {
    return (
      <section className="ps-ban warn">
        <div className="ps-bh">
          <span className="ps-bi">{Icon.info(18)}</span>
          <span className="ps-bt">
            <b>{tr(`確かめてほしいことが ${asks} 件あります`, `${asks} ${pl(asks, 'thing')} to check`)}</b>
            <span>{tr('答えるまで、その曲・ファイルは合わせずに待ちます。', 'Those songs and files wait until you answer.')}</span>
          </span>
          <button className="btn ps-amber" onClick={() => openSyncPanel('log')}>
            {tr('記録で答える', 'Answer in the log')}
          </button>
        </div>
      </section>
    );
  }
  if (!latest || latest.at <= hidden || now - latest.at > 12 * 3600_000) return null;
  const sum = runSum(latest);
  if (!sum.any) return null;
  const pills: {
    ic: string;
    icon: React.ReactNode;
    t: string;
    n: number;
    dim?: string;
  }[] = [];
  if (sum.newSongs)
    pills.push({
      ic: '',
      icon: Icon.arrowDown(12),
      t: tr('新しい曲', 'New songs'),
      n: sum.newSongs,
    });
  if (sum.chartSongs)
    pills.push({
      ic: '',
      icon: Icon.arrowDown(12),
      t: tr('譜面が新しくなった曲', 'Songs with newer charts'),
      n: sum.chartSongs,
      dim: tr(`（譜面 ${sum.charts}）`, ` (${sum.charts} ${pl(sum.charts, 'chart')})`),
    });
  if (sum.gotSongs)
    pills.push({
      ic: '',
      icon: Icon.arrowDown(12),
      t: tr('ファイルを取った曲', 'Songs with newer files'),
      n: sum.gotSongs,
    });
  if (sum.scoreSongs)
    pills.push({
      ic: '',
      icon: Icon.trophy(12),
      t: tr('成績を取った曲', 'Songs with records got'),
      n: sum.scoreSongs,
    });
  if (sum.sentScoreSongs)
    pills.push({
      ic: 'up',
      icon: Icon.arrowUp(12),
      t: tr('成績を送った曲', 'Songs with records sent'),
      n: sum.sentScoreSongs,
    });
  if (sum.sentSongs)
    pills.push({
      ic: 'up',
      icon: Icon.arrowUp(12),
      t: tr('送った曲', 'Songs sent'),
      n: sum.sentSongs,
    });
  if (sum.mergedSongs)
    pills.push({
      ic: 'merge',
      icon: Icon.merge(12),
      t: tr('成績をまとめた曲', 'Songs with merged records'),
      n: sum.mergedSongs,
      dim: tr('（ほかの PC でも遊んでいた）', ' (also played on another PC)'),
    });
  if (sum.newer)
    pills.push({
      ic: 'merge',
      icon: Icon.history(12),
      t: tr('ほかの PC でも直されていたファイル', 'Files also changed on another PC'),
      n: sum.newer,
      dim: tr('（新しい方に）', ' (newer kept)'),
    });
  if (sum.later)
    pills.push({
      ic: 'up',
      icon: Icon.clock(12),
      t: tr('あとで', 'Later'),
      n: sum.later,
    });
  return (
    <section className="ps-ban">
      <div className="ps-bh">
        <span className="ps-bi">{Icon.checkCircle(18)}</span>
        <span className="ps-bt">
          <b>{tr(`${runTitle(latest.why)} · ${hm(latest.at)}`, `${runTitle(latest.why)} · ${hm(latest.at)}`)}</b>
          <span>
            {runSentence(latest, sum)}
            {sum.newer > 0 &&
              tr(
                'ほかの PC でも直されていたファイルは、新しい方にしました（記録で控えの版に戻せます）。',
                ' Files also changed on another PC were set to the newer one (a backup can be restored from the log).',
              )}
          </span>
        </span>
        <button className="btn" onClick={() => openSyncPanel('log')}>
          {tr('記録を見る', 'See the log')}
        </button>
        <button className="btn" onClick={syncNow}>
          {tr('今すぐ同期', 'Sync now')}
        </button>
        <button className="ib" onClick={() => hide(latest.at)} aria-label={tr('閉じる', 'Close')} title={tr('閉じる', 'Close')}>
          {Icon.close(12)}
        </button>
      </div>
      <div className="ps-sum">
        {pills.map((p) => (
          <span key={p.t} className="ps-sm">
            <span className={`ic ${p.ic}`}>{p.icon}</span>
            {p.t} <b>{p.n}</b>
            {p.dim && <span className="dim">{p.dim}</span>}
          </span>
        ))}
      </div>
      {sum.got && (
        <div className="ps-howto">
          <b>{tr('DTXMania に出すには', 'To see them in DTXMania')}</b>
          <span>{tr('開いているなら', 'If it is open:')}</span>
          <kbd>Config</kbd>
          <span className="arr">→</span>
          <kbd>System</kbd>
          <span className="arr">→</span>
          <kbd>Fast Reload</kbd>
          <span>{tr('これから開くなら、そのまま出ます', 'If you open it later, they are already there')}</span>
        </div>
      )}
    </section>
  );
}

/**
 * ホームの「Google Drive」のカードのいちばん上の行：PC どうしの同期（今日 16:07 に同期 · PC 2 台 · 合わせている曲 3、押すと同期、止まっている、
 * 確かめてほしいこと）と、今すぐ同期・記録・設定。まだなら「同期をはじめる…」（フォルダは同期をはじめる窓の中で選ぶ）。
 * PC の Chrome・Edge でなければ、使える所を書いた点線の行。同期で何が変わったかは、上の帯（同期したあと）と記録で見る
 */
export function PcSyncHomeRow() {
  const supported = useNxLib((s) => s.supported);
  const ready = useNxLib((s) => s.ready);
  const place = useNxLib((s) => !!s.place);
  const songs = useNxLib((s) => s.songs);
  const on = usePcSync((s) => s.settings.on);
  const pc = usePcSync((s) => s.settings.pc);
  const pcId = usePcSync((s) => s.settings.pcId);
  const pcs = usePcSync(pcsOf);
  const status = usePcSync((s) => s.status);
  const at = usePcSync((s) => s.state.at);
  const progress = usePcSync((s) => s.progress);
  const asks = usePcSync((s) => s.log[0]?.asks.length ?? 0);
  const n = useMemo(() => (on ? syncedFolders(songs).n : 0), [on, songs]);
  // 「今日 16:07」を、日が変わったら「昨日」に書き直す
  useNow();
  if (!ready) return null;
  if (!supported) {
    return (
      <div className="ps-home-row na">
        <span className="ps-hr-i">{Icon.pc(15)}</span>
        <span className="ps-hr-t">
          <b>{tr('PC どうしの同期', 'PC sync')}</b>
          <span className="lbl">
            {tr(
              'PC の Chrome・Edge で使えます（DTXMania のフォルダを読み書きするため）。この端末では、曲を 1 曲ずつ Drive から開けます。',
              'Works in Chrome or Edge on a PC (it reads and writes the DTXMania folder). On this device, open songs one at a time from Drive.',
            )}
          </span>
        </span>
      </div>
    );
  }
  if (!on) {
    return (
      <div className="ps-home-row main">
        <span className="ps-hr-i">{Icon.pc(15)}</span>
        <span className="ps-hr-t">
          <b>{tr('PC どうしの同期', 'PC sync')}</b>
          <span className="lbl">
            {tr(
              'DTXMania の曲と成績を、ほかの PC と合わせます（PC は何台でも）。Google のログインから順に案内します。',
              'Keeps your DTXMania songs and records in step with your other PCs (any number). It guides you step by step, starting with Google sign-in.',
            )}
          </span>
        </span>
        <button className="btn small primary" onClick={openSetup}>
          {tr('同期をはじめる…', 'Start syncing…')}
        </button>
      </div>
    );
  }
  const others = otherPcs(pcs, { pc, pcId });
  /** 同期している PC の数（この PC も）と、ほかの PC の名前 */
  const pcText = others.length
    ? tr(`ほかの PC ${others.length} 台（${pcNames(others.map((p) => p.name || '—'))}）`, `${others.length} other ${pl(others.length, 'PC')} (${pcNames(others.map((p) => p.name || '—'))})`)
    : '';
  const press = status === 'auth' || (status === 'perm' && place);
  let cls = 'main';
  let icon: React.ReactNode = Icon.pc(15);
  let text: string;
  let act: { label: string; run: () => void; cls: string; icon?: React.ReactNode } | null = null;
  if (status === 'busy') {
    cls = 'main run';
    icon = <span className="ps-spin">{Icon.refresh(15)}</span>;
    text = progressText(progress);
  } else if (press) {
    text = [tr('押すと同期します', 'Press to sync'), at ? tr(`前の同期は${updText(at)}`, `last sync ${updText(at)}`) : '', others.length ? tr(`ほかの PC ${others.length} 台`, `${others.length} other ${pl(others.length, 'PC')}`) : ''].filter(Boolean).join(' · ');
    act = { label: tr('同期する', 'Sync'), run: syncNow, cls: 'primary' };
  } else if (status === 'perm') {
    cls = 'warn';
    icon = Icon.warn(15);
    text = tr('DTXMania のフォルダを選ぶと、同期を続けます', 'Choose the DTXMania folder to keep syncing');
    act = { label: tr('フォルダを選ぶ…', 'Choose the folder…'), run: () => void pickNxPlace(), cls: 'ps-amber' };
  } else if (status === 'error') {
    cls = 'warn';
    icon = Icon.warn(15);
    text = tr('同期できませんでした', "Couldn't sync");
    act = { label: tr('もう一度', 'Try again'), run: syncNow, cls: 'ps-amber' };
  } else if (asks) {
    cls = 'warn';
    icon = Icon.info(15);
    text = tr(`確かめてほしいことが ${asks} 件あります`, `${asks} ${pl(asks, 'thing')} to check`);
    act = { label: tr('記録で答える', 'Answer in the log'), run: () => openSyncPanel('log'), cls: 'ps-amber' };
  } else {
    text = [at ? tr(`${updText(at)} に同期`, `Synced ${updText(at)}`) : tr('同期を待っています', 'Waiting to sync'), pcText, tr(`合わせている曲 ${n}`, `${n} ${pl(n, 'song')} synced`)].filter(Boolean).join(' · ');
    act = { label: tr('今すぐ同期', 'Sync now'), run: syncNow, cls: '', icon: Icon.refresh(13) };
  }
  return (
    <div className={`ps-home-row ${cls}`}>
      <span className="ps-hr-i">{icon}</span>
      <span className="ps-hr-t">
        <b>
          {tr('PC どうしの同期', 'PC sync')}
          {pc && <span className="pc">{pc}</span>}
        </b>
        <span className="lbl">{text}</span>
      </span>
      {act && (
        <button className={`btn small ${act.cls}`} onClick={act.run}>
          {act.icon}
          {act.label}
        </button>
      )}
      <button className="btn small ghost" onClick={() => openSyncPanel('log')}>
        {tr('記録', 'Log')}
      </button>
      <button className="btn small ghost" onClick={openSetup}>
        {tr('設定', 'Settings')}
      </button>
    </div>
  );
}

/** 設定の「Google Drive」：PC どうしの同期 */
export function PcSyncSettingsCard() {
  const set = usePcSync((s) => s.settings);
  const at = usePcSync((s) => s.state.at);
  const pcs = usePcSync(pcsOf);
  const others = otherPcs(pcs, set).map((p) => p.name);
  const supported = useNxLib((s) => s.supported);
  const songs = useNxLib((s) => s.songs);
  const now = useNow();
  const synced = useMemo(() => syncedFolders(songs), [songs]);
  if (!supported) return null;
  const stop = async () => {
    const ok = await confirmDialog({
      title: tr('PC どうしの同期をやめますか？', 'Stop syncing between PCs?'),
      body: tr(
        'Google Drive の曲と、この PC の曲は、どちらもそのまま残ります。また始めると、続きから合わせます。',
        'The songs on Google Drive and on this PC both stay as they are. Start again to pick up where you left off.',
      ),
      ok: tr('同期をやめる', 'Stop syncing'),
    });
    if (ok) stopPcSync();
  };
  return (
    <section className="card">
      <div className="row" style={{ gap: 10 }}>
        <h3>{tr('PC どうしの同期', 'PC sync')}</h3>
        {set.on && <span className="pill ok">● {set.pc || tr('同期しています', 'On')}</span>}
      </div>
      <p className="lbl">
        {tr(
          'DTXMania の曲を、Google Drive の「DTX Web Editor / DTXFiles」を通して、ほかの PC と合わせます。PC は何台でもよく、どの PC でも作れて遊べます。譜面・音は新しい方に（古い方は控えに 30 日）、成績とゴーストはどの PC の記録もまとめます。アプリを開いたとき・開いている間は 5 分ごと・保存したときに合わせます。',
          'Keeps your DTXMania songs in step with your other PCs through "DTX Web Editor / DTXFiles" on Google Drive. Any number of PCs, and each one can both make and play. Charts and sounds take the newer one (the older is kept as a backup for 30 days); records and ghosts from every PC are merged. It syncs when the app opens, every 5 minutes while open, and when you save.',
        )}
      </p>
      {set.on && (
        <p className="lbl">
          {tr(
            `${scopeName(set)} ${synced.n} 曲 · 前の同期 ${at ? agoText(at, now) : 'まだ'}`,
            `${scopeName(set)}: ${synced.n} ${pl(synced.n, 'song')} · last sync ${at ? agoText(at, now) : 'not yet'}`,
          )}
          {others.length > 0 &&
            tr(` · ほかの PC ${others.length} 台（${pcNames(others)}）`, ` · ${others.length} other ${pl(others.length, 'PC')} (${pcNames(others)})`)}
        </p>
      )}
      <div className="row" style={{ gap: 8 }}>
        {set.on ? (
          <>
            <button className="btn small primary" onClick={() => openSyncPanel('log')}>
              {tr('記録を見る', 'See the log')}
            </button>
            <button className="btn small" onClick={openSetup}>
              {tr('設定を変える…', 'Change settings…')}
            </button>
            <button className="btn small ghost" onClick={() => void stop()}>
              {tr('同期をやめる', 'Stop syncing')}
            </button>
          </>
        ) : (
          <button className="btn small primary" onClick={openSetup}>
            {Icon.cloud(14)}
            {tr('同期をはじめる…', 'Start syncing…')}
          </button>
        )}
      </div>
    </section>
  );
}
