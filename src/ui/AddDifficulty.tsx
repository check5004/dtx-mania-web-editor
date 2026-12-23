// 難易度を足す窓（難易度のタブの「＋」）と、タブの右クリックのメニュー、「名前を付けて保存」の窓。中身は src/app/addDifficulty.ts。
import { useEffect, useMemo, useRef, useState } from 'react';
import { tr } from '../i18n';
import { addDifficulty, addFileName, deleteReach, listInSetDef, readSlots, removeDifficulty, unlistedCharts, type SlotRow, type SlotState } from '../app/addDifficulty';
import { switchDifficulty } from '../app/fileActions';
import type { Difficulty } from '../gen/simplify';
import { SLOTS, slotOf, slotRank, type Slot } from '../gen/targets';
import { useDevice } from '../store/device';
import { openPage, toast, useEditor } from '../store/editor';
import { initGen, selectDiff } from '../store/gen';
import { confirmDialog, customDialog } from './dialogs';
import { Icon } from './icons';
import './addDifficulty.css';

const UP: readonly Slot[] = [...SLOTS].reverse();
const cls = (s: Slot) => ({ BASIC: 'bsc', ADVANCED: 'adv', EXTREME: 'ext', MASTER: 'mas' })[s];

export function openAddDifficulty(): void {
  void readSlots().then((st) => customDialog<true>((done) => <AddBody st={st} done={done} />, { className: 'ad-win' }));
}

/** はじめに選んでおく難易度：開いている譜面のすぐ下の空き。無ければすぐ上の空き */
function firstFree(rows: readonly SlotRow[], cur: Slot): Slot | null {
  const free = rows.filter((r) => !r.file && r.slot !== cur).map((r) => r.slot);
  const below = free.filter((s) => slotRank(s) > slotRank(cur)).sort((a, b) => slotRank(a) - slotRank(b));
  return below[0] ?? free.sort((a, b) => slotRank(b) - slotRank(a))[0] ?? null;
}

type From = 'copy' | 'empty' | 'ai';

function AddBody({ st, done }: { st: SlotState; done: (v: true | null) => void }) {
  const tablet = useDevice((s) => s.tablet);
  const phone = useDevice((s) => s.phone);
  const folder = useEditor((s) => s.folder);
  const file = useEditor((s) => s.meta.fileName);
  const title = useEditor((s) => s.doc.fields['TITLE']);
  // 開いている譜面の難易度が分からないとき（new.dtx など）は、ここで決めて一緒に載せる
  const [cur, setCur] = useState<Slot>(st.current ?? 'MASTER');
  const [slot, setSlot] = useState<Slot | null>(() => firstFree(st.rows, st.current ?? 'MASTER'));
  const [from, setFrom] = useState<From>('copy');
  const [busy, setBusy] = useState(false);
  const full = slot === null;
  // set.def に載っていない譜面を選んだ：足すのではなく、その譜面を載せる
  const picked = st.rows.find((r) => r.slot === slot);
  const listing = picked?.unlisted && picked.file ? picked.file : null;
  // AI難易度生成は、開いている譜面より下の難易度だけ
  const aiOk = !!slot && slot !== 'MASTER' && slotRank(slot) > slotRank(cur);
  const how: From = from === 'ai' && !aiOk ? 'copy' : from;
  const name = useMemo(() => (folder && slot ? addFileName(folder, file, slot) : ''), [folder, file, slot]);
  const btn = tablet ? 't-btn' : 'btn';
  const go = async () => {
    if (!slot) return;
    if (listing) {
      done(true);
      await listChart(listing, slot);
      return;
    }
    if (how === 'ai') {
      done(true);
      openPage('ai');
      await initGen();
      selectDiff(slot as Difficulty);
      return;
    }
    setBusy(true);
    done(true);
    await addDifficulty({ slot, from: how, sourceSlot: cur });
  };
  const curName = st.current ?? cur;
  return (
    <form
      className={`ad ${phone ? 'phone' : tablet ? 'tablet' : ''}`}
      onSubmit={(e) => {
        e.preventDefault();
        void go();
      }}
    >
      <header className="ad-head">
        <span className="ad-head-t">
          <h2>{tr('難易度を足す', 'Add a difficulty')}</h2>
          <span className="lbl ellipsis">{title}</span>
        </span>
        <button type="button" className={tablet ? 't-ib' : 'ib'} onClick={() => done(null)} aria-label={tr('閉じる', 'Close')}>
          {Icon.close(tablet ? 20 : 16)}
        </button>
      </header>
      <div className="ad-body ad-two scroll">
        <section>
          <h3>{tr('どの難易度を', 'Which difficulty')}</h3>
          <div className="ad-slots" role="radiogroup" aria-label={tr('どの難易度を', 'Which difficulty')}>
            {st.rows.map((r) => {
              const here = r.current || (!st.current && r.slot === cur);
              const used = !!r.file || here;
              return (
                <div key={r.slot} className="ad-slot-w">
                  <button type="button" role="radio" aria-checked={slot === r.slot} className={`ad-slot ${cls(r.slot)} ${used && !r.unlisted ? 'used' : ''} ${slot === r.slot ? 'on' : ''}`} disabled={used && !r.unlisted} onClick={() => setSlot(r.slot)}>
                    <b>{r.slot}</b>
                    {used ? <span className="mono">{r.level != null ? `Lv ${r.level.toFixed(2)}` : (r.file ?? file)}</span> : <span>{tr('空き', 'Free')}</span>}
                    <small>{r.unlisted ? tr('set.def に無い', 'Not in set.def') : here ? tr('いまの譜面', 'This chart') : used ? tr('もうある', 'Already there') : ' '}</small>
                  </button>
                  {r.file && !here && (
                    <button type="button" className="ad-slot-x" onClick={() => void removeAndBack(r.file!, r.slot)} aria-label={tr(`${r.slot} を消す…`, `Delete ${r.slot}…`)} title={tr(`${r.slot}（${r.file}）を消す…`, `Delete ${r.slot} (${r.file})…`)}>
                      {Icon.trash(tablet ? 17 : 14)}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
          {!st.current && (
            <label className="ad-cur lbl">
              {tr(`いまの譜面（${file}）は`, `This chart (${file}) is listed as`)}
              <select
                className="field"
                value={cur}
                onChange={(e) => {
                  const v = e.target.value as Slot;
                  setCur(v);
                  setSlot(firstFree(st.rows, v));
                }}
              >
                {UP.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
              {tr('として一緒に載せます', '')}
            </label>
          )}
        </section>
        <section>
          {listing ? (
            <p className="ad-full">
              {tr(
                `${slot} の譜面（${listing}）は曲フォルダにありますが、set.def に載っていないので、DTXMania の選曲に出ません。載せると出るようになります。譜面は変わりません。`,
                `The ${slot} chart (${listing}) is in the song folder but not in set.def, so DTXMania does not show it. List it to make it appear. The chart itself does not change.`,
              )}
            </p>
          ) : full ? (
            <p className="ad-full">{tr('4 つとも埋まっています。使わない難易度をごみ箱のボタンで消すと、空いた所に足せます。', 'All four are taken. Delete one you no longer need with its trash button, then add yours in its place.')}</p>
          ) : (
            <>
              <h3>{tr('どこから始める', 'Start from')}</h3>
              <div className="ad-from" role="radiogroup" aria-label={tr('どこから始める', 'Start from')}>
                <Pick on={how === 'copy'} pick={() => setFrom('copy')} icon={Icon.copy(tablet ? 20 : 17)} title={tr(`${curName} の写し`, `A copy of ${curName}`)} sub={
                    slot && slotRank(slot) < slotRank(cur)
                      ? tr(`${st.notes} 個のチップをそのまま。足して作るときに`, `All ${st.notes} chips as they are, to build on`)
                      : tr(`${st.notes} 個のチップをそのまま。減らして作るときに`, `All ${st.notes} chips as they are, to thin out`)
                  }
                />
                <Pick on={how === 'empty'} pick={() => setFrom('empty')} icon={Icon.file(tablet ? 20 : 17)} title={tr('空の譜面', 'An empty chart')} sub={tr('ドラムのチップだけ空に。テンポ・拍子・原曲・ステムはそのまま', 'No drum chips. Tempo, meters, audio and stems stay')} />
                <Pick
                  on={how === 'ai'}
                  pick={() => setFrom('ai')}
                  off={!aiOk}
                  icon={Icon.sparkle(tablet ? 20 : 17)}
                  amber
                  title={tr('AI難易度生成で作る', 'Make it with AI')}
                  sub={aiOk ? tr('やさしくした案を作り、聴き比べてから入れます', 'Drafts an easier version to compare before adding') : tr('いまの譜面より下の難易度のときに使えます', 'For difficulties below this chart')}
                />
              </div>
            </>
          )}
        </section>
      </div>
      <footer className="ad-foot">
        <span className="lbl ad-files">
          {!full &&
            (listing ? (
              <>
                {tr('書く物:', 'Writes:')} <b className="mono">set.def</b>
              </>
            ) : how === 'ai' ? (
              tr('この時点では何も書きません', 'Nothing is written yet')
            ) : (
              <>
                {tr('書く物:', 'Writes:')} <b className="mono">{name}</b> · <b className="mono">set.def</b>
                <br />
                {tr('DTXMania の選曲と、このアプリの曲の一覧にも出ます', 'DTXMania and this app’s song list will show it')}
              </>
            ))}
        </span>
        <span className="grow" />
        {!phone && (
          <button type="button" className={`${btn} ghost`} onClick={() => done(null)}>
            {tr('やめる', 'Cancel')}
          </button>
        )}
        <button type="submit" className={`${btn} primary`} disabled={full || busy}>
          {listing ? tr('set.def に載せる', 'List it in set.def') : how === 'ai' ? tr('AI難易度生成を開く', 'Open the AI generator') : slot ? tr(`${slot} を足す`, `Add ${slot}`) : tr('足す', 'Add')}
        </button>
      </footer>
    </form>
  );
}

function Pick({ on, pick, off, icon, amber, title, sub }: { on: boolean; pick: () => void; off?: boolean; icon: React.ReactNode; amber?: boolean; title: string; sub: string }) {
  return (
    <button type="button" role="radio" aria-checked={on} className={`ad-pick ${on ? 'on' : ''} ${amber ? 'amber' : ''}`} disabled={off} onClick={pick}>
      <i className="ad-dot" />
      <span className="ad-pick-i">{icon}</span>
      <span className="ad-pick-t">
        <b>{title}</b>
        <span>{sub}</span>
      </span>
    </button>
  );
}

// ---- タブの「＋」と右クリック -------------------------------------------------------------

/** set.def に載っていない譜面（難易度のタブを点線に）。曲・譜面が変わるたびに調べ直す */
export function useUnlisted(): ReadonlySet<string> {
  const folder = useEditor((s) => s.folder);
  const siblings = useEditor((s) => s.meta.siblings);
  const [set, setSet] = useState<ReadonlySet<string>>(new Set());
  useEffect(() => {
    let live = true;
    if (!folder) setSet(new Set());
    else void unlistedCharts(folder).then((l) => live && setSet(new Set(l.map((x) => x.toLowerCase()))));
    return () => {
      live = false;
    };
  }, [folder, siblings]);
  return set;
}

export const unlistedTitle = () => tr('set.def に載っていないので、DTXMania には出ません。右クリックで載せられます', 'Not in set.def, so DTXMania does not show it. Right-click to list it');

/** タブの右クリックのメニュー */
export function DiffTabMenu({ x, y, file, label, unlisted, close }: { x: number; y: number; file: string; label: string; unlisted: boolean; close: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const only = useEditor((s) => s.meta.siblings.length < 2);
  const current = useEditor((s) => s.meta.fileName.toLowerCase() === file.toLowerCase());
  useEffect(() => {
    const away = (e: PointerEvent) => !ref.current?.contains(e.target as Node) && close();
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      close();
    };
    window.addEventListener('pointerdown', away, true);
    window.addEventListener('keydown', key, true);
    return () => {
      window.removeEventListener('pointerdown', away, true);
      window.removeEventListener('keydown', key, true);
    };
  }, [close]);
  const item = (icon: React.ReactNode, text: string, run: () => void, o: { danger?: boolean; off?: boolean } = {}) => (
    <button
      className={`ctx-item ${o.danger ? 'danger' : ''}`}
      role="menuitem"
      disabled={o.off}
      onClick={() => {
        close();
        run();
      }}
    >
      <span className="ctx-ic">{icon}</span>
      <span className="ctx-label">{text}</span>
    </button>
  );
  return (
    <div ref={ref} className="ctx-menu ad-tabmenu" role="menu" style={{ left: x, top: y }} onContextMenu={(e) => e.preventDefault()}>
      <div className="ad-tabmenu-h">
        <b>{label}</b>
        <span className="mono">{file}</span>
      </div>
      {!current && item(Icon.chart(15), tr('この難易度を開く', 'Open this difficulty'), () => void switchDifficulty(file))}
      {unlisted && item(Icon.plus(15), tr('set.def に載せる…', 'List it in set.def…'), () => void askList(file))}
      {item(Icon.plus(15), tr('難易度を足す…', 'Add a difficulty…'), openAddDifficulty)}
      <div className="ctx-sep" />
      {item(Icon.trash(15), tr('この難易度を消す…', 'Delete this difficulty…'), () => void askRemove(file, label), { danger: true, off: only })}
    </div>
  );
}

/** 足す窓のごみ箱：確かめてから消し、足す窓に戻る */
async function removeAndBack(file: string, slot: Slot) {
  await askRemove(file, slot);
  openAddDifficulty();
}

async function askRemove(file: string, label: string) {
  const reach = await deleteReach();
  const body = tr(
    '曲フォルダからこの譜面と作業ファイルを消し、set.def の行も外します。原曲・ステム・ほかの難易度と、DTXMania の成績のファイルはそのままです。消したすぐあとなら「取り消す」で戻せます。',
    'Removes this chart and its work file from the song folder and takes its lines out of set.def. The audio, stems, other difficulties and DTXMania score files stay. You can undo it right after.',
  );
  // 同期・Drive：ほかの所でどうなるか（曲のフォルダの決まりどおり。src/sync/plan.ts・src/drive/sync.ts）
  const more =
    reach === 'pcs'
      ? tr('ほかの PC でも、この譜面を直していなければ次の同期で消えます（30 日は Google Drive のゴミ箱から戻せます）。', 'Other PCs delete it too on their next sync, unless they changed it (restorable from the Google Drive trash for 30 days).')
      : reach === 'drive'
        ? tr('Google Drive に送ってあるこの譜面は、Drive に残ります。', 'The copy already on Google Drive stays there.')
        : '';
  const ok = await confirmDialog({
    title: tr(`${label}（${file}）を消しますか？`, `Delete ${label} (${file})?`),
    body: more ? `${body}\n\n${more}` : body,
    ok: tr('消す', 'Delete'),
    danger: true,
  });
  if (ok) await removeDifficulty(file);
}

async function askList(file: string) {
  const st = await readSlots();
  const slot = await customDialog<Slot>((done) => <ListBody st={st} file={file} done={done} />, { className: 'ad-win small' });
  if (slot) await listChart(file, slot);
}

async function listChart(file: string, slot: Slot) {
  if (await listInSetDef(file, slot)) toast(tr(`${slot} として set.def に載せました（${file}）`, `Listed in set.def as ${slot} (${file})`), 'ok');
}

function ListBody({ st, file, done }: { st: SlotState; file: string; done: (v: Slot | null) => void }) {
  const free = st.rows.filter((r) => !r.file || r.file.toLowerCase() === file.toLowerCase());
  const [slot, setSlot] = useState<Slot | null>(slotOf('', file) ?? free[0]?.slot ?? null);
  return (
    <form
      className="ad"
      onSubmit={(e) => {
        e.preventDefault();
        done(slot);
      }}
    >
      <header className="ad-head">
        <span className="ad-head-t">
          <h2>{tr('set.def に載せる', 'List it in set.def')}</h2>
          <span className="lbl mono">{file}</span>
        </span>
      </header>
      <div className="ad-body">
        <SlotTiles rows={st.rows} own={file} slot={slot} pick={setSlot} />
      </div>
      <footer className="ad-foot">
        <span className="grow" />
        <button type="button" className="btn ghost" onClick={() => done(null)}>
          {tr('やめる', 'Cancel')}
        </button>
        <button type="submit" className="btn primary" disabled={!slot}>
          {tr('載せる', 'List it')}
        </button>
      </footer>
    </form>
  );
}

function SlotTiles({ rows, own, slot, pick }: { rows: readonly SlotRow[]; own?: string; slot: Slot | null; pick: (s: Slot) => void }) {
  return (
    <div className="ad-slots" role="radiogroup">
      {rows.map((r) => {
        const used = !!r.file && r.file.toLowerCase() !== own?.toLowerCase();
        return (
          <button key={r.slot} type="button" role="radio" aria-checked={slot === r.slot} className={`ad-slot ${cls(r.slot)} ${used ? 'used' : ''} ${slot === r.slot ? 'on' : ''}`} disabled={used} onClick={() => pick(r.slot)}>
            <b>{r.slot}</b>
            {used ? <span className="mono">{r.level != null ? `Lv ${r.level.toFixed(2)}` : r.file}</span> : <span>{tr('空き', 'Free')}</span>}
            <small>{used ? tr('もうある', 'Already there') : ' '}</small>
          </button>
        );
      })}
    </div>
  );
}

// ---- 名前を付けて保存 ---------------------------------------------------------------------

export interface SaveAsAnswer {
  name: string;
  /** set.def に載せる難易度（載せないなら null） */
  slot: Slot | null;
}

/** 「名前を付けて保存」：ファイル名と、難易度として set.def に載せるか */
export async function saveAsDialog(fileName: string): Promise<SaveAsAnswer | null> {
  const st = await readSlots();
  return customDialog<SaveAsAnswer>((done) => <SaveAsBody st={st} fileName={fileName} done={done} />, { className: 'ad-win small' });
}

function SaveAsBody({ st, fileName, done }: { st: SlotState; fileName: string; done: (v: SaveAsAnswer | null) => void }) {
  const [name, setName] = useState(fileName);
  const input = useRef<HTMLInputElement>(null);
  const free = st.rows.filter((r) => !r.file).map((r) => r.slot);
  const [picked, setPicked] = useState<Slot | null>(null);
  const [on, setOn] = useState(false);
  // 名前から難易度が分かれば、それを先に選ぶ（adv.dtx → ADVANCED）
  const guess = slotOf('', name.trim());
  const slot = picked ?? (guess && free.includes(guess) ? guess : (free[free.length - 1] ?? null));
  const sameName = name.trim().toLowerCase().replace(/\.dtx$/, '') === fileName.toLowerCase().replace(/\.dtx$/, '');
  useEffect(() => {
    const el = input.current;
    if (!el) return;
    el.focus();
    const dot = fileName.lastIndexOf('.');
    el.setSelectionRange(0, dot > 0 ? dot : fileName.length);
  }, [fileName]);
  const list = on && !sameName && !!slot;
  return (
    <form
      className="ad"
      onSubmit={(e) => {
        e.preventDefault();
        if (name.trim()) done({ name: name.trim(), slot: list ? slot : null });
      }}
    >
      <header className="ad-head">
        <span className="ad-head-t">
          <h2>{tr('名前を付けて保存', 'Save as')}</h2>
          <span className="lbl">{tr('同じ曲フォルダに保存します', 'Saves into the same song folder')}</span>
        </span>
      </header>
      <div className="ad-body">
        <input ref={input} className="field ad-name" value={name} onChange={(e) => setName(e.target.value)} aria-label={tr('ファイル名', 'File name')} />
        <label className={`ad-check ${sameName || !free.length ? 'off' : ''}`}>
          <input type="checkbox" checked={list} disabled={sameName || !free.length} onChange={(e) => setOn(e.target.checked)} />
          <span>
            <b>{tr('難易度として set.def に載せる', 'List it in set.def as a difficulty')}</b>
            <span className="lbl">
              {!free.length
                ? tr('4 つの難易度がもう埋まっています', 'All four difficulties are taken')
                : list
                  ? tr('DTXMania の選曲と、このアプリの曲の一覧に出ます', 'DTXMania and this app’s song list will show it')
                  : tr('載せないと、DTXMania にもこのアプリの曲の一覧にも出ません（控えを取るときに）', 'Without it, neither DTXMania nor this app’s song list shows it (fine for a backup)')}
            </span>
          </span>
        </label>
        {list && <SlotTiles rows={st.rows} slot={slot} pick={setPicked} />}
      </div>
      <footer className="ad-foot">
        <span className="grow" />
        <button type="button" className="btn ghost" onClick={() => done(null)}>
          {tr('やめる', 'Cancel')}
        </button>
        <button type="submit" className="btn primary" disabled={!name.trim()}>
          {tr('保存', 'Save')}
        </button>
      </footer>
    </form>
  );
}
