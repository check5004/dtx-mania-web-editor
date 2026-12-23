// 難易度を手で足す・消す（難易度のタブの「＋」）：曲フォルダのファイルと set.def がどう変わり、「取り消す」でどう戻るか。
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { decodeDtx, encodeDtx, type DtxEncoding } from '../dtx/encoding';
import { CH, emptyDoc, type DtxDoc } from '../dtx/model';
import { parseDtx } from '../dtx/parse';
import { serializeDtx } from '../dtx/serialize';
import { setField } from '../edit/ops';
import { findFile, folderFromFiles, type SongFolder } from '../fs/folder';
import type { RecentEntry } from '../fs/recent';

const noop = () => undefined;
vi.stubGlobal('window', { setTimeout: () => 0, clearTimeout: noop, addEventListener: noop, removeEventListener: noop, innerWidth: 1280, innerHeight: 800 });
vi.stubGlobal('document', { addEventListener: noop, documentElement: { classList: { toggle: noop }, style: { setProperty: noop } } });

// 「最近の曲」の控えは、メモリに
const recent = vi.hoisted(() => new Map<string, RecentEntry>());
vi.mock('../fs/recent', async (orig) => ({
  ...(await orig<typeof import('../fs/recent')>()),
  getRecent: async (id: string) => recent.get(id),
  putRecent: async (e: RecentEntry) => void recent.set(e.id, e),
  deleteRecent: async (id: string) => void recent.delete(id),
  trimRecent: async () => undefined,
  listRecent: async () => [...recent.values()],
}));

const { engine } = await import('../audio/engine');
vi.spyOn(engine, 'prepare').mockResolvedValue([]);
vi.spyOn(engine, 'stop').mockImplementation(noop);
const { useEditor } = await import('../store/editor');
const { recentIdFor } = await import('../fs/recent');
const { switchDifficulty } = await import('./fileActions');
const { addDifficulty, addFileName, emptied, listInSetDef, readSlots, removeDifficulty, unlistedCharts } = await import('./addDifficulty');

const chip = (id: number, ch: number, m: number, n = 0, d = 1) => ({ id, ch, m, f: { n, d }, v: 1 });

function song(level: string): DtxDoc {
  const chips = [chip(1, CH.BGM, 0)];
  for (let m = 0; m < 4; m++) for (const k of [0, 1, 2, 3]) chips.push(chip(chips.length + 1, k % 2 ? CH.SD : CH.BD, m, k, 4));
  const d: DtxDoc = { ...emptyDoc(), chips, nextId: chips.length + 1, barLengths: { 2: 0.75 } };
  for (const [k, v] of Object.entries({ TITLE: 'テスト', BPM: '150', DLEVEL: level, WAV01: 'bgm.ogg', WAV02: 'bd.ogg' })) setField(d, k, v);
  return d;
}
const drums = (d: DtxDoc) => d.chips.filter((c) => c.ch === CH.BD || c.ch === CH.SD).length;

const file = (name: string, data: string | Uint8Array) => new File([typeof data === 'string' ? encodeDtx(data, 'shift_jis').bytes as Uint8Array<ArrayBuffer> : (data as Uint8Array<ArrayBuffer>)], name);
const bytesOf = async (folder: SongFolder, name: string) => new Uint8Array(await (await findFile(folder, name)!.getFile()).arrayBuffer());
const textOf = async (folder: SongFolder, name: string) => decodeDtx(await bytesOf(folder, name)).text;
const names = (folder: SongFolder) => [...folder.files.keys()].sort();
const tabs = () => useEditor.getState().meta.siblings.map((s) => `${s.label}:${s.file}`);
const lastToast = () => useEditor.getState().toasts.at(-1)!;
const settle = () => new Promise((r) => setTimeout(r, 20));
/** 知らせの「取り消す」を押す */
async function undo() {
  lastToast().action!.run();
  await settle();
}

/** 譜面を開いた所（はじめの譜面を開く） */
async function open(charts: Record<string, DtxDoc>, setDef?: string | Uint8Array): Promise<SongFolder> {
  const folder = folderFromFiles([...Object.entries(charts).map(([n, d]) => file(n, serializeDtx(d))), file('bgm.ogg', 'x'), ...(setDef === undefined ? [] : [file('set.def', setDef)])], 'テスト');
  const [first, ...rest] = Object.keys(charts);
  const siblings = [first, ...rest].map((f) => ({ file: f, label: f.replace(/\.dtx$/, '') }));
  useEditor.setState({ screen: 'editor', page: 'chart', doc: charts[first], savedDoc: charts[first], folder, past: [], future: [], toasts: [], meta: { fileName: first, encoding: 'shift_jis', warnings: [], hasRandom: false, siblings } });
  if (rest.length) {
    // 難易度のタブの名前を set.def から
    await switchDifficulty(rest[0], { asked: true });
    await switchDifficulty(first, { asked: true });
  }
  return folder;
}

const SET = ['; 手で書いた注釈', '#TITLE テスト', '#FONTCOLOR #FFD040', '#L3LABEL EXTREME', '#L3FILE ext.dtx', '#L4LABEL MASTER', '#L4FILE mstr.dtx', ''].join('\r\n');

beforeEach(() => recent.clear());

describe('足す', () => {
  it('写し：チップもテンポも写して set.def に載せ、その譜面へ切り替える。取り消すと、ファイルも set.def も元のまま', async () => {
    const folder = await open({ 'mstr.dtx': song('840'), 'ext.dtx': song('700') }, SET);
    const before = names(folder);
    const setDef = await bytesOf(folder, 'set.def');
    expect((await readSlots()).rows.map((r) => `${r.slot}:${r.file ?? ''}`)).toEqual(['BASIC:', 'ADVANCED:', 'EXTREME:ext.dtx', 'MASTER:mstr.dtx']);

    expect(await addDifficulty({ slot: 'ADVANCED', from: 'copy', sourceSlot: 'MASTER' })).toBe(true);
    expect(useEditor.getState().meta.fileName).toBe('adv.dtx');
    expect(drums(useEditor.getState().doc)).toBe(16);
    expect(tabs()).toEqual(['ADVANCED:adv.dtx', 'EXTREME:ext.dtx', 'MASTER:mstr.dtx']);
    // 選曲の文字の色と注釈は残る
    expect(await textOf(folder, 'set.def')).toBe(
      ['#TITLE テスト', '; 手で書いた注釈', '#FONTCOLOR #FFD040', '#L2LABEL ADVANCED', '#L2FILE adv.dtx', '#L3LABEL EXTREME', '#L3FILE ext.dtx', '#L4LABEL MASTER', '#L4FILE mstr.dtx', ''].join('\r\n'),
    );
    expect(lastToast().text).toContain('ADVANCED を足しました（adv.dtx）');

    await undo();
    expect(useEditor.getState().meta.fileName).toBe('mstr.dtx');
    expect(names(folder)).toEqual(before);
    expect(await bytesOf(folder, 'set.def')).toEqual(setDef);
    expect(tabs()).toEqual(['EXTREME:ext.dtx', 'MASTER:mstr.dtx']);
  });

  it('空：ドラムのチップだけ無く、テンポ・拍子・原曲と、曲の終わりは残す', async () => {
    const src = song('840');
    const d = emptied(src);
    expect(d.chips.map((c) => c.ch)).toEqual([CH.BGM]);
    expect(d.fields).toMatchObject({ BPM: '150', WAV01: 'bgm.ogg', WAV02: 'bd.ogg' });
    expect(d.barLengths).toEqual({ 2: 0.75 });
    expect(drums(src)).toBe(16);

    const folder = await open({ 'mstr.dtx': song('840') }, SET);
    await addDifficulty({ slot: 'BASIC', from: 'empty', sourceSlot: 'MASTER' });
    const written = parseDtx(await textOf(folder, 'bsc.dtx')).doc;
    expect(drums(written)).toBe(0);
    expect(written.endMeasure).toBe(4);
  });

  it('set.def が無い曲：開いていた譜面と、名前で難易度が分かる譜面も一緒に載せる。取り消すと set.def も無くなる', async () => {
    const folder = await open({ 'mstr.dtx': song('840'), 'ext.dtx': song('700') });
    await addDifficulty({ slot: 'BASIC', from: 'copy', sourceSlot: 'MASTER' });
    expect(await textOf(folder, 'set.def')).toBe(['#TITLE テスト', '#L1LABEL BASIC', '#L1FILE bsc.dtx', '#L3LABEL EXTREME', '#L3FILE ext.dtx', '#L4LABEL MASTER', '#L4FILE mstr.dtx', ''].join('\r\n'));
    await undo();
    expect(findFile(folder, 'set.def')).toBeUndefined();
  });

  it('ファイル名：曲の付け方に合わせ、同じ名前があれば番号を付ける', async () => {
    const folder = await open({ 'mas.dtx': song('840'), 'bas.dtx': song('300') }, '#TITLE A\r\n#L4LABEL MASTER\r\n#L4FILE mas.dtx\r\n');
    expect(addFileName(folder, 'mas.dtx', 'EXTREME')).toBe('ext.dtx');
    expect(addFileName(folder, 'mas.dtx', 'BASIC')).toBe('bas_2.dtx');
    expect(addFileName(folder, 'song_mstr.dtx', 'ADVANCED')).toBe('song_adv.dtx');
    expect(addFileName(folder, 'bas.dtx', 'MASTER')).toBe('mas_2.dtx');
  });

  it('Shift_JIS に無い字のある UTF-16 の set.def は、字を「?」にしないよう UTF-16 のまま', async () => {
    const text = '#TITLE 사랑 テスト\r\n#L4LABEL MASTER\r\n#L4FILE mstr.dtx\r\n';
    const folder = await open({ 'mstr.dtx': song('840') }, encodeDtx(text, 'utf-16le').bytes);
    await addDifficulty({ slot: 'BASIC', from: 'copy', sourceSlot: 'MASTER' });
    const dec = decodeDtx(await bytesOf(folder, 'set.def'));
    expect(dec.encoding).toBe<DtxEncoding>('utf-16le');
    expect(dec.text).toContain('#TITLE 사랑 テスト');
    expect(dec.text).toContain('#L1FILE bsc.dtx');
  });

  it('あるのに読めない set.def は、作り直さずに知らせる', async () => {
    const folder = await open({ 'mstr.dtx': song('840') }, SET);
    const before = names(folder);
    const f = findFile(folder, 'set.def')!;
    folder.files.set('set.def', { ...f, getFile: () => Promise.reject(new DOMException('locked', 'NotReadableError')) });
    expect(await addDifficulty({ slot: 'BASIC', from: 'copy', sourceSlot: 'MASTER' })).toBe(false);
    expect(names(folder)).toEqual(before);
    expect(lastToast().text).toContain('set.def を読めませんでした');
  });
});

describe('消す', () => {
  it('譜面と作業ファイルを消し、set.def からその行だけを外す。取り消すと元のまま', async () => {
    const folder = await open({ 'ext.dtx': song('700'), 'mstr.dtx': song('840') }, SET);
    const setDef = await bytesOf(folder, 'set.def');
    expect(await removeDifficulty('ext.dtx')).toBe(true);
    // 開いていた譜面なので、残る譜面へ移っている
    expect(useEditor.getState().meta.fileName).toBe('mstr.dtx');
    expect(findFile(folder, 'ext.dtx')).toBeUndefined();
    expect(findFile(folder, 'bgm.ogg')).toBeTruthy();
    expect(await textOf(folder, 'set.def')).toBe(['; 手で書いた注釈', '#TITLE テスト', '#FONTCOLOR #FFD040', '#L4LABEL MASTER', '#L4FILE mstr.dtx', ''].join('\r\n'));
    expect(tabs()).toEqual(['MASTER:mstr.dtx']);
    // 最後の 1 つは消さない
    expect(await removeDifficulty('mstr.dtx')).toBe(false);

    await undo();
    expect(await bytesOf(folder, 'set.def')).toEqual(setDef);
    expect(drums(parseDtx(await textOf(folder, 'ext.dtx')).doc)).toBe(16);
    expect(useEditor.getState().meta.fileName).toBe('ext.dtx');
  });

  it('保存していない続きの控えも、取り消すと戻る', async () => {
    const folder = await open({ 'mstr.dtx': song('840'), 'ext.dtx': song('700') }, SET);
    const id = recentIdFor(folder, 'ext.dtx');
    const draft = { id, title: 'テスト', artist: '', bpm: '150', level: '7.00', fileName: 'ext.dtx', folderName: 'テスト', text: serializeDtx(song('710')), saved: false, updatedAt: Date.now() + 1000 } satisfies RecentEntry;
    recent.set(id, draft);
    await removeDifficulty('ext.dtx');
    expect(recent.has(id)).toBe(false);
    await undo();
    expect(recent.get(id)?.text).toBe(draft.text);
  });
});

describe('set.def に載せる', () => {
  it('載っていない譜面が分かり、選んだ難易度で載せられる', async () => {
    const folder = await open({ 'mstr.dtx': song('840'), 'easy.dtx': song('300') }, SET.replace(/#L3.*\r\n/g, ''));
    expect(await unlistedCharts(folder)).toEqual(['easy.dtx']);
    expect(await listInSetDef('easy.dtx', 'BASIC')).toBe(true);
    expect(await unlistedCharts(folder)).toEqual([]);
    expect(await textOf(folder, 'set.def')).toContain('#FONTCOLOR #FFD040\r\n#L1LABEL BASIC\r\n#L1FILE easy.dtx\r\n#L4LABEL MASTER\r\n#L4FILE mstr.dtx\r\n');
  });
  it('足す窓の 4 つの難易度：載っていない譜面に印が付く。同じ難易度の譜面が 2 つなら、載っている方を出す', async () => {
    const charts = { 'mstr.dtx': song('840'), 'ext.dtx': song('700'), 'bsc.dtx': song('300'), 'bsc_2.dtx': song('200') };
    const set = SET.replace(/#L3.*\r\n/g, '').replace('#L4LABEL', '#L1LABEL BASIC\r\n#L1FILE bsc_2.dtx\r\n#L4LABEL');
    await open(charts, set);
    const rows = async () => (await readSlots()).rows.map((r) => `${r.slot}:${r.file ?? '-'}${r.unlisted ? '（無い）' : ''}`);
    expect(await rows()).toEqual(['BASIC:bsc_2.dtx', 'ADVANCED:-', 'EXTREME:ext.dtx（無い）', 'MASTER:mstr.dtx']);
    expect(await listInSetDef('ext.dtx', 'EXTREME')).toBe(true);
    expect(await rows()).toEqual(['BASIC:bsc_2.dtx', 'ADVANCED:-', 'EXTREME:ext.dtx', 'MASTER:mstr.dtx']);
  });
  it('set.def が無い曲では、載っていない印を付けない', async () => {
    await open({ 'mstr.dtx': song('840'), 'ext.dtx': song('700') });
    expect((await readSlots()).rows.some((r) => r.unlisted)).toBe(false);
  });
});
