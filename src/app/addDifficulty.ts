// 難易度を手で足す・消す・set.def に載せる（難易度のタブの「＋」とタブの右クリック。窓は src/ui/AddDifficulty.tsx）。
// - 足すと、曲フォルダに譜面を 1 つ書き、set.def に載せる。set.def に載っていない譜面は、DTXMania にもこのアプリの曲の一覧にも出ない
// - 写し：今の譜面をそのまま写す（保存していない変更も入る）。空：ドラムのチップだけ無くし、テンポ・拍子・原曲・SE・キットの音は残す
// - 作業ファイル（ステム・セクション・参照映像など）も写すので、足した難易度でもそのまま耳コピを続けられる
// - 足した・消したあとは「取り消す」で、ファイルも set.def も元に戻せる
import { tr } from '../i18n';
import { decodeDtx, encodeDtx } from '../dtx/encoding';
import { ORIGIN_KEY } from '../dtx/origin';
import { drumChannel, type DtxDoc } from '../dtx/model';
import { serializeDtx } from '../dtx/serialize';
import { setField } from '../edit/ops';
import { dtxFiles, ensureWritable, findFile, isDiskFolder, parseSetDef, putFile, removeFile, type SongFolder } from '../fs/folder';
import { slotOf, SLOTS, type Slot } from '../gen/targets';
import { levelOf } from '../nxlib/parse';
import { useDevice } from '../store/device';
import { songEndMeasure, toast, useEditor } from '../store/editor';
import { buildSetDef, outFileName } from '../store/gen';
import { glowReflected } from '../store/glow';
import { serializeSidecar, sidecarData, sidecarIsEmpty, sidecarName } from '../store/sidecar';
import { otherCharts, readChart } from '../store/siblings';
import { confirmDiscard, reloadSiblings, switchDifficulty } from './fileActions';

const get = useEditor.getState;
const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

/** 難易度の 1 段（BASIC〜MASTER）に、いま何があるか */
export interface SlotRow {
  slot: Slot;
  file?: string;
  level?: number | null;
  /** 開いている譜面 */
  current?: boolean;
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

/** set.def の中身（無い・読めないなら null） */
async function readSetDef(folder: SongFolder): Promise<string | null> {
  const f = findFile(folder, 'set.def');
  if (!f) return null;
  try {
    return decodeDtx(new Uint8Array(await (await f.getFile()).arrayBuffer())).text;
  } catch {
    return null;
  }
}

/** set.def の段（#L1〜#L4）の難易度 */
const BY_LEVEL: readonly Slot[] = [...SLOTS].reverse();

const isDrumNote = (ch: number) => drumChannel(ch)?.kind === 'normal';

/** 窓に出す 4 つの難易度の今の様子 */
export async function readSlots(): Promise<SlotState> {
  const s = get();
  const folder = s.folder;
  const listed = folder ? parseSetDef((await readSetDef(folder)) ?? '').flatMap((b) => b.levels) : [];
  // 名前から分からない難易度（「REAL」など）は、set.def の段（L1〜L4）で
  const slotFor = (label: string | undefined, file: string): Slot | null => slotOf(label, file) ?? BY_LEVEL[(listed.find((l) => same(l.file, file))?.index ?? 0) - 1] ?? null;
  const current = slotFor(s.meta.siblings.find((x) => same(x.file, s.meta.fileName))?.label, s.meta.fileName);
  const rows = new Map<Slot, SlotRow>();
  if (current) rows.set(current, { slot: current, file: s.meta.fileName, level: levelOf(s.doc.fields['DLEVEL'], s.doc.fields['DLVDEC']), current: true });
  if (folder) {
    for (const c of await otherCharts(folder, s.meta.fileName)) {
      const slot = slotFor(c.label, c.file.name);
      if (!slot || rows.has(slot)) continue;
      const d = await readChart(folder, c.file);
      rows.set(slot, { slot, file: c.file.name, level: d ? levelOf(d.fields['DLEVEL'], d.fields['DLVDEC']) : null });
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

async function putSetDef(folder: SongFolder, text: string | null) {
  if (text === null) await removeFile(folder, 'set.def');
  else await putFile(folder, 'set.def', encodeDtx(text, 'shift_jis').bytes);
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
  const before = await readSetDef(folder);
  // 載っていなかった譜面は、選んだ難易度の名前で載せる（載っていれば今の名前のまま）
  const listed = parseSetDef(before ?? '').some((b) => b.levels.some((l) => same(l.file, srcFile)));
  const label = (listed && s.meta.siblings.find((x) => same(x.file, srcFile))?.label) || p.sourceSlot;
  const kept = s.meta.siblings.filter((x) => !same(x.file, srcFile)).flatMap((x) => (slotOf(x.label, x.file) ? [{ slot: slotOf(x.label, x.file)!, label: x.label, file: x.file }] : []));
  const text = buildSetDef(before, s.doc.fields['TITLE'] || srcFile, srcFile, label, [{ diff: p.slot, file }], { sourceSlot: p.sourceSlot, kept: before ? [] : kept });
  await putFile(folder, file, encodeDtx(serializeDtx(doc), 'shift_jis').bytes);
  const side = sidecarData();
  // 「自動で入れた小節」の印は、空から始める譜面には要らない
  const mine = p.from === 'empty' ? { ...side, auto: [], fx: null } : side;
  if (!sidecarIsEmpty(mine)) await putFile(folder, sidecarName(file), new TextEncoder().encode(serializeSidecar(mine)));
  await putSetDef(folder, text);
  await switchDifficulty(file, { asked: true });
  await reloadSiblings();
  glowReflected({ diffs: [file] });
  toast(
    `${tr(`${p.slot} を足しました（${file}）`, `Added ${p.slot} (${file})`)}\n${useDevice.getState().phone ? tr('set.def にも載せました', 'Listed in set.def too') : tr('set.def にも載せたので、DTXMania の選曲にも出ます', 'It is in set.def too, so DTXMania lists it')}`,
    'ok',
    12000,
    { label: tr('取り消す', 'Undo'), run: () => void undoAdd(folder, file, srcFile, before) },
  );
  return true;
}

async function undoAdd(folder: SongFolder, file: string, back: string, setDef: string | null) {
  if (get().folder !== folder) return;
  if (same(get().meta.fileName, file)) await switchDifficulty(back, { asked: true });
  await removeFile(folder, file);
  await removeFile(folder, sidecarName(file));
  await putSetDef(folder, setDef);
  await reloadSiblings();
  toast(tr('足した難易度を取り消しました', 'Removed the added difficulty'), 'ok');
}

/** set.def から 1 つの譜面の行を外す（ほかの行・ほかの曲のブロックはそのまま） */
export function withoutChart(setDef: string, file: string): string {
  const lines: string[] = [];
  for (const b of parseSetDef(setDef)) {
    if (lines.length) lines.push('');
    lines.push(`#TITLE ${b.title}`);
    b.levels.forEach((l, i) => {
      if (!same(l.file, file)) lines.push(`#L${l.index ?? i + 1}LABEL ${l.label}`, `#L${l.index ?? i + 1}FILE ${l.file}`);
    });
  }
  return lines.join('\r\n') + '\r\n';
}

/** 難易度を消す（譜面と作業ファイル・set.def の行。原曲・ステム・ほかの難易度は残す）。いちばん最後の 1 つは消さない */
export async function removeDifficulty(file: string): Promise<boolean> {
  const s = get();
  const folder = s.folder;
  if (!folder || dtxFiles(folder).length < 2 || !(await canWrite(folder))) return false;
  const label = s.meta.siblings.find((x) => same(x.file, file))?.label ?? file;
  const other = s.meta.siblings.find((x) => !same(x.file, file));
  if (same(s.meta.fileName, file)) {
    if (!other) return false;
    await switchDifficulty(other.file, { asked: true });
  }
  const keep: { path: string; data: File }[] = [];
  for (const path of [file, sidecarName(file)]) {
    const f = findFile(folder, path);
    if (f) keep.push({ path: f.path, data: await f.getFile() });
  }
  // 消したあとでも戻せるように、中身をメモリに写しておく
  const saved = await Promise.all(keep.map(async (k) => ({ path: k.path, bytes: new Uint8Array(await k.data.arrayBuffer()) })));
  const before = await readSetDef(folder);
  for (const k of saved) await removeFile(folder, k.path);
  if (before) await putSetDef(folder, withoutChart(before, file));
  await reloadSiblings();
  toast(tr(`${label}（${file}）を消しました`, `Deleted ${label} (${file})`), 'ok', 12000, {
    label: tr('取り消す', 'Undo'),
    run: () =>
      void (async () => {
        for (const k of saved) await putFile(folder, k.path, k.bytes);
        await putSetDef(folder, before);
        await reloadSiblings();
      })(),
  });
  return true;
}

/** set.def があるのに載っていない譜面（DTXMania に出ない。難易度のタブを点線にする） */
export async function unlistedCharts(folder: SongFolder): Promise<string[]> {
  const text = await readSetDef(folder);
  if (text === null) return [];
  const listed = new Set(parseSetDef(text).flatMap((b) => b.levels.map((l) => l.file.toLowerCase())));
  return dtxFiles(folder)
    .map((f) => f.name)
    .filter((f) => !listed.has(f.toLowerCase()));
}

/** 開いている譜面を set.def に載せる（「名前を付けて保存」のチェック・タブの右クリック） */
export async function listInSetDef(file: string, slot: Slot): Promise<boolean> {
  const s = get();
  const folder = s.folder;
  if (!folder || !(await canWrite(folder))) return false;
  const before = await readSetDef(folder);
  const others = s.meta.siblings.filter((x) => !same(x.file, file));
  const kept = before ? [] : others.flatMap((x) => (slotOf(x.label, x.file) ? [{ slot: slotOf(x.label, x.file)!, label: x.label, file: x.file }] : []));
  await putSetDef(folder, buildSetDef(before, s.doc.fields['TITLE'] || file, file, slot, [], { sourceSlot: slot, kept }));
  await reloadSiblings();
  return true;
}

