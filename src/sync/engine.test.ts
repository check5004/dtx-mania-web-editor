// PC どうしの同期を通しで確かめる：偽の Drive（fakeDrive）と、何台かの PC の DTXFiles（メモリのフォルダ）。
// PC に役割は無い（どの PC も作れて遊べる）。make・play は、その試験でおもに直す PC・遊ぶ PC というだけ。
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { FakeDrive } from '../drive/fakeDrive.testutil';
import { MemDirHandle, now, tick } from './memfs.testutil';

const { setDriveAuth } = await import('../drive/api');
const { forgetRoot, parseLink } = await import('../drive/sync');
const { runSync, restoreBackup, stopSong, listPcs, forgetPc, dropRemovedSong, driveOverview } = await import('./engine');
const { DEFAULT_SETTINGS, emptyState } = await import('./types');
type LibAccess = import('./engine').LibAccess;
type LibSongRef = import('./engine').LibSongRef;
type SyncState = import('./types').SyncState;
type SyncSettings = import('./types').SyncSettings;
type RunReport = import('./types').RunReport;

let drive: FakeDrive;

beforeEach(() => {
  drive = new FakeDrive(() => tick(1000));
  vi.stubGlobal('fetch', drive.fetch);
  setDriveAuth(async () => drive.token, () => {});
  forgetRoot();
});

/** NX のように曲のフォルダを探す（譜面か set.def があるフォルダ。box.def のフォルダは BOX） */
async function scan(root: MemDirHandle): Promise<LibSongRef[]> {
  const out: LibSongRef[] = [];
  const walk = async (d: MemDirHandle, path: string[]) => {
    const names = [...d.files.keys()];
    const charts = names.filter((n) => /\.dtx$/i.test(n));
    if (charts.length || names.some((n) => n.toLowerCase() === 'set.def')) {
      const link = d.files.get('.dtxe-drive.json');
      const text = link ? new TextDecoder().decode(link.data) : '';
      const drive = parseLink(text) ? 'linked' : text.includes('"skip":true') ? 'skip' : null;
      out.push({ root: '', path, title: path[path.length - 1], artist: 'Demo', bpm: '150', edited: names.some((n) => n.endsWith('.dtxe.json')), drive, charts: charts.length, updated: 0 });
    }
    for (const [n, s] of d.dirs) await walk(s, [...path, n]);
  };
  await walk(root, []);
  return out;
}

interface Pc {
  name: string;
  root: MemDirHandle;
  state: SyncState;
  settings: SyncSettings;
  open?: MemDirHandle;
  /** 一覧を読み直すように知らせた曲のフォルダ */
  touched: string[];
}

function pc(name: string, o: Partial<SyncSettings> = {}): Pc {
  return { name, root: new MemDirHandle('DTXFiles'), state: emptyState(), touched: [], settings: { ...DEFAULT_SETTINGS, on: true, pc: name, pcId: name.toLowerCase(), ...o } };
}

async function libOf(p: Pc): Promise<LibAccess> {
  return {
    songs: await scan(p.root),
    rootDir: async () => p.root as unknown as FileSystemDirectoryHandle,
    libPath: (_r, path) => [...path],
    placeOf: (lib) => ({ root: '', path: [...lib] }),
    isOpen: async (dir) => !!p.open && (dir as unknown) === p.open,
    touched: (_root, path) => p.touched.push(path.join('/')),
  };
}

async function sync(p: Pc, o: { dry?: boolean; why?: RunReport['why']; only?: string } = {}): Promise<RunReport> {
  return runSync({ settings: p.settings, lib: await libOf(p), state: p.state, why: o.why ?? 'manual', dry: o.dry, now, ...(o.only ? { only: { root: '', path: o.only.split('/') } } : {}) });
}

/** NX が書く score.ini（ドラムだけ） */
function score(plays: number, hi: number, last: string, hist: string[] = []) {
  return [
    '[File]',
    'Title=Neon Skyline',
    `PlayCountDrums=${plays}`,
    `ClearCountDrums=${plays}`,
    'BestRankDrums=2',
    `HistoryCount=${plays}`,
    ...[0, 1, 2, 3, 4].map((i) => `History${i}=${hist[i] ?? ''}`),
    'BGMAdjust=0',
    '',
    '[HiScore.Drums]',
    `Score=${hi}`,
    'PlaySkill=80',
    '[HiSkill.Drums]',
    `Score=${hi}`,
    'PlaySkill=80',
    '[LastPlay.Drums]',
    `Score=${hi}`,
    `DateTime=${last}`,
    '',
  ].join('\r\n');
}

const SONG = 'オリジナル/Neon Skyline';
const LIB = 'DTX Web Editor/DTXFiles';

function makeSong(p: Pc) {
  p.root.put('オリジナル/box.def', '#TITLE オリジナル\r\n');
  p.root.put(`${SONG}/set.def`, '#TITLE Neon Skyline\r\n#L4LABEL MASTER\r\n#L4FILE mstr.dtx\r\n');
  p.root.put(`${SONG}/mstr.dtx`, '#TITLE Neon Skyline\r\n#BPM 150\r\n');
  p.root.put(`${SONG}/adv.dtx`, '#TITLE Neon Skyline\r\n#DLEVEL 50\r\n');
  p.root.put(`${SONG}/bgm.ogg`, 'OGG-DATA');
  p.root.put(`${SONG}/mstr.dtxe.json`, '{"v":1}');
}

describe('PC どうしの同期（2 台で）', () => {
  it('デスクトップ の曲を Drive の DTXFiles/<BOX>/<曲> に送り、ノートPC に同じ BOX で取る（box.def も）', async () => {
    const make = pc('デスクトップ');
    makeSong(make);
    // 直していない曲は送らない（作った曲だけ）
    make.root.put('J-POP/Other/other.dtx', '#TITLE Other');
    const r1 = await sync(make);
    expect(r1.songs.map((s) => [s.lib, s.where, s.sent.length])).toEqual([[SONG, 'new', 5]]);
    expect(drive.tree(LIB)).toEqual(['オリジナル/Neon Skyline/adv.dtx', 'オリジナル/Neon Skyline/bgm.ogg', 'オリジナル/Neon Skyline/mstr.dtx', 'オリジナル/Neon Skyline/mstr.dtxe.json', 'オリジナル/Neon Skyline/set.def', 'オリジナル/box.def']);
    // 曲のフォルダに印（iPad の「Drive から開く」でも見つかる）
    expect(drive.byPath(`${LIB}/${SONG}`)?.appProperties?.dtxe).toBe('song');
    // 送っただけでも、一覧を読み直す（「同期する曲」の印が付く）
    expect(make.touched).toEqual([SONG]);

    const play = pc('ノートPC');
    // 下見：何も書かずに、取る曲を出す
    const dry = await sync(play, { dry: true, why: 'first' });
    expect(dry.songs.map((s) => [s.lib, s.where, s.got.length])).toEqual([[SONG, 'none', 5]]);
    expect(play.root.list()).toEqual([]);
    await sync(play, { why: 'first' });
    expect(play.root.list()).toEqual(['オリジナル/Neon Skyline/.dtxe-drive.json', 'オリジナル/Neon Skyline/adv.dtx', 'オリジナル/Neon Skyline/bgm.ogg', 'オリジナル/Neon Skyline/mstr.dtx', 'オリジナル/Neon Skyline/mstr.dtxe.json', 'オリジナル/Neon Skyline/set.def', 'オリジナル/box.def']);
    expect(play.root.read('オリジナル/box.def')).toBe('#TITLE オリジナル\r\n');
  });

  it('同期しないまま作る・遊ぶが進んでも、譜面はデスクトップ から、成績はノートPC から届く（聞かない）', async () => {
    const make = pc('デスクトップ');
    const play = pc('ノートPC');
    makeSong(make);
    await sync(make);
    await sync(play);
    // 同時に進む：デスクトップ は MASTER を直し、ノートPC は遊んだ（成績とゴーストを NX が書く）
    make.root.put(`${SONG}/mstr.dtx`, '#TITLE Neon Skyline\r\n#BPM 150\r\n#00111: 01\r\n');
    play.root.put(`${SONG}/mstr.dtx.score.ini`, score(1, 845100, '2026/11/13 21:40:00', ['1.26/11/13 Cleared (S)']));
    play.root.put(`${SONG}/mstr.dtx.hiscore.dr.ghost`, 'GHOST-PLAY');
    const r1 = await sync(play);
    expect(r1.songs[0].scoresSent).toEqual(['mstr.dtx']);
    const r2 = await sync(make);
    expect(r2.songs[0].sent).toEqual(['mstr.dtx']);
    expect(r2.songs[0].scoresGot).toEqual(['mstr.dtx']);
    expect(r2.asks).toEqual([]);
    const r3 = await sync(play);
    expect(r3.songs[0].got).toEqual(['mstr.dtx']);
    expect(play.root.read(`${SONG}/mstr.dtx`)).toContain('#00111: 01');
    expect(make.root.read(`${SONG}/mstr.dtx.score.ini`)).toContain('PlayCountDrums=1');
    expect(make.root.read(`${SONG}/mstr.dtx.hiscore.dr.ghost`)).toBe('GHOST-PLAY');
  });

  it('両方の PC で遊んだら、成績をまとめる（回数は足し、いい記録は良い方。ゴーストはその方から）', async () => {
    const make = pc('デスクトップ');
    const play = pc('ノートPC');
    makeSong(make);
    make.root.put(`${SONG}/mstr.dtx.score.ini`, score(5, 700000, '2026/11/10 20:00:00', ['5.26/11/10 Cleared']));
    make.root.put(`${SONG}/mstr.dtx.hiscore.dr.ghost`, 'GHOST-OLD');
    await sync(make);
    await sync(play);
    // デスクトップ で 2 回（点は低い）、ノートPC で 4 回（いい点）
    make.root.put(`${SONG}/mstr.dtx.score.ini`, score(7, 650000, '2026/11/12 23:05:00', ['7.26/11/12 Failed', '6.26/11/12 Failed', '5.26/11/10 Cleared']));
    make.root.put(`${SONG}/mstr.dtx.lastplay.dr.ghost`, 'LAST-MAKE');
    play.root.put(`${SONG}/mstr.dtx.score.ini`, score(9, 845100, '2026/11/13 21:40:00', ['9.26/11/13 Cleared (S)', '8.26/11/13 Cleared', '7.26/11/11 Cleared', '6.26/11/11 Cleared', '5.26/11/10 Cleared']));
    play.root.put(`${SONG}/mstr.dtx.hiscore.dr.ghost`, 'GHOST-PLAY');
    play.root.put(`${SONG}/mstr.dtx.lastplay.dr.ghost`, 'LAST-PLAY');
    await sync(make);
    const r = await sync(play);
    expect(r.songs[0].merged).toEqual([{ chart: 'mstr.dtx', plays: 2 }]);
    await sync(make);
    for (const p of [make, play]) {
      const t = p.root.read(`${SONG}/mstr.dtx.score.ini`)!;
      expect(t).toContain('PlayCountDrums=11');
      expect(t).toContain('Score=845100');
      expect(t).toContain('DateTime=2026/11/13 21:40:00');
      expect(t).toContain('History0=11.26/11/13 Cleared (S)');
      expect(p.root.read(`${SONG}/mstr.dtx.hiscore.dr.ghost`)).toBe('GHOST-PLAY');
      expect(p.root.read(`${SONG}/mstr.dtx.lastplay.dr.ghost`)).toBe('LAST-PLAY');
    }
  });

  it('初めての同期で両方に成績があったら、回数は多い方に（同じ回数を 2 回数えない）。いい記録は良い方', async () => {
    const make = pc('デスクトップ');
    makeSong(make);
    make.root.put(`${SONG}/mstr.dtx.score.ini`, score(2, 500000, '2026/11/10 20:00:00', ['2.26/11/10 Cleared', '1.26/11/10 Cleared']));
    await sync(make, { why: 'first' });
    // 前に USB で写した曲（写したあとに 3 回遊んだ）
    const play = pc('ノートPC');
    makeSong(play);
    play.root.put(`${SONG}/mstr.dtx.score.ini`, score(5, 600000, '2026/11/12 21:00:00', ['5.26/11/12 Cleared', '4.26/11/12 Cleared', '3.26/11/11 Cleared']));
    const r = await sync(play, { why: 'first' });
    expect(r.songs[0].merged).toEqual([{ chart: 'mstr.dtx', plays: 0, max: true }]);
    const ini = play.root.read(`${SONG}/mstr.dtx.score.ini`);
    expect(ini).toContain('PlayCountDrums=5');
    expect(ini).toContain('Score=600000');
  });

  it('両方で同じ譜面を直したら新しい方を残し、もう一方は控えへ（控えから戻せる）', async () => {
    const make = pc('デスクトップ');
    const play = pc('ノートPC');
    makeSong(make);
    await sync(make);
    await sync(play);
    make.root.put(`${SONG}/adv.dtx`, 'ADV-BY-MAKE');
    play.root.put(`${SONG}/adv.dtx`, 'ADV-BY-PLAY'); // あとで直した
    await sync(make);
    const r = await sync(play);
    expect(r.songs[0].newer.map((n) => [n.path, n.kept, n.dev])).toEqual([['adv.dtx', 'local', 'デスクトップ']]);
    await sync(make);
    expect(make.root.read(`${SONG}/adv.dtx`)).toBe('ADV-BY-PLAY');
    // デスクトップ の版は Drive の控えに
    const bak = drive.tree('DTX Web Editor/控え');
    expect(bak).toHaveLength(1);
    expect(bak[0]).toMatch(/^\d{4}-\d{2}-\d{2}\/Neon Skyline\/adv\.dtx$/);
    expect(drive.text(`DTX Web Editor/控え/${bak[0]}`)).toBe('ADV-BY-MAKE');
    // 戻す：控えの版を新しい方として送る。どちらの PC もその版になる
    const driveId = r.songs[0].driveId;
    await restoreBackup({ lib: await libOf(play), state: play.state, settings: play.settings, driveId, path: 'adv.dtx', backupId: r.songs[0].newer[0].backup! });
    expect(play.root.read(`${SONG}/adv.dtx`)).toBe('ADV-BY-MAKE');
    await sync(make);
    expect(make.root.read(`${SONG}/adv.dtx`)).toBe('ADV-BY-MAKE');
  });

  it('両方で直して、あとで同期した PC の版が古いとき：Drive の版を取って控えへ。先に送った PC は送り直さない', async () => {
    const make = pc('デスクトップ');
    const play = pc('ノートPC');
    makeSong(make);
    await sync(make);
    await sync(play);
    play.root.put(`${SONG}/adv.dtx`, 'ADV-BY-PLAY'); // 先に直した
    make.root.put(`${SONG}/adv.dtx`, 'ADV-BY-MAKE'); // あとで直した
    const r1 = await sync(make);
    expect(r1.songs[0].sent).toEqual(['adv.dtx']);
    const r2 = await sync(play);
    expect(r2.songs[0].newer.map((n) => [n.path, n.kept, n.dev])).toEqual([['adv.dtx', 'remote', 'デスクトップ']]);
    expect(play.root.read(`${SONG}/adv.dtx`)).toBe('ADV-BY-MAKE');
    // デスクトップ：何も変わっていない
    const r3 = await sync(make);
    expect(r3.songs).toEqual([]);
    const r4 = await sync(play);
    expect(r4.songs).toEqual([]);
  });

  it('この PC で消したファイルは Drive でゴミ箱へ、ほかの PC でも消える（成績は消さない）', async () => {
    const make = pc('デスクトップ');
    const play = pc('ノートPC');
    makeSong(make);
    make.root.put(`${SONG}/old.wav`, 'WAV');
    make.root.put(`${SONG}/mstr.dtx.score.ini`, score(1, 1, ''));
    await sync(make);
    await sync(play);
    make.root.remove(`${SONG}/old.wav`);
    make.root.remove(`${SONG}/mstr.dtx.score.ini`);
    const r1 = await sync(make);
    expect(r1.songs[0].trashed).toEqual(['old.wav']);
    // 成績は消さずに取り直す
    expect(make.root.has(`${SONG}/mstr.dtx.score.ini`)).toBe(true);
    const r2 = await sync(play);
    expect(r2.songs[0].deleted).toEqual(['old.wav']);
    expect(play.root.has(`${SONG}/old.wav`)).toBe(false);
  });

  it('難易度を 1 つ消す（譜面・作業ファイル・set.def の行）：ほかの PC でも消えて、戻ってこない', async () => {
    const make = pc('デスクトップ');
    const play = pc('ノートPC');
    makeSong(make);
    make.root.put(`${SONG}/adv.dtxe.json`, '{"v":1}');
    make.root.put(`${SONG}/adv.dtx.score.ini`, '[File]\r\nTitle=Neon Skyline\r\n');
    make.root.put(`${SONG}/set.def`, '#TITLE Neon Skyline\r\n#L2LABEL ADVANCED\r\n#L2FILE adv.dtx\r\n#L4LABEL MASTER\r\n#L4FILE mstr.dtx\r\n');
    await sync(make);
    await sync(play);
    // エディタの「この難易度を消す…」と同じ（src/app/addDifficulty.ts の removeDifficulty）
    for (const f of ['adv.dtx', 'adv.dtxe.json']) make.root.remove(`${SONG}/${f}`);
    make.root.put(`${SONG}/set.def`, '#TITLE Neon Skyline\r\n#L4LABEL MASTER\r\n#L4FILE mstr.dtx\r\n');
    const r1 = await sync(make);
    expect(r1.asks).toEqual([]);
    expect([...r1.songs[0].trashed].sort()).toEqual(['adv.dtx', 'adv.dtxe.json']);
    const r2 = await sync(play);
    expect(r2.asks).toEqual([]);
    expect([...r2.songs[0].deleted].sort()).toEqual(['adv.dtx', 'adv.dtxe.json']);
    expect(play.root.read(`${SONG}/set.def`)).not.toContain('adv.dtx');
    // もう一度合わせても戻らない。DTXMania の成績は、どちらにも残る
    await sync(make);
    for (const p of [make, play]) {
      expect(p.root.has(`${SONG}/adv.dtx`)).toBe(false);
      expect(p.root.has(`${SONG}/adv.dtxe.json`)).toBe(false);
      expect(p.root.has(`${SONG}/adv.dtx.score.ini`)).toBe(true);
    }
  });

  it('一度にたくさん消えていたら、消さずに戻す', async () => {
    const make = pc('デスクトップ');
    makeSong(make);
    await sync(make);
    // 譜面を 1 つ残す（曲のフォルダのまま）
    for (const f of ['adv.dtx', 'bgm.ogg', 'set.def', 'mstr.dtxe.json']) make.root.remove(`${SONG}/${f}`);
    const r = await sync(make);
    expect(r.songs[0].trashed).toEqual([]);
    expect(r.songs[0].kept).toBe(4);
    expect(make.root.has(`${SONG}/bgm.ogg`)).toBe(true);
  });

  it('DTXMania が開いていて書けないファイルは、次の同期で', async () => {
    const make = pc('デスクトップ');
    const play = pc('ノートPC');
    makeSong(make);
    await sync(make);
    await sync(play);
    make.root.put(`${SONG}/bgm.ogg`, 'OGG-NEW');
    await sync(make);
    play.root.dirAt(SONG).locked.add('bgm.ogg');
    const r = await sync(play);
    expect(r.songs[0].later).toEqual(['bgm.ogg']);
    expect(play.root.read(`${SONG}/bgm.ogg`)).toBe('OGG-DATA');
    play.root.dirAt(SONG).locked.clear();
    // Drive では変わっていないが、この PC の記録が前のままなので取り直す
    const r2 = await sync(play);
    expect(r2.songs[0].got).toEqual(['bgm.ogg']);
    expect(play.root.read(`${SONG}/bgm.ogg`)).toBe('OGG-NEW');
  });

  it('変わっていなければ、Drive の曲の中を読み直さない（changes で見る）', async () => {
    const make = pc('デスクトップ');
    makeSong(make);
    await sync(make);
    await sync(make);
    drive.calls = [];
    const r = await sync(make, { why: 'timer' });
    expect(r.songs).toEqual([]);
    // 変化を聞く・曲の一覧を読むだけ（曲のフォルダの中は読まない）
    const lists = drive.calls.filter((c) => c === 'GET /drive/v3/files');
    expect(lists.length).toBeLessThanOrEqual(4);
    expect(drive.calls.some((c) => c.startsWith('POST') || c.startsWith('PATCH'))).toBe(false);
  });

  it('初めての同期で、この PC の版がほかの PC の譜面を置きかえるときは聞く', async () => {
    const make = pc('デスクトップ');
    makeSong(make);
    await sync(make);
    // USB で前に写した曲（譜面を少し直して新しい）
    const play = pc('ノートPC');
    makeSong(play);
    play.root.put(`${SONG}/adv.dtx`, 'ADV-LOCAL-NEWER');
    play.root.put(`${SONG}/mstr.dtx`, '#TITLE Neon Skyline\r\n#BPM 150\r\n'); // 同じ中身
    const dry = await sync(play, { dry: true, why: 'first' });
    expect(dry.asks.map((a) => [a.kind, a.kind === 'file' ? a.path : ''])).toEqual([['file', 'adv.dtx']]);
    // 答えるまでは、そのファイルは何もしない
    await sync(play, { why: 'first' });
    expect(drive.text(`${LIB}/${SONG}/adv.dtx`)).toContain('#DLEVEL 50');
    play.state.answers[dry.asks[0].id] = 'mine';
    const r = await sync(play);
    expect(r.songs[0].newer.map((n) => n.kept)).toEqual(['local']);
    expect(drive.text(`${LIB}/${SONG}/adv.dtx`)).toBe('ADV-LOCAL-NEWER');
  });

  it('iPad で作った曲（Drive の直下）は、選んだ BOX に取り、Drive でもその BOX へ動かす', async () => {
    const root = drive.add({ name: 'DTX Web Editor', parents: ['root'], appProperties: { dtxe: 'root' } });
    const song = drive.add({ name: 'Paper Moon', parents: [root.id], appProperties: { dtxe: 'song' }, description: JSON.stringify({ t: 'Paper Moon', a: 'iPad' }) });
    drive.add({ name: 'paper.dtx', parents: [song.id], content: new TextEncoder().encode('#TITLE Paper Moon') });
    const play = pc('ノートPC', { importBox: 'オリジナル' });
    await sync(play);
    expect(play.root.read('オリジナル/Paper Moon/paper.dtx')).toBe('#TITLE Paper Moon');
    expect(drive.byPath(`${LIB}/オリジナル/Paper Moon/paper.dtx`)).toBeTruthy();
  });

  it('同期をはじめる窓の Drive の様子：同期している PC と曲（並び・大きさ・BOX の外の曲。何も書かない）', async () => {
    // まだ何も無い Drive（フォルダも作らない）
    expect(await driveOverview()).toEqual({ pcs: [], songs: [] });
    expect(drive.files.size).toBe(0);
    const make = pc('デスクトップ');
    makeSong(make);
    await sync(make);
    const root = drive.byPath('DTX Web Editor')!;
    const ipad = drive.add({ name: 'Paper Moon', parents: [root.id], appProperties: { dtxe: 'song' }, description: JSON.stringify({ t: 'Paper Moon', a: 'iPad', s: 12 }) });
    drive.add({ name: 'paper.dtx', parents: [ipad.id], content: new TextEncoder().encode('#TITLE Paper Moon') });
    const before = JSON.stringify([...drive.files.values()]);
    const ov = await driveOverview();
    expect(JSON.stringify([...drive.files.values()])).toBe(before);
    expect(ov.pcs.map((p) => p.name)).toEqual(['デスクトップ']);
    const byName = new Map(ov.songs.map((s) => [s.name, s]));
    expect(byName.get('Neon Skyline')?.lib).toEqual(['オリジナル', 'Neon Skyline']);
    expect(byName.get('Neon Skyline')?.title).toBe('Neon Skyline');
    expect(byName.get('Neon Skyline')?.bytes).toBeGreaterThan(0);
    expect(byName.get('Paper Moon')).toEqual({ id: ipad.id, name: 'Paper Moon', title: 'Paper Moon', lib: null, bytes: 12 });
  });

  it('開いている曲は、この PC の譜面を書きかえない（成績は合わせる）', async () => {
    const make = pc('デスクトップ');
    const play = pc('ノートPC');
    makeSong(make);
    await sync(make);
    await sync(play);
    make.root.put(`${SONG}/mstr.dtx`, 'MSTR-NEW');
    make.root.put(`${SONG}/mstr.dtx.score.ini`, score(3, 1, ''));
    await sync(make);
    play.open = play.root.dirAt(SONG);
    const r = await sync(play);
    expect(r.songs[0].wait).toEqual(['mstr.dtx']);
    expect(r.songs[0].scoresGot).toEqual(['mstr.dtx']);
    expect(play.root.read(`${SONG}/mstr.dtx`)).not.toBe('MSTR-NEW');
    play.open = undefined;
    await sync(play);
    expect(play.root.read(`${SONG}/mstr.dtx`)).toBe('MSTR-NEW');
  });

  it('場所が違って曲名とアーティストが同じなら、同じ曲か聞く（答えるまで送りも取りもしない）', async () => {
    const make = pc('デスクトップ');
    makeSong(make);
    await sync(make);
    const play = pc('ノートPC');
    play.root.put('Neon Skyline/mstr.dtx', '#TITLE Neon Skyline');
    play.root.put('Neon Skyline/mstr.dtxe.json', '{}');
    const dry = await sync(play, { dry: true, why: 'first' });
    expect(dry.asks.map((a) => a.kind)).toEqual(['same']);
    play.state.answers[dry.asks[0].id] = 'join';
    await sync(play);
    // 同じ曲：この PC の場所のまま合わせる（BOX の外に、Drive の曲のファイルが届く）
    expect(play.root.has('Neon Skyline/bgm.ogg')).toBe(true);
    expect(play.root.has('オリジナル/Neon Skyline/mstr.dtx')).toBe(false);
  });

  it('ほかの PC で同期から外した曲（Drive のゴミ箱）：この PC の曲は残し、同期からも外す', async () => {
    const make = pc('デスクトップ');
    const play = pc('ノートPC');
    makeSong(make);
    const r = await sync(make);
    await sync(play);
    drive.trash(r.songs[0].driveId);
    await sync(play);
    expect(play.root.has(`${SONG}/mstr.dtx`)).toBe(true);
    expect(play.root.read(`${SONG}/.dtxe-drive.json`)).toContain('"skip":true');
  });

  it('曲のフォルダごと消して「ほかの PC でも消す」：ほかの PC でも、前のままなら消す（直していたら残す）', async () => {
    const make = pc('デスクトップ');
    const play = pc('ノートPC');
    const living = pc('リビングPC');
    makeSong(make);
    await sync(make);
    await sync(play);
    await sync(living);
    // リビングPC では直していた
    living.root.put(`${SONG}/adv.dtx`, 'ADV-NOTE');
    make.root.remove(SONG);
    const r = await sync(make);
    expect(r.asks.map((a) => a.kind)).toEqual(['gone']);
    make.state.answers[r.asks[0].id] = 'trash';
    await sync(make);
    const r2 = await sync(play);
    expect(r2.songs[0].removed).toBe(true);
    expect(play.root.list()).toEqual(['オリジナル/box.def']);
    const r3 = await sync(living);
    expect(r3.songs[0].removed).toBeUndefined();
    expect(living.root.read(`${SONG}/adv.dtx`)).toBe('ADV-NOTE');
    expect(living.root.read(`${SONG}/.dtxe-drive.json`)).toContain('"skip":true');
  });

  it('曲のフォルダが無いとき「Drive から取り直す」：取り直す', async () => {
    const make = pc('デスクトップ');
    makeSong(make);
    await sync(make);
    make.root.remove(SONG);
    const r = await sync(make);
    make.state.answers[r.asks[0].id] = 'get';
    await sync(make);
    expect(make.root.read(`${SONG}/adv.dtx`)).toContain('#DLEVEL 50');
  });

  it('同期をやめた曲：Drive ではゴミ箱へ、ほかの PC は曲を残して同期から外す', async () => {
    const make = pc('デスクトップ');
    const play = pc('ノートPC');
    makeSong(make);
    await sync(make);
    await sync(play);
    await stopSong({ lib: await libOf(make), state: make.state, root: '', path: SONG.split('/') });
    expect(drive.tree(LIB)).toEqual(['オリジナル/box.def']);
    await sync(play);
    expect(play.root.read(`${SONG}/mstr.dtx`)).toContain('#BPM 150');
    expect(play.root.read(`${SONG}/.dtxe-drive.json`)).toContain('"skip":true');
    // デスクトップ で直しても、もう送らない
    make.root.put(`${SONG}/mstr.dtx`, 'CHANGED');
    const r = await sync(make);
    expect(r.songs).toEqual([]);
  });

  it('同期しない曲も成績だけ合わせる：両方の PC にある曲の成績をまとめ、無い PC には取らない', async () => {
    const make = pc('デスクトップ', { scoresOnly: true });
    const play = pc('ノートPC', { scoresOnly: true });
    const living = pc('リビングPC', { scoresOnly: true });
    for (const p of [make, play]) {
      p.root.put('J-POP/Sunny/sunny.dtx', '#TITLE Sunny');
      p.root.put('J-POP/Sunny/sunny.wav', 'WAV');
    }
    make.root.put('J-POP/Sunny/sunny.dtx.score.ini', score(2, 500000, '2026/11/12 20:00:00', ['2.26/11/12 Cleared']));
    const r1 = await sync(make);
    expect(r1.songs.map((s) => [s.lib, s.play, s.scoresSent])).toEqual([['J-POP/Sunny', true, ['sunny.dtx']]]);
    // 譜面・音は送らない
    expect(drive.tree(LIB)).toEqual(['J-POP/Sunny/sunny.dtx.score.ini']);
    // ノートPC にも成績が届く
    await sync(play);
    expect(play.root.read('J-POP/Sunny/sunny.dtx.score.ini')).toContain('PlayCountDrums=2');
    // 両方で遊ぶ（デスクトップ で 2 回、ノートPC で 3 回）
    make.root.put('J-POP/Sunny/sunny.dtx.score.ini', score(4, 500000, '2026/11/13 19:00:00', ['4.26/11/13 Cleared', '3.26/11/13 Cleared', '2.26/11/12 Cleared']));
    play.root.put('J-POP/Sunny/sunny.dtx.score.ini', score(5, 600000, '2026/11/13 20:00:00', ['5.26/11/13 Cleared', '4.26/11/13 Cleared', '3.26/11/13 Cleared', '2.26/11/12 Cleared']));
    await sync(make);
    const r2 = await sync(play);
    expect(r2.songs[0].news).toEqual([{ chart: 'sunny.dtx', plays: 2, best: false, rank: 'A', skill: 80, merged: true }]);
    await sync(make);
    expect(make.root.read('J-POP/Sunny/sunny.dtx.score.ini')).toContain('PlayCountDrums=7');
    // 曲の無い PC には成績だけの曲を取らない
    await sync(living);
    expect(living.root.list()).toEqual([]);
  });

  it('曲の無い成績だけの曲は Drive に作らない（まだ遊んでいない）', async () => {
    const make = pc('デスクトップ', { scoresOnly: true });
    make.root.put('J-POP/Sunny/sunny.dtx', '#TITLE Sunny');
    await sync(make);
    expect(drive.tree(LIB)).toEqual([]);
    expect(make.root.has('J-POP/Sunny/.dtxe-drive.json')).toBe(false);
  });

  it('設定を変えたら（動画も送る）、Drive の曲の中を読み直して足りない物を取る', async () => {
    const make = pc('デスクトップ');
    const play = pc('ノートPC', { video: false });
    makeSong(make);
    make.root.put(`${SONG}/movie.mp4`, 'MP4');
    await sync(make);
    await sync(play);
    expect(play.root.has(`${SONG}/movie.mp4`)).toBe(false);
    await sync(play, { why: 'timer' });
    play.settings = { ...play.settings, video: true };
    const r = await sync(play, { why: 'timer' });
    expect(r.songs[0].got).toEqual(['movie.mp4']);
    // 同じ名前のファイルを Drive にもう 1 つ作らない
    expect(drive.tree(LIB).filter((f) => f.endsWith('movie.mp4'))).toHaveLength(1);
  });

  it('PC の時計がずれていたら、両方で直した譜面の新しい方を決めずに聞く', async () => {
    drive = new FakeDrive(() => tick(1000) + 10 * 60_000);
    vi.stubGlobal('fetch', drive.fetch);
    setDriveAuth(async () => drive.token, () => {});
    const make = pc('デスクトップ');
    const play = pc('ノートPC');
    makeSong(make);
    await sync(make);
    await sync(play);
    make.root.put(`${SONG}/adv.dtx`, 'ADV-BY-MAKE');
    play.root.put(`${SONG}/adv.dtx`, 'ADV-BY-PLAY');
    await sync(make);
    const r = await sync(play);
    expect(r.asks.map((a) => (a.kind === 'file' ? [a.why, a.path] : a.kind))).toEqual([['clock', 'adv.dtx']]);
    expect(play.root.read(`${SONG}/adv.dtx`)).toBe('ADV-BY-PLAY');
    expect(drive.text(`${LIB}/${SONG}/adv.dtx`)).toBe('ADV-BY-MAKE');
    play.state.answers[r.asks[0].id] = 'theirs';
    await sync(play);
    expect(play.root.read(`${SONG}/adv.dtx`)).toBe('ADV-BY-MAKE');
  });

  it('保存したとき（1 曲だけ）は、ほかの曲の Drive の変化を次の同期に残す', async () => {
    const make = pc('デスクトップ');
    const play = pc('ノートPC');
    makeSong(make);
    make.root.put('オリジナル/Second/second.dtx', '#TITLE Second');
    make.root.put('オリジナル/Second/second.dtxe.json', '{}');
    await sync(make);
    await sync(play);
    make.root.put('オリジナル/Second/second.dtx', '#TITLE Second\r\n#BPM 99');
    await sync(make);
    play.root.put(`${SONG}/mstr.dtx`, 'SAVED-ON-PLAY');
    const r1 = await sync(play, { why: 'save', only: SONG });
    expect(r1.songs.map((s) => [s.lib, s.sent])).toEqual([[SONG, ['mstr.dtx']]]);
    const r2 = await sync(play, { why: 'timer' });
    expect(r2.songs.map((s) => [s.lib, s.got])).toEqual([['オリジナル/Second', ['second.dtx']]]);
  });

  describe('同じ曲を Drive に 2 つ作らない・「この PC に無い」はフォルダが無いときだけ', () => {
    const NANI = 'nani ga warui';
    const enc = (t: string) => new TextEncoder().encode(t);
    /** Drive の曲のフォルダ（ゴミ箱の物は除く） */
    const driveSongs = () => [...drive.files.values()].filter((f) => f.appProperties?.dtxe === 'song' && !drive.inTrash(f));
    const linkOf = (p: Pc, song: string) => parseLink(p.root.read(`${song}/.dtxe-drive.json`) ?? '')?.folderId;

    /** 前の版の「Drive にも保存」で、Drive の「DTX Web Editor」の直下に置いた曲 */
    function oldDriveSong() {
      const top = drive.add({ name: 'DTX Web Editor', parents: ['root'], appProperties: { dtxe: 'root' } });
      const song = drive.add({ name: NANI, parents: [top.id], appProperties: { dtxe: 'song' }, description: JSON.stringify({ t: 'なにが悪い', a: 'Demo' }) });
      drive.add({ name: 'nani.dtx', parents: [song.id], content: enc('#TITLE なにが悪い') });
      drive.add({ name: 'bgm.ogg', parents: [song.id], content: enc('OGG') });
      return song;
    }

    for (const how of ['つないでいない', 'つないであるが一覧の印が古い'] as const) {
      it(`前の版で Drive の直下に保存した曲は、DTXFiles の同じ所の曲と同じ曲として合わせる（${how}）`, async () => {
        const make = pc('デスクトップ', { scope: 'all' });
        make.root.put(`${NANI}/nani.dtx`, '#TITLE なにが悪い');
        make.root.put(`${NANI}/bgm.ogg`, 'OGG');
        const old = oldDriveSong();
        let stale = false;
        if (how !== 'つないでいない') {
          make.root.put(`${NANI}/.dtxe-drive.json`, JSON.stringify({ v: 1, folderId: old.id, name: NANI, files: {}, syncedAt: 1 }));
          stale = true;
        }
        const lib = await libOf(make);
        const r1 = await runSync({ settings: make.settings, lib: stale ? { ...lib, songs: lib.songs.map((s) => ({ ...s, drive: null })) } : lib, state: make.state, why: 'first', now });
        // 曲を送り直さない（中身は同じ）。Drive の曲は DTXFiles へ動かし、1 つのまま
        expect(r1.songs.flatMap((s) => s.sent)).toEqual([]);
        expect(r1.asks).toEqual([]);
        expect(driveSongs().map((f) => [f.id, drive.pathOf(f)])).toEqual([[old.id, `${LIB}/${NANI}`]]);
        expect(drive.tree(`${LIB}/${NANI}`)).toEqual(['bgm.ogg', 'nani.dtx']);
        expect(linkOf(make, NANI)).toBe(old.id);
        // 前の版は、ここで「この PC で合わせていた「nani ga warui」のフォルダがありません」と毎回聞いていた
        for (let i = 0; i < 2; i++) {
          const r = await sync(make, { why: 'timer' });
          expect(r.asks).toEqual([]);
          expect(r.songs).toEqual([]);
        }
      });
    }

    it('前の版が Drive に 2 つ作ってしまった曲：使っていない方を Drive のゴミ箱に移し、「この PC に無い」とは聞かない', async () => {
      const make = pc('デスクトップ');
      makeSong(make);
      const r1 = await sync(make);
      const keep = r1.songs[0].driveId;
      // 前の版の初めての同期で作った、もう 1 つの同じ曲（この PC の記録にも残っている。前に「この PC だけ消したままにする」と答えていても）
      const box = drive.byPath(`${LIB}/オリジナル`)!;
      const dup = drive.add({ name: 'Neon Skyline', parents: [box.id], appProperties: { dtxe: 'song', dev: 'デスクトップ' }, description: JSON.stringify({ t: 'Neon Skyline', a: 'Demo', u: now() }) });
      drive.add({ name: 'mstr.dtx', parents: [dup.id], content: enc(make.root.read(`${SONG}/mstr.dtx`)!) });
      make.state.songs[dup.id] = { ...make.state.songs[keep], dirs: { '': dup.id } };
      make.state.answers[`g:${dup.id}`] = 'leave';
      const r2 = await sync(make, { why: 'timer' });
      expect(r2.asks).toEqual([]);
      expect(r2.songs.map((s) => [s.lib, s.dup, s.driveId])).toEqual([[SONG, true, dup.id]]);
      expect(drive.inTrash(dup)).toBe(true);
      // 片付けた方には、残した方の印（ほかの PC がつなぎ直す）
      expect(dup.appProperties).toMatchObject({ dtxe: 'song', dup: keep });
      expect(make.state.songs[dup.id]).toBeUndefined();
      expect(make.state.answers[`g:${dup.id}`]).toBeUndefined();
      expect(linkOf(make, SONG)).toBe(keep);
      expect(driveSongs().map((f) => f.id)).toEqual([keep]);
      const r3 = await sync(make, { why: 'timer' });
      expect(r3.asks).toEqual([]);
      expect(r3.songs).toEqual([]);
    });

    it('片付けた方とつないでいたほかの PC は、残した方につなぎ直す（同期から外さない）', async () => {
      const make = pc('デスクトップ');
      const play = pc('ノートPC');
      makeSong(play);
      const r0 = await sync(play);
      const other = drive.files.get(r0.songs[0].driveId)!;
      // デスクトップ が、ノートPC の方に気づかずにもう 1 つ作ってしまった（前の版の形）
      other.appProperties = { ...other.appProperties, dtxe: 'hidden' };
      makeSong(make);
      const r1 = await sync(make);
      const keep = r1.songs[0].driveId;
      other.appProperties = { ...other.appProperties, dtxe: 'song' };
      make.state.songs[other.id] = { ...make.state.songs[keep], dirs: { '': other.id } };
      const r2 = await sync(make, { why: 'timer' });
      expect(r2.songs.map((s) => s.dup)).toEqual([true]);
      expect(drive.inTrash(other)).toBe(true);
      const r3 = await sync(play, { why: 'timer' });
      expect(r3.asks).toEqual([]);
      expect(r3.songs.filter((s) => s.error)).toEqual([]);
      expect(linkOf(play, SONG)).toBe(keep);
      // ノートPC の曲は残り、同期も続く
      make.root.put(`${SONG}/mstr.dtx`, 'MSTR-NEW');
      await sync(make);
      await sync(play);
      expect(play.root.read(`${SONG}/mstr.dtx`)).toBe('MSTR-NEW');
    });

    it('前の曲を消して同じ所に別の曲を置いたときは、今までどおり「この PC に無い」と聞く（ゴミ箱には移さない）', async () => {
      const make = pc('デスクトップ');
      makeSong(make);
      const was = (await sync(make)).songs[0].driveId;
      // ノートPC で作って同期した別の曲
      const play = pc('ノートPC');
      play.root.put('Rock/Other Song/other.dtx', '#TITLE Other Song');
      play.root.put('Rock/Other Song/other.dtxe.json', '{"v":1}');
      const other = (await sync(play)).songs[0].driveId;
      // デスクトップ で Neon Skyline を消して、同じ所に Other Song を写した（つなぎの記録ごと）
      await (await make.root.getDirectoryHandle('オリジナル')).removeEntry('Neon Skyline', { recursive: true });
      for (const p of play.root.list().filter((x) => x.startsWith('Rock/Other Song/'))) make.root.put(`${SONG}/${p.slice('Rock/Other Song/'.length)}`, play.root.read(p)!);
      for (let i = 0; i < 2; i++) {
        const lib = await libOf(make);
        const r = await runSync({ settings: make.settings, lib: { ...lib, songs: lib.songs.map((s) => ({ ...s, title: 'Other Song' })) }, state: make.state, why: 'timer', now });
        expect(r.asks.map((a) => [a.kind, a.id])).toEqual([['gone', `g:${was}`]]);
        expect(r.songs.filter((s) => s.dup || s.error)).toEqual([]);
        expect(drive.inTrash(drive.files.get(was)!)).toBe(false);
        expect(linkOf(make, SONG)).toBe(other);
      }
    });

    it('一覧に出ていない曲でも、フォルダがあれば「この PC に無い」と聞かずに合わせる（一覧が古いとき）', async () => {
      const make = pc('デスクトップ');
      makeSong(make);
      await sync(make);
      make.root.put(`${SONG}/adv.dtx`, 'ADV-NEW');
      make.touched = [];
      const lib = await libOf(make);
      const r = await runSync({ settings: make.settings, lib: { ...lib, songs: [] }, state: make.state, why: 'timer', now });
      expect(r.asks).toEqual([]);
      expect(r.songs.map((s) => [s.lib, s.sent])).toEqual([[SONG, ['adv.dtx']]]);
      // 一覧を読み直す
      expect(make.touched).toContain(SONG);
    });

    it('Drive の同じ所に同じ曲が 2 つあっても、初めての PC は新しい方とだけ合わせる（行ったり来たりしない・聞かない）', async () => {
      const make = pc('デスクトップ');
      makeSong(make);
      const r1 = await sync(make);
      const keep = r1.songs[0].driveId;
      const box = drive.byPath(`${LIB}/オリジナル`)!;
      const old = drive.add({ name: 'Neon Skyline', parents: [box.id], appProperties: { dtxe: 'song', dev: 'デスクトップ' }, description: JSON.stringify({ t: 'Neon Skyline', a: 'Demo', u: 1 }) });
      drive.add({ name: 'mstr.dtx', parents: [old.id], content: enc('OLD') });
      const play = pc('ノートPC');
      const r2 = await sync(play);
      expect(r2.asks).toEqual([]);
      expect(linkOf(play, SONG)).toBe(keep);
      expect(play.root.read(`${SONG}/mstr.dtx`)).toContain('#BPM 150');
      for (let i = 0; i < 2; i++) {
        const r = await sync(play, { why: 'timer' });
        expect(r.asks).toEqual([]);
        expect(linkOf(play, SONG)).toBe(keep);
      }
      // デスクトップ も聞かない
      expect((await sync(make, { why: 'timer' })).asks).toEqual([]);
    });
  });

  it('答えていない「確かめてほしい」は、次の同期でも聞き続ける（勝手に決めない・Drive に同じファイルを作らない）', async () => {
    const make = pc('デスクトップ');
    makeSong(make);
    await sync(make);
    const play = pc('ノートPC');
    makeSong(play);
    play.root.put(`${SONG}/adv.dtx`, 'ADV-LOCAL-NEWER');
    await sync(play, { why: 'first' });
    for (let i = 0; i < 2; i++) {
      const r = await sync(play, { why: 'timer' });
      expect(r.asks.map((a) => (a.kind === 'file' ? a.path : a.kind))).toEqual(['adv.dtx']);
    }
    expect(drive.text(`${LIB}/${SONG}/adv.dtx`)).toContain('#DLEVEL 50');
    expect(drive.tree(LIB).filter((f) => f.endsWith('adv.dtx'))).toHaveLength(1);
  });
});

describe('PC は何台でも（役割は無い）', () => {
  it('3 台：どの PC で直しても遊んでも、ほかの PC に届く（どの PC から取ったかも）', async () => {
    const desk = pc('デスクトップ');
    const note = pc('ノートPC');
    const living = pc('リビングPC');
    makeSong(desk);
    await sync(desk);
    await sync(note);
    await sync(living);
    for (const p of [note, living]) expect(p.root.read(`${SONG}/mstr.dtx`)).toContain('#BPM 150');
    // ノートPC で譜面を直し、リビングPC で遊んだ
    note.root.put(`${SONG}/adv.dtx`, 'ADV-NOTE');
    living.root.put(`${SONG}/mstr.dtx.score.ini`, score(1, 845100, '2026/11/13 21:40:00', ['1.26/11/13 Cleared (S)']));
    await sync(note);
    const rl = await sync(living);
    expect(rl.songs[0].got).toEqual(['adv.dtx']);
    expect(rl.songs[0].from).toEqual(['ノートPC']);
    expect(rl.songs[0].scoresSent).toEqual(['mstr.dtx']);
    const rd = await sync(desk);
    expect(rd.songs[0].got).toEqual(['adv.dtx']);
    expect(rd.songs[0].from).toEqual(['ノートPC']);
    expect(rd.songs[0].scoresGot).toEqual(['mstr.dtx']);
    expect(rd.songs[0].scoresFrom).toEqual(['リビングPC']);
    const rn = await sync(note);
    expect(rn.songs[0].scoresGot).toEqual(['mstr.dtx']);
    expect(rn.songs[0].scoresFrom).toEqual(['リビングPC']);
    for (const p of [desk, note, living]) {
      expect(p.root.read(`${SONG}/adv.dtx`)).toBe('ADV-NOTE');
      expect(p.root.read(`${SONG}/mstr.dtx.score.ini`)).toContain('PlayCountDrums=1');
    }
  });

  it('3 台で同じ譜面を遊んでも、成績は 1 つにまとまる（回数はそれぞれで増えた分を足す）', async () => {
    const desk = pc('デスクトップ');
    const note = pc('ノートPC');
    const living = pc('リビングPC');
    makeSong(desk);
    desk.root.put(`${SONG}/mstr.dtx.score.ini`, score(5, 700000, '2026/11/10 20:00:00', ['5.26/11/10 Cleared']));
    await sync(desk);
    await sync(note);
    await sync(living);
    // 同期しないまま 3 台で遊んだ（2 回・4 回・3 回）
    desk.root.put(`${SONG}/mstr.dtx.score.ini`, score(7, 650000, '2026/11/12 23:05:00', ['7.26/11/12 Failed', '6.26/11/12 Failed', '5.26/11/10 Cleared']));
    note.root.put(`${SONG}/mstr.dtx.score.ini`, score(9, 845100, '2026/11/13 21:40:00', ['9.26/11/13 Cleared (S)', '8.26/11/13 Cleared', '7.26/11/11 Cleared', '6.26/11/11 Cleared', '5.26/11/10 Cleared']));
    living.root.put(`${SONG}/mstr.dtx.score.ini`, score(8, 720000, '2026/11/13 22:10:00', ['8.26/11/13 Cleared', '7.26/11/13 Cleared', '6.26/11/12 Cleared', '5.26/11/10 Cleared']));
    await sync(desk);
    const rn = await sync(note);
    expect(rn.songs[0].merged).toEqual([{ chart: 'mstr.dtx', plays: 2 }]);
    expect(rn.songs[0].scoresFrom).toEqual(['デスクトップ']);
    const rl = await sync(living);
    expect(rl.songs[0].merged).toEqual([{ chart: 'mstr.dtx', plays: 6 }]);
    await sync(desk);
    await sync(note);
    for (const p of [desk, note, living]) {
      const t = p.root.read(`${SONG}/mstr.dtx.score.ini`)!;
      expect(t).toContain('PlayCountDrums=14');
      expect(t).toContain('Score=845100');
    }
  });

  it('同じ名前の PC が 2 台あっても、印で見分ける（ほかの PC の物として取り、名前で出す）', async () => {
    const a = pc('ノートPC', { pcId: 'pc-a' });
    const b = pc('ノートPC', { pcId: 'pc-b' });
    makeSong(a);
    await sync(a);
    const r1 = await sync(b);
    expect(r1.songs[0].got).toHaveLength(5);
    expect(r1.songs[0].from).toEqual(['ノートPC']);
    b.root.put(`${SONG}/adv.dtx`, 'ADV-B');
    await sync(b);
    // Drive のファイルには、送った PC の名前と印
    expect(drive.byPath(`${LIB}/${SONG}/adv.dtx`)?.appProperties).toMatchObject({ dev: 'ノートPC', devId: 'pc-b' });
    const r2 = await sync(a);
    expect(r2.songs[0].got).toEqual(['adv.dtx']);
    expect(r2.songs[0].from).toEqual(['ノートPC']);
    expect((await listPcs()).map((p) => p.id).sort()).toEqual(['pc-a', 'pc-b']);
  });

  it('名前を変えた PC から取った物は、今の名前で出す', async () => {
    const desk = pc('デスクトップ');
    const note = pc('ノートPC');
    makeSong(desk);
    await sync(desk);
    desk.settings = { ...desk.settings, pc: 'メインPC' };
    await sync(desk);
    const r = await sync(note);
    expect(r.songs[0].from).toEqual(['メインPC']);
    expect((await listPcs()).map((p) => p.name).sort()).toEqual(['ノートPC', 'メインPC'].sort());
  });

  it('同期している PC の一覧：同期すると加わり、外しても、その PC がまた同期すると戻る', async () => {
    const desk = pc('デスクトップ');
    const note = pc('ノートPC');
    const living = pc('リビングPC');
    makeSong(desk);
    await sync(desk);
    await sync(note);
    await sync(living);
    const names = async () => (await listPcs()).map((p) => p.name).sort();
    expect(await names()).toEqual(['デスクトップ', 'ノートPC', 'リビングPC'].sort());
    // 記録にも残る（新しく同期した順）
    expect(living.state.pcs?.map((p) => p.name)).toEqual(['リビングPC', 'ノートPC', 'デスクトップ']);
    // 使わなくなった PC を一覧から外す：その PC の曲と Drive の曲はそのまま
    await forgetPc((await listPcs()).find((p) => p.name === 'リビングPC')!);
    expect(await names()).toEqual(['デスクトップ', 'ノートPC'].sort());
    expect(drive.tree(LIB)).toContain('オリジナル/Neon Skyline/mstr.dtx');
    expect(living.root.read(`${SONG}/mstr.dtx`)).toContain('#BPM 150');
    expect((await sync(note)).asks).toEqual([]);
    expect(note.state.pcs?.map((p) => p.name).sort()).toEqual(['デスクトップ', 'ノートPC'].sort());
    // その PC がまた同期すると、一覧に戻る（1 台のまま）
    await sync(living);
    expect(await names()).toEqual(['デスクトップ', 'ノートPC', 'リビングPC'].sort());
  });

  it('下見（初めての同期の画面）は、同期している PC を読むだけ（この PC を一覧に足さない）', async () => {
    const desk = pc('デスクトップ');
    makeSong(desk);
    await sync(desk);
    const note = pc('ノートPC');
    await sync(note, { dry: true, why: 'first' });
    expect(note.state.pcs?.map((p) => p.name)).toEqual(['デスクトップ']);
    expect((await listPcs()).map((p) => p.name)).toEqual(['デスクトップ']);
  });

  it('この PC で直した曲は Drive の中を読み直してから送る（同期の途中でほかの PC が同じファイルを送っていても、上書きしない）', async () => {
    const desk = pc('デスクトップ');
    const note = pc('ノートPC');
    makeSong(desk);
    await sync(desk);
    await sync(note);
    // ノートPC が mstr.dtx を直して送った。デスクトップは、その直前に Drive の変化を聞いていた（まだ見えていない）
    note.root.put(`${SONG}/mstr.dtx`, 'MSTR-NOTE');
    await sync(note);
    desk.state.token = String(drive.changeLog.length);
    // デスクトップでも同じ譜面を直していた（こちらが新しい）
    desk.root.put(`${SONG}/mstr.dtx`, 'MSTR-DESK');
    const r = await sync(desk);
    expect(r.songs[0].newer).toMatchObject([{ path: 'mstr.dtx', kept: 'local', dev: 'ノートPC' }]);
    // ノートPC の版は控えに残る
    const bak = drive.files.get(r.songs[0].newer[0].backup!)!;
    expect(new TextDecoder().decode(bak.content)).toBe('MSTR-NOTE');
    expect(drive.text(`${LIB}/${SONG}/mstr.dtx`)).toBe('MSTR-DESK');
    // ノートPC は新しい方を取る
    await sync(note);
    expect(note.root.read(`${SONG}/mstr.dtx`)).toBe('MSTR-DESK');
  });
});

describe('このアプリで曲を消す（src/app/removeSong.ts）', () => {
  /** この PC の曲のフォルダを消したことにする（消す前に Drive と同期の記録を片付ける） */
  async function removeHere(p: Pc, driveId: string, trash: boolean) {
    await dropRemovedSong({ state: p.state, folderId: driveId, root: '', path: SONG.split('/'), lib: SONG.split('/'), title: 'Neon Skyline', trash });
    p.root.remove(SONG);
  }

  it('Drive の曲もゴミ箱へ：この PC は聞かずに終わり、ほかの PC も前のままなら消す（直していたら残す）', async () => {
    const make = pc('デスクトップ');
    const play = pc('ノートPC');
    const living = pc('リビングPC');
    makeSong(make);
    const r = await sync(make);
    await sync(play);
    await sync(living);
    living.root.put(`${SONG}/adv.dtx`, 'ADV-NOTE');
    await removeHere(make, r.songs[0].driveId, true);
    expect(drive.tree(LIB)).toEqual(['オリジナル/box.def']);
    // 30 日は Drive のゴミ箱から戻せる（印を付けてゴミ箱へ）
    expect(drive.files.get(r.songs[0].driveId)?.trashed).toBe(true);
    expect(drive.files.get(r.songs[0].driveId)?.appProperties?.gone).toBe('1');
    const r1 = await sync(make);
    expect(r1.asks).toEqual([]);
    expect(make.root.list()).toEqual(['オリジナル/box.def']);
    const r2 = await sync(play);
    expect(r2.songs[0].removed).toBe(true);
    expect(play.root.list()).toEqual(['オリジナル/box.def']);
    const r3 = await sync(living);
    expect(r3.songs[0].removed).toBeUndefined();
    expect(living.root.read(`${SONG}/adv.dtx`)).toBe('ADV-NOTE');
    expect(living.root.read(`${SONG}/.dtxe-drive.json`)).toContain('"skip":true');
  });

  it('Drive の曲は残す：この PC には取ってこない（ほかの PC で直しても）。ほかの PC の曲と Drive はそのまま', async () => {
    const make = pc('デスクトップ');
    const play = pc('ノートPC');
    makeSong(make);
    const r = await sync(make);
    await sync(play);
    await removeHere(make, r.songs[0].driveId, false);
    const r1 = await sync(make);
    expect(r1.asks).toEqual([]);
    expect(make.root.has(`${SONG}/mstr.dtx`)).toBe(false);
    expect(drive.tree(LIB)).toContain('オリジナル/Neon Skyline/mstr.dtx');
    play.root.put(`${SONG}/mstr.dtx`, 'CHANGED');
    await sync(play);
    expect(drive.text(`${LIB}/${SONG}/mstr.dtx`)).toBe('CHANGED');
    const r2 = await sync(make);
    expect(r2.asks).toEqual([]);
    expect(make.root.has(`${SONG}/mstr.dtx`)).toBe(false);
    expect(play.root.read(`${SONG}/mstr.dtx`)).toBe('CHANGED');
  });

  it('消し残した物（「同期しない」の印）：Drive の同じ所の曲とつながず、取ってこない・送らない', async () => {
    const make = pc('デスクトップ');
    const play = pc('ノートPC');
    makeSong(make);
    const r = await sync(make);
    await sync(play);
    await dropRemovedSong({ state: make.state, folderId: r.songs[0].driveId, root: '', path: SONG.split('/'), lib: SONG.split('/'), title: 'Neon Skyline', trash: false });
    // 印を先に書いてから消した。DTXMania が開いていて mstr.dtx だけ残った
    make.root.put(`${SONG}/.dtxe-drive.json`, JSON.stringify({ v: 1, skip: true }));
    for (const f of ['adv.dtx', 'bgm.ogg', 'mstr.dtxe.json', 'set.def']) make.root.remove(`${SONG}/${f}`);
    const r1 = await sync(make);
    expect(r1.asks).toEqual([]);
    expect(make.root.list(SONG)).toEqual(['.dtxe-drive.json', 'mstr.dtx']);
    // Drive の曲はそのまま（消えたファイルを Drive で消しもしない）
    expect(drive.tree(`${LIB}/${SONG}`)).toEqual(['adv.dtx', 'bgm.ogg', 'mstr.dtx', 'mstr.dtxe.json', 'set.def']);
    // 残った譜面を直しても送らない
    make.root.put(`${SONG}/mstr.dtx`, 'LEFT');
    await sync(make);
    expect(drive.text(`${LIB}/${SONG}/mstr.dtx`)).toContain('#BPM 150');
  });

  it('Drive にもう無い（ほかで消した）曲：ゴミ箱へ移すのは済んでいるとして、この PC の記録から外す', async () => {
    const make = pc('デスクトップ');
    makeSong(make);
    const r = await sync(make);
    drive.files.delete(r.songs[0].driveId);
    await removeHere(make, r.songs[0].driveId, true);
    expect(make.state.songs[r.songs[0].driveId]).toBeUndefined();
    expect((await sync(make)).asks).toEqual([]);
  });
});
