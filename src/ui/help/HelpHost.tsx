// ヘルプの窓：キーの一覧（F1・?）・この版で増えたこと・不具合や要望を送る。どの画面からも開ける（App に 1 つだけ置く）。
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { DRUM_LANES } from '../../dtx/model';
import { issueLink, issueTitle } from '../../help/report';
import { catName, CATS, helpKeys, keyCaps, touchHelp, type HelpKey } from '../../help/shortcuts';
import { cmpVer, whatsNew, type NewsGo, type NewsItem } from '../../help/whatsNew';
import { getLang, LANG_NAMES, tr } from '../../i18n';
import { keyLabel, useInputSettings } from '../../input/settings';
import { browserLabel, IS_IOS, IS_IPHONE, PC_OS } from '../../platform';
import { useDevice } from '../../store/device';
import { openSettings, toast, useEditor } from '../../store/editor';
import { closeHelp, closeNewsCard, markNewsSeen, openHelp, unseenNews, useHelp } from '../../store/help';
import { APP_VERSION } from '../../store/pwa';
import { kindForKey } from '../../store/special';
import { openDemoSong } from '../../app/demoSong';
import { manualUrl, REPO_URL } from '../HomeLinks';
import { Icon } from '../icons';
import './help.css';

/** キーの帽子 */
export function Caps({ combo }: { combo: string }) {
  return (
    <span className="hp-caps">
      {keyCaps(combo).map((k, i) => (
        <kbd key={i}>{k}</kbd>
      ))}
    </span>
  );
}

/** 譜面で叩く音（レーンか種類）に決めたキーか。? のキーを自分で決めていれば、Shift を足した音が先 */
const isDrumKey = (code: string) => {
  const s = useEditor.getState();
  return s.screen === 'editor' && s.page === 'chart' && (useInputSettings.getState().keys[code] !== undefined || kindForKey(code) !== null);
};

export function HelpHost() {
  const open = useHelp((s) => s.open);
  const tablet = useDevice((s) => s.tablet);
  const phone = useDevice((s) => s.phone);
  // F1・?：どの画面でもキーの一覧（文字を入れているとき・ほかの窓が開いているときの ? は除く）
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      const w = useHelp.getState().open;
      if (w && e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        closeHelp();
        return;
      }
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const t = e.target as HTMLElement | null;
      const typing = !!t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable);
      if (e.key === 'F1' || (e.key === '?' && !typing && (w || !isDrumKey(e.code)))) {
        if (!w && document.querySelector('.modal-back')) {
          // ほかの窓が出ている間は開かない（F1 でブラウザのヘルプのページも開かない）
          if (e.key === 'F1') e.preventDefault();
          return;
        }
        e.preventDefault();
        e.stopPropagation();
        if (w === 'keys') closeHelp();
        else openHelp('keys');
      }
    };
    window.addEventListener('keydown', h, true);
    return () => window.removeEventListener('keydown', h, true);
  }, []);
  if (!open) return null;
  const cls = `hp-win hp-${open} ${phone ? 'phone' : tablet ? 'tablet' : ''}`;
  return (
    <div className="modal-back hp-back" onMouseDown={(e) => e.target === e.currentTarget && closeHelp()}>
      <div className={cls} role="dialog" aria-modal="true">
        {open === 'keys' ? <KeysWindow /> : open === 'news' ? <NewsWindow /> : <ReportWindow />}
      </div>
    </div>
  );
}

function Head({ icon, title, sub, children }: { icon: ReactNode; title: string; sub?: ReactNode; children?: ReactNode }) {
  const tablet = useDevice((s) => s.tablet);
  return (
    <header className="hp-head">
      <span className="hp-head-i">{icon}</span>
      <span className="hp-head-t">
        <h2>{title}</h2>
        {sub && <span className="lbl ellipsis">{sub}</span>}
      </span>
      {children}
      <button className={tablet ? 't-ib' : 'ib'} onClick={closeHelp} aria-label={tr('閉じる', 'Close')} title={tr('閉じる（Esc）', 'Close (Esc)')}>
        {Icon.close(tablet ? 20 : 16)}
      </button>
    </header>
  );
}

// ---- キーの一覧 ---------------------------------------------------------------------------

const TOUCH_ICONS = { tap: Icon.tap, dbl: Icon.doubleTap, hold: Icon.hold, lift: Icon.liftChip, hand: Icon.hand, pinch: Icon.pinch, two: Icon.twoFinger, pad: Icon.grid, select: Icon.selectBox };

function KeysWindow() {
  const tablet = useDevice((s) => s.tablet);
  const phone = useDevice((s) => s.phone);
  const [tab, setTab] = useState<'touch' | 'keys'>(tablet ? 'touch' : 'keys');
  const [q, setQ] = useState('');
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!tablet) input.current?.focus();
  }, [tablet]);
  const all = useMemo(helpKeys, []);
  const hit = (k: HelpKey) => {
    const w = q.trim().toLowerCase();
    if (!w) return true;
    return [k.text, k.note, k.also, ...k.keys, ...k.keys.map((x) => keyCaps(x).join(''))].some((s) => s?.toLowerCase().includes(w));
  };
  const list = all.filter(hit);
  const showKeys = tab === 'keys' && !phone;
  return (
    <>
      <Head
        icon={Icon.keyboard(18)}
        title={tablet ? tr('操作の一覧', 'Controls') : tr('キーの一覧', 'Keyboard shortcuts')}
        sub={phone ? tr('指の操作', 'Touch') : tablet ? undefined : tr('F1 か ? でいつでも開けます', 'Press F1 or ? any time')}
      >
        {tablet && !phone && (
          <div className="seg t-seg hp-seg" role="tablist">
            <button role="tab" aria-selected={tab === 'touch'} className={tab === 'touch' ? 'on' : ''} onClick={() => setTab('touch')}>
              {tr('指の操作', 'Touch')}
            </button>
            <button role="tab" aria-selected={tab === 'keys'} className={tab === 'keys' ? 'on' : ''} onClick={() => setTab('keys')}>
              {tr('キーボード', 'Keyboard')}
            </button>
          </div>
        )}
        {showKeys && (
          <label className="hp-search">
            {Icon.search(14)}
            <input ref={input} value={q} onChange={(e) => setQ(e.target.value)} placeholder={tr('探す（例: 複製・ループ）', 'Search (e.g. duplicate, loop)')} aria-label={tr('探す', 'Search')} />
            {q && (
              <button onClick={() => setQ('')} aria-label={tr('消す', 'Clear')}>
                {Icon.close(12)}
              </button>
            )}
          </label>
        )}
      </Head>
      <div className="hp-body scroll">
        {showKeys ? (
          <>
            {!q && <LaneKeys />}
            {list.length === 0 && <p className="hp-none">{tr(`「${q}」に合うキーはありません。説明書も見てみてください`, `Nothing matches “${q}”. Try the manual too`)}</p>}
            <div className="hp-cols">
              {CATS.map((c) => {
                const rows = list.filter((k) => k.cat === c);
                if (!rows.length) return null;
                return (
                  <section key={c} className="hp-cat">
                    <h3>{catName(c)}</h3>
                    {rows.map((k) => (
                      <div key={k.id} className="hp-row">
                        <span className="hp-row-t">
                          {k.text}
                          {k.note && <small>{k.note}</small>}
                        </span>
                        <span className="hp-row-k">
                          {k.keys.map((x, i) => (
                            <span key={x}>
                              {i > 0 && <i>/</i>}
                              <Caps combo={x} />
                            </span>
                          ))}
                        </span>
                      </div>
                    ))}
                  </section>
                );
              })}
            </div>
          </>
        ) : (
          <div className="hp-touch">
            {touchHelp(phone).map((t) => (
              <div key={t.id} className="hp-touch-r">
                <span className="hp-touch-i">{TOUCH_ICONS[t.icon](22)}</span>
                <span className="hp-touch-t">
                  <span className="hp-touch-how">{t.how}</span>
                  <b>{t.text}</b>
                  {t.note && <small>{t.note}</small>}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
      <footer className="hp-foot">
        <span className="lbl">{showKeys ? tr('メニューの右に出るキーと同じ一覧です', 'The same keys as shown in the menus') : tr('くわしくは説明書で', 'More in the manual')}</span>
        <span className="grow" />
        <a className={tablet ? 't-btn ghost' : 'btn small ghost'} href={manualUrl()} target="_blank" rel="noreferrer">
          {Icon.book(14)} {tr('説明書を開く', 'Open the manual')} {Icon.external(12)}
        </a>
      </footer>
    </>
  );
}

/** ドラムを打つキー（キー入力・録音・試し打ち）。レーンの並びと色で、今の割り当てを出す */
function LaneKeys() {
  const keys = useInputSettings((s) => s.keys);
  const order = useInputSettings((s) => s.laneOrder);
  const inEditor = useEditor((s) => s.screen === 'editor');
  const keyOf = (lane: number) => Object.entries(keys).find(([, v]) => v === lane)?.[0];
  return (
    <section className="hp-lanes">
      <div className="hp-lanes-h">
        <h3>{tr('ドラムを打つキー', 'Drum keys')}</h3>
        <span className="lbl">{tr('「キー」「録音」のとき。Shift で HHオープン・左バスドラム・リム', 'In Keys and Rec modes. Shift = HH open, left bass drum, rim')}</span>
        <span className="grow" />
        {/* 設定はエディタの中の画面なので、譜面を開いているときだけ */}
        {inEditor && (
          <button
            className="btn small ghost"
            onClick={() => {
              closeHelp();
              openSettings('keys');
            }}
          >
            {Icon.gear(13)} {tr('キーを変える', 'Change keys')}
          </button>
        )}
      </div>
      <div className="hp-lane-row">
        {order.map((lane) => {
          const l = DRUM_LANES[lane];
          const k = keyOf(lane);
          return (
            <span key={l.key} className="hp-lane" style={{ '--lane': l.color } as React.CSSProperties} title={l.name}>
              <b>{k ? keyLabel(k) : '—'}</b>
              <span>{l.key}</span>
            </span>
          );
        })}
      </div>
    </section>
  );
}

// ---- この版で増えたこと ---------------------------------------------------------------------

function goText(go: NewsGo): string {
  return { keys: tr('一覧を開く', 'Open the list'), demo: tr('試す', 'Try it'), report: tr('開く', 'Open') }[go];
}
export function runGo(go: NewsGo) {
  if (go === 'keys') openHelp('keys');
  else if (go === 'report') openHelp('report');
  else {
    closeHelp();
    void openDemoSong(true);
  }
}

function NewsRow({ it, n }: { it: NewsItem; n: number }) {
  return (
    <li>
      <span className="hp-news-n">{n}</span>
      <span className="hp-news-t">
        <b>{it.text}</b>
        {it.sub && <span className="lbl">{it.sub}</span>}
      </span>
      {it.go && (
        <button className="hp-go" onClick={() => runGo(it.go!)}>
          {goText(it.go)}
        </button>
      )}
    </li>
  );
}

function NewsWindow() {
  const list = whatsNew();
  return (
    <>
      <Head icon={Icon.gift(18)} title={tr('この版で増えたこと', "What's new")} sub={tr(`いまは v${APP_VERSION}`, `You have v${APP_VERSION}`)} />
      <div className="hp-body scroll">
        {list.map((n, i) => (
          <section key={n.v} className={`hp-ver ${i === 0 ? 'now' : ''}`}>
            <div className="hp-ver-h">
              <b className="mono">v{n.v}</b>
              <span className="lbl">{n.date.replace(/-/g, '/')}</span>
              {cmpVer(n.v, APP_VERSION) === 0 && <span className="pill">{tr('いまの版', 'This version')}</span>}
            </div>
            <ol>
              {n.items.map((it, j) => (
                <NewsRow key={j} it={it} n={j + 1} />
              ))}
            </ol>
          </section>
        ))}
      </div>
      <footer className="hp-foot">
        <span className="lbl">{tr('小さな直しは GitHub の記録に', 'Small fixes are in the GitHub history')}</span>
        <span className="grow" />
        <a className="btn small ghost" href={`${REPO_URL}/commits/main`} target="_blank" rel="noreferrer">
          {tr('すべての記録', 'Full history')} {Icon.external(12)}
        </a>
      </footer>
    </>
  );
}

/** 更新のあとに一度だけ出す。PC は知らせの並びの上、iPad・iPhone はホームのいちばん上に 1 行（最近の曲と開く所を下へ押さない） */
export function NewsCard({ home = false }: { home?: boolean }) {
  const card = useHelp((s) => s.newsCard);
  const tablet = useDevice((s) => s.tablet);
  const phone = useDevice((s) => s.phone);
  // エディタの上には出さない（更新のあとエディタに戻ったら、次にホームに来たとき）
  const on = useEditor((s) => s.screen === 'home') && card && home === tablet;
  useEffect(() => {
    if (!on) return;
    markNewsSeen();
    // ホームを離れたら、もう出さない（曲を閉じて戻るたびには出さない）
    return useEditor.subscribe((s) => {
      if (s.screen !== 'home') closeNewsCard();
    });
  }, [on]);
  const list = on ? unseenNews() : [];
  if (!list.length) return null;
  const top = list[0];
  const rest = list.length - 1;
  const title = tr(`v${top.v} になりました`, `Updated to v${top.v}`);
  const details = tr('くわしく', 'Details');
  if (home) {
    return (
      <section className="hp-news-row" role="status">
        <span className="hp-news-row-i">{Icon.gift(phone ? 20 : 22)}</span>
        <span className="hp-news-row-t">
          <b>{title}</b>
          <span className="lbl">{top.items.map((it) => it.text).join(tr('・', ' · '))}</span>
          {phone && (
            <button className="hp-news-more" onClick={() => openHelp('news')}>
              {details}
              {Icon.chevronRight(14)}
            </button>
          )}
        </span>
        {!phone && (
          <button className="t-btn" onClick={() => openHelp('news')}>
            {details}
          </button>
        )}
        <button className="t-ib" onClick={closeNewsCard} aria-label={tr('閉じる', 'Close')}>
          {Icon.close(phone ? 18 : 20)}
        </button>
      </section>
    );
  }
  return (
    <section className="toast hp-news-card" role="status">
      <div className="hp-news-card-h">
        <span className="hp-news-card-i">{Icon.gift(16)}</span>
        <b>{title}</b>
        <span className="grow" />
        <button className="toast-close" onClick={closeNewsCard} aria-label={tr('閉じる', 'Close')}>
          ×
        </button>
      </div>
      <ul>
        {top.items.map((it, i) => (
          <li key={i}>
            <b>{it.text}</b>
            {it.sub && <span className="lbl">{it.sub}</span>}
          </li>
        ))}
      </ul>
      <div className="hp-news-card-f">
        {rest > 0 && <span className="lbl">{tr(`ほか ${rest} 版分`, `and ${rest} more`)}</span>}
        <span className="grow" />
        <button className="btn small" onClick={() => openHelp('news')}>
          {details}
        </button>
      </div>
    </section>
  );
}

// ---- 不具合・要望を送る ---------------------------------------------------------------------

type Kind = 'bug' | 'idea' | 'ask';

/** 送る文に付ける物（ここに出している物だけ。曲・譜面・キーは入れない） */
export function envRows(): [string, string][] {
  const d = useDevice.getState();
  const os = PC_OS === 'windows' ? 'Windows' : PC_OS === 'mac' ? 'macOS' : PC_OS === 'linux' ? 'Linux' : IS_IPHONE ? 'iPhone' : IS_IOS ? 'iPad' : 'Android';
  const s = useEditor.getState();
  const screen = s.screen === 'home' ? tr('ホーム', 'Home') : s.screen === 'songs' ? tr('DTXMania の曲', 'DTXMania songs') : s.page === 'chart' ? tr('エディタ', 'Editor') : tr(`エディタ（${s.page}）`, `Editor (${s.page})`);
  return [
    [tr('アプリの版', 'App version'), `v${APP_VERSION}`],
    [tr('ブラウザ', 'Browser'), browserLabel()],
    [tr('端末', 'Device'), `${os} · ${d.phone ? tr('スマホの画面', 'phone layout') : d.tablet ? tr('タブレットの画面', 'tablet layout') : tr('PC の画面', 'desktop layout')}`],
    [tr('窓の大きさ', 'Window size'), `${window.innerWidth} × ${window.innerHeight}`],
    [tr('言語', 'Language'), LANG_NAMES[getLang()]],
    [tr('開いていた画面', 'Screen'), screen],
  ];
}

/** 書きかけの文。窓を閉じても残す（外を押して閉じたとき・GitHub の画面で文が消えたときに、書き直さなくてよいように） */
let draft: { kind: Kind; text: string; withEnv: boolean } = { kind: 'bug', text: '', withEnv: true };

/** いま押した操作の中で写す（このあと別のタブを開くと、クリップボードの API は「見えていない画面」として断ることがある） */
function copyNow(s: string): boolean {
  const el = document.createElement('textarea');
  el.value = s;
  // iPad・iPhone：キーボードを出さない・画面を拡大しない（16px より小さい字の欄は拡大される）・select() だけでは選ばれないことがある
  el.readOnly = true;
  el.style.cssText = 'position:fixed;top:0;left:0;opacity:0;font-size:16px';
  document.body.append(el);
  el.select();
  el.setSelectionRange(0, s.length);
  try {
    return document.execCommand('copy');
  } catch {
    return false;
  } finally {
    el.remove();
  }
}

function ReportWindow() {
  const tablet = useDevice((s) => s.tablet);
  const [kind, setKind] = useState<Kind>(draft.kind);
  const [text, setText] = useState(draft.text);
  const [withEnv, setWithEnv] = useState(draft.withEnv);
  /** 前に書いた文を出している（まだ直していない） */
  const [old, setOld] = useState(draft.text);
  useEffect(() => {
    draft = { kind, text, withEnv };
  }, [kind, text, withEnv]);
  const rows = useMemo(envRows, []);
  const kinds: [Kind, string][] = [
    ['bug', tr('不具合', 'A problem')],
    ['idea', tr('要望', 'An idea')],
    ['ask', tr('質問', 'A question')],
  ];
  const hint = {
    bug: tr('何をしたら、どうなりましたか？\n例：小節をコピーして貼ると、最後の 1 打が消える', 'What did you do, and what happened?\ne.g. After copying and pasting a measure, the last hit disappears'),
    idea: tr('どんなときに、何ができるとうれしいですか？', 'When would you use it, and what should it do?'),
    ask: tr('知りたいことを書いてください', 'What would you like to know?'),
  }[kind];
  const env = withEnv ? `\n\n---\n${rows.map(([a, b]) => `- ${a}: ${b}`).join('\n')}` : '';
  const body = `${text.trim() || hint.split('\n')[0]}${env}`;
  const title = issueTitle(kinds.find(([k]) => k === kind)![1], text);
  const link = issueLink(REPO_URL, title, body);
  // 長い文は GitHub に届かないので、写しておいて Issue の画面で貼ってもらう
  const href = link.fits ? link.url : issueLink(REPO_URL, title, tr('（ここに貼り付けてください。書いた文はコピーしてあります）', '(Paste here. Your text has been copied)')).url;
  const btn = tablet ? 't-btn' : 'btn';
  const copyFailed = () => toast(tr('コピーできませんでした。文を選んで、手でコピーしてください', "Couldn't copy it. Select the text and copy it yourself"), 'error', 6000);
  return (
    <>
      <Head icon={Icon.mail(18)} title={tr('不具合・要望を送る', 'Report a problem or an idea')} sub={tr('作者の GitHub に送ります', "Goes to the author's GitHub")} />
      <div className="hp-body scroll hp-rep">
        <div className={`seg ${tablet ? 't-seg' : ''} hp-rep-kind`} role="radiogroup" aria-label={tr('種類', 'Kind')}>
          {kinds.map(([k, l]) => (
            <button key={k} role="radio" aria-checked={kind === k} className={kind === k ? 'on' : ''} onClick={() => setKind(k)}>
              {l}
            </button>
          ))}
        </div>
        <textarea className="field" rows={5} value={text} onChange={(e) => setText(e.target.value)} placeholder={hint} autoFocus={!tablet} />
        {old && old === text && (
          <p className="lbl hp-rep-old">
            {tr('前に書いた文です。', 'This is what you wrote earlier.')}
            <button
              type="button"
              onClick={() => {
                setText('');
                setOld('');
              }}
            >
              {tr('消して新しく書く', 'Clear it and start over')}
            </button>
          </p>
        )}
        <div className="hp-env">
          <label className="hp-env-h">
            <input type="checkbox" checked={withEnv} onChange={(e) => setWithEnv(e.target.checked)} />
            <b>{tr('調べるための情報も付ける', 'Include details that help')}</b>
            <span className="lbl">{tr('下の 6 つだけ', 'only these six')}</span>
          </label>
          <dl className={withEnv ? '' : 'off'}>
            {rows.map(([a, b]) => (
              <div key={a}>
                <dt>{a}</dt>
                <dd>{b}</dd>
              </div>
            ))}
          </dl>
          <p className="hp-env-no">
            {Icon.shield(13)} {tr('曲名・譜面・音・AI のキーは入りません', 'Never included: song names, charts, audio or AI keys')}
          </p>
        </div>
        <p className={`lbl hp-rep-note ${link.fits ? '' : 'long'}`}>
          {link.fits
            ? tr(
                'GitHub の画面が開き、書いた文が入っています。そこで見直してから送ります。GitHub のアカウントが要り、送った文はだれでも読めます。',
                'GitHub opens with your text filled in, so you can check it before sending. You need a GitHub account, and anyone can read what you send.',
              )
            : tr(
                '文が長いので、GitHub の画面には自動で入りません。下のボタンで文をコピーして開くので、本文の所に貼り付けてから送ってください。GitHub のアカウントが要り、送った文はだれでも読めます。',
                'Your text is too long to fill in automatically. The button below copies it and opens GitHub, so paste it into the description, then send. You need a GitHub account, and anyone can read what you send.',
              )}
        </p>
      </div>
      <footer className="hp-foot">
        <button
          className={`${btn} ghost`}
          onClick={() => {
            const all = `${title}\n\n${body}`;
            const ok = () => toast(tr('文をコピーしました', 'Copied'), 'ok');
            if (copyNow(all)) ok();
            else if (navigator.clipboard) void navigator.clipboard.writeText(all).then(ok, copyFailed);
            else copyFailed();
          }}
        >
          {Icon.copy(14)} {tr('文をコピー', 'Copy the text')}
        </button>
        <span className="grow" />
        <a
          className={`${btn} primary ${text.trim() ? '' : 'disabled'}`}
          aria-disabled={!text.trim()}
          href={text.trim() ? href : undefined}
          target="_blank"
          rel="noreferrer"
          onClick={(e) => {
            if (!text.trim()) return;
            if (!link.fits && !copyNow(body)) {
              e.preventDefault();
              copyFailed();
              return;
            }
            closeHelp();
          }}
        >
          {Icon.github(14)} {link.fits ? tr('GitHub で開く', 'Open on GitHub') : tr('コピーして GitHub を開く', 'Copy and open GitHub')} {Icon.external(12)}
        </a>
      </footer>
    </>
  );
}
