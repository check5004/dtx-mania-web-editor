// 難易度を手で足す・消す・set.def に載せる（難易度のタブの「＋」とタブの右クリック。窓は src/ui/AddDifficulty.tsx）。
// - 足すと、曲フォルダに譜面を 1 つ書き、set.def に載せる。set.def に載っていない譜面は、DTXMania にもこのアプリの曲の一覧にも出ない
// - 写し：今の譜面をそのまま写す（保存していない変更も入る）。空：ドラムのチップだけ無くし、テンポ・拍子・原曲・SE・キットの音は残す
// - 作業ファイル（ステム・セクション・参照映像など）も写すので、足した難易度でもそのまま耳コピを続けられる
// - 足した・消したあとは「取り消す」で、ファイルも set.def も元に戻せる（消した譜面に保存していない続きがあれば、それも）
// - Google Drive へは、すぐには送らない（取り消したときに Drive にだけ残らないように）。次の保存か、PC どうしの同期で送る
import { tr } from '../i18n';
import { decodeDtx, encodeDtx, encodeRewrite, type DtxEncoding } from '../dtx/encoding';
import { ORIGIN_KEY } from '../dtx/origin';
import { drumChannel, type DtxDoc } from '../dtx/model';
import { serializeDtx } from '../dtx/serialize';
import { setField } from '../edit/ops';
import { readLink } from '../drive/sync';
import { dtxFiles, ensureWritable, findFile, isDiskFolder, parseSetDef, putFile, removeFile, type SongFolder } from '../fs/folder';
import { deleteRecent, getRecent, recentIdFor } from '../fs/recent';
import { slotOf, SLOTS, type Slot } from '../gen/targets';
import { levelOf } from '../nxlib/parse';
import { noteSavedNxFolder } from '../nxlib/store';
import { fixSetDef } from '../nxlib/view';
import { useDevice } from '../store/device';
import { songEndMeasure, toast, useEditor } from '../store/editor';
import { buildSetDef, chartsChanged, outFileName } from '../store/gen';
import { glowReflected } from '../store/glow';
import { serializeSidecar, sidecarData, sidecarIsEmpty, sidecarName } from '../store/sidecar';
import { otherCharts, readChart } from '../store/siblings';
import { hasUnsaved } from '../store/unsaved';
import { pcSyncPlace } from '../sync/store';
import { autosaveNow, confirmDiscard, reloadSiblings, restoreDraft, switchDifficulty } from './fileActions';

const get = useEditor.getState;
const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

/** 難易度の 1 段（BASIC〜MASTER）に、いま何があるか */
export interface SlotRow {
  slot: Slot;
  file?: string;
  level?: number | null;
  /** 開いている譜面 */
  current?: boolean;
  /** set.def があるのに載っていない（DTXMania に出ない） */
  unlisted?: boolean;
}

export interface SlotState {
  rows: SlotRow[];
  /** 開いている譜面の難易度（名前からも set.def からも分からなければ null） */
  current: Slot | null;
  /** 開いている譜面のドラムのチップの数 */
  notes: number;
  /** set.def があるか */
  hasSetDef: boolean;
}

interface SetDefFile {
  text: string;
  encoding: DtxEncoding;
  /** 元のバイト列（取り消すときに、そのまま戻す） */
  bytes: Uint8Array;
}

/** set.def（無ければ null。あるのに読めなければ投げる） */
async function readSetDef(folder: SongFolder): Promise<SetDefFile | null> {
  const f = findFile(folder, 'set.def');
  if (!f) return null;
  try {
    const bytes = new Uint8Array(await (await f.getFile()).arrayBuffer());
    return { ...decodeDtx(bytes), bytes };
  } catch (e) {
    // 開いたあとに、ほかで消されていた
    if ((e as Error).name === 'NotFoundError') return null;
    throw e;
  }
}

/** set.def の中身（画面に出すだけのとき。無い・読めないなら null） */
const setDefText = async (folder: SongFolder) => (await readSetDef(folder).catch(() => null))?.text ?? null;

/** 書き直す前の set.def。あるのに読めなければ知らせて undefined（読めない物を作り直して、中身を無くさないように） */
async function setDefToEdit(folder: SongFolder): Promise<SetDefFile | null | undefined> {
  try {
    return await readSetDef(folder);
  } catch {
    toast(tr('set.def を読めませんでした。ほかのソフトで開いていないか確かめて、もう一度押してください', "Couldn't read set.def. Check that no other program has it open, then try again"), 'error', 7000);
    return undefined;
  }
}

/** set.def の段（#L1〜#L4）の難易度 */
const BY_LEVEL: readonly Slot[] = [...SLOTS].reverse();

const isDrumNote = (ch: number) => drumChannel(ch)?.kind === 'normal';

/** 窓に出す 4 つの難易度の今の様子 */
export async function readSlots(): Promise<SlotState> {
  const s = get();
  const folder = s.folder;
  const setDef = folder ? await setDefText(folder) : null;
  const listed = parseSetDef(setDef ?? '').flatMap((b) => b.levels);
  const unlisted = (file: string) => setDef !== null && !listed.some((l) => same(l.file, file));
  // 名前から分からない難易度（「REAL」など）は、set.def の段（L1〜L4）で
  const slotFor = (label: string | undefined, file: string): Slot | null => slotOf(label, file) ?? BY_LEVEL[(listed.find((l) => same(l.file, file))?.index ?? 0) - 1] ?? null;
  const current = slotFor(s.meta.siblings.find((x) => same(x.file, s.meta.fileName))?.label, s.meta.fileName);
  const rows = new Map<Slot, SlotRow>();
  if (current) rows.set(current, { slot: current, file: s.meta.fileName, level: levelOf(s.doc.fields['DLEVEL'], s.doc.fields['DLVDEC']), current: true, unlisted: unlisted(s.meta.fileName) });
  if (folder) {
    // 同じ難易度の譜面が 2 つあれば、set.def に載っている方
    const others = await otherCharts(folder, s.meta.fileName);
    for (const c of [...others.filter((x) => !unlisted(x.file.name)), ...others.filter((x) => unlisted(x.file.name))]) {
      const slot = slotFor(c.label, c.file.name);
      if (!slot || rows.has(slot)) continue;
      const d = await readChart(folder, c.file);
      rows.set(slot, { slot, file: c.file.name, level: d ? levelOf(d.fields['DLEVEL'], d.fields['DLVDEC']) : null, unlisted: unlisted(c.file.name) });
    }
  }
  return {
    rows: BY_LEVEL.map((slot) => rows.get(slot) ?? { slot }),
    current,
    notes: s.doc.chips.filter((c) => isDrumNote(c.ch)).length,
    hasSetDef: !!(folder && findFile(folder, 'set.def')),
  };
}

/** 足す難易度のファイル名（曲の名前の付け方に合わせる。同じ名前のファイルがあれば番号を付ける） */
export function addFileName(folder: SongFolder, sourceFile: string, slot: Slot): string {
  const want = outFileName(sourceFile, slot);
  let name = want;
  for (let k = 2; findFile(folder, name) && k < 100; k++) name = `${want.replace(/\.dtx$/i, '')}_${k}.dtx`;
  return name;
}

/** 空の譜面：ドラムのチップだけを無くす（テンポ・拍子・原曲・SE・キットの音・曲の終わりは残す） */
export function emptied(doc: DtxDoc): DtxDoc {
  const d = structuredClone(doc);
  d.chips = d.chips.filter((c) => !drumChannel(c.ch));
  setField(d, ORIGIN_KEY, undefined);
  return d;
}

/** 書く許可を取る（PC の曲フォルダ。押した操作の中で） */
async function canWrite(folder: SongFolder): Promise<boolean> {
  if (!isDiskFolder(folder) || (await ensureWritable(folder))) return true;
  toast(tr('フォルダへの書き込みが許可されませんでした', 'Writing to the folder was not allowed'), 'error');
  return false;
}

/** 取り消す：set.def を前の物に戻す（無かったなら消す） */
async function restoreSetDef(folder: SongFolder, before: SetDefFile | null) {
  if (before) await putFile(folder, 'set.def', before.bytes);
  else await removeFile(folder, 'set.def');
}

/** 足した・消した・載せたことを、難易度のタブ・AI難易度生成（読んである譜面）・DTXMania の曲の一覧に伝える */
async function tell(folder: SongFolder) {
  if (get().folder === folder) {
    await reloadSiblings();
    chartsChanged();
  }
  if (isDiskFolder(folder)) void noteSavedNxFolder(folder.dir).catch(() => {});
}

/** set.def が無い曲で、一緒に載せるほかの譜面（ファイル名から難易度が分かる物を、難易度ごとに 1 つ。難易度の名前で） */
function namedOthers(file: string): { slot: Slot; label: string; file: string }[] {
  const out = new Map<Slot, { slot: Slot; label: string; file: string }>();
  for (const x of get().meta.siblings) {
    const slot = slotOf(x.label, x.file);
    if (slot && !same(x.file, file) && !out.has(slot)) out.set(slot, { slot, label: slot, file: x.file });
  }
  return [...out.values()];
}

/** 難易度を足して、その譜面へ切り替える */
export async function addDifficulty(p: { slot: Slot; from: 'copy' | 'empty'; /** 開いている譜面を載せる難易度 */ sourceSlot: Slot }): Promise<boolean> {
  const folder = get().folder;
  if (!folder || !(await canWrite(folder)) || !(await confirmDiscard())) return false;
  const s = get();
  const srcFile = s.meta.fileName;
  const doc = p.from === 'empty' ? emptied(s.doc) : structuredClone(s.doc);
  // どの難易度も、今の譜面と同じ所で曲を終える
  const end = songEndMeasure(s.doc);
  if (end > 0) doc.endMeasure = end;
  const file = addFileName(folder, srcFile, p.slot);
  const before = await setDefToEdit(folder);
  if (before === undefined) return false;
  // 載っていなかった譜面は、選んだ難易度の名前で載せる（載っていれば今の名前のまま）
  const listed = parseSetDef(before?.text ?? '').some((b) => b.levels.some((l) => same(l.file, srcFile)));
  const label = (listed && s.meta.siblings.find((x) => same(x.file, srcFile))?.label) || p.sourceSlot;
  const text = buildSetDef(before?.text ?? null, s.doc.fields['TITLE'] || srcFile, srcFile, label, [{ diff: p.slot, file }], { sourceSlot: p.sourceSlot, kept: before ? [] : namedOthers(srcFile) });
  const wrote = await putFile(folder, file, encodeDtx(serializeDtx(doc), 'shift_jis').bytes);
  // 前に同じ名前の譜面があったときの控えが残っていれば、続きとして開かない
  await deleteRecent(recentIdFor(folder, file));
  const side = sidecarData();
  // 「自動で入れた小節」の印は、空から始める譜面には要らない
  const mine = p.from === 'empty' ? { ...side, auto: [], fx: null } : side;
  if (!sidecarIsEmpty(mine)) await putFile(folder, sidecarName(file), new TextEncoder().encode(serializeSidecar(mine)));
  await putFile(folder, 'set.def', encodeRewrite(text, before?.encoding));
  await switchDifficulty(file, { asked: true });
  await tell(folder);
  glowReflected({ diffs: [file] });
  const where =
    wrote === 'memory'
      ? tr('曲フォルダへは、次に保存したときに書きます', 'It is written to the song folder the next time you save')
      : useDevice.getState().phone
        ? tr('set.def にも載せました', 'Listed in set.def too')
        : tr('set.def にも載せたので、DTXMania の選曲にも出ます', 'It is in set.def too, so DTXMania lists it');
  toast(`${tr(`${p.slot} を足しました（${file}）`, `Added ${p.slot} (${file})`)}\n${where}`, 'ok', 12000, {
    label: tr('取り消す', 'Undo'),
    run: () => void undoAdd(folder, file, srcFile, before),
  });
  return true;
}

async function undoAdd(folder: SongFolder, file: string, back: string, setDef: SetDefFile | null) {
  if (get().folder !== folder) {
    // 開き直した曲では、足した譜面を開いているかもしれない
    toast(tr('曲を開き直したので、ここからは取り消せません。難易度のタブから消せます', 'The song was reopened, so this can no longer undo it. You can delete it from the difficulty tabs'), 'info', 6000);
    return;
  }
  if (same(get().meta.fileName, file)) await switchDifficulty(back, { asked: true });
  await removeFile(folder, file);
  await removeFile(folder, sidecarName(file));
  await restoreSetDef(folder, setDef);
  await deleteRecent(recentIdFor(folder, file));
  await tell(folder);
  toast(tr('足した難易度を取り消しました', 'Removed the added difficulty'), 'ok');
}

/** この曲で難易度を消すと、ほかの所ではどうなるか：PC どうしの同期（ほかの PC からも消える）・Google Drive に送った曲（Drive には残る） */
export async function deleteReach(): Promise<'pcs' | 'drive' | null> {
  const folder = get().folder;
  const link = folder && (await readLink(folder));
  if (!link || link.play) return null;
  return (await pcSyncPlace(folder)) ? 'pcs' : 'drive';
}

/** 難易度を消す（譜面と作業ファイル・set.def の行。原曲・ステム・ほかの難易度は残す）。いちばん最後の 1 つは消さない */
export async function removeDifficulty(file: string): Promise<boolean> {
  const s = get();
  const folder = s.folder;
  if (!folder || dtxFiles(folder).length < 2 || !(await canWrite(folder))) return false;
  const before = await setDefToEdit(folder);
  if (before === undefined) return false;
  const label = s.meta.siblings.find((x) => same(x.file, file))?.label ?? file;
  const wasOpen = same(s.meta.fileName, file);
  if (wasOpen) {
    const other = s.meta.siblings.find((x) => !same(x.file, file));
    if (!other) return false;
    await switchDifficulty(other.file, { asked: true });
  }
  // 消したあとでも戻せるように、中身をメモリに写しておく（保存していない続きの控えも）
  const saved: { path: string; bytes: Uint8Array }[] = [];
  let savedAt = 0;
  for (const path of [file, sidecarName(file)]) {
    const f = findFile(folder, path);
    if (!f) continue;
    const data = await f.getFile();
    if (!saved.length) savedAt = data.lastModified;
    saved.push({ path: f.path, bytes: new Uint8Array(await data.arrayBuffer()) });
  }
  const draft = await getRecent(recentIdFor(folder, file));
  if (!saved.length || !(await removeFile(folder, saved[0].path))) {
    toast(tr(`${file} を消せませんでした。ほかのソフトで開いていないか確かめてください`, `Couldn't delete ${file}. Check that no other program has it open`), 'error', 7000);
    return false;
  }
  for (const k of saved.slice(1)) await removeFile(folder, k.path);
  // set.def からは、この譜面の行だけを外す（ほかの行と文字コードはそのまま）
  if (before) await putFile(folder, 'set.def', encodeDtx(fixSetDef(before.text, [file]), before.encoding).bytes);
  // 「最近の曲」から、消した譜面を開かないように（残した譜面の控えをいちばん新しくする）
  await deleteRecent(recentIdFor(folder, file));
  if (get().folder === folder) await autosaveNow(true);
  await tell(folder);
  toast(tr(`${label}（${file}）を消しました`, `Deleted ${label} (${file})`), 'ok', 12000, {
    label: tr('取り消す', 'Undo'),
    run: () =>
      void (async () => {
        for (const k of saved) await putFile(folder, k.path, k.bytes);
        await restoreSetDef(folder, before);
        // 譜面のファイルより新しかった控え（保存していない続き）は、戻したファイルよりも新しくしておく
        if (draft) await restoreDraft(folder, draft, draft.updatedAt >= savedAt);
        await tell(folder);
        if (get().folder !== folder) {
          toast(tr(`${label}（${file}）を戻しました。曲を開き直すと難易度のタブに出ます`, `${label} (${file}) is back. Reopen the song to see its tab`), 'ok', 6000);
          return;
        }
        // 開いていた譜面なら、そこへ戻る（そのあとでほかの譜面を直していなければ）
        if (wasOpen && !hasUnsaved(get())) await switchDifficulty(file, { asked: true });
        toast(tr(`${label}（${file}）を戻しました`, `${label} (${file}) is back`), 'ok');
      })(),
  });
  return true;
}

/** set.def があるのに載っていない譜面（DTXMania に出ない。難易度のタブを点線にする） */
export async function unlistedCharts(folder: SongFolder): Promise<string[]> {
  const text = await setDefText(folder);
  if (text === null) return [];
  const listed = new Set(parseSetDef(text).flatMap((b) => b.levels.map((l) => l.file.toLowerCase())));
  return dtxFiles(folder)
    .map((f) => f.name)
    .filter((f) => !listed.has(f.toLowerCase()));
}

/** 曲フォルダにある譜面を set.def に載せる（「名前を付けて保存」のチェック・タブの右クリック・足す窓） */
export async function listInSetDef(file: string, slot: Slot): Promise<boolean> {
  const s = get();
  const folder = s.folder;
  if (!folder || !(await canWrite(folder))) return false;
  const before = await setDefToEdit(folder);
  if (before === undefined) return false;
  const text = buildSetDef(before?.text ?? null, s.doc.fields['TITLE'] || file, file, slot, [], { sourceSlot: slot, kept: before ? [] : namedOthers(file) });
  await putFile(folder, 'set.def', encodeRewrite(text, before?.encoding));
  await tell(folder);
  return true;
}

