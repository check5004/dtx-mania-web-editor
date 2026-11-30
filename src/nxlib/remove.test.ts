// 曲を消す決まりとフォルダの読み書き（src/nxlib/remove.ts）。フォルダはメモリの中のフォルダ。
import { describe, expect, it } from 'vitest';
import { MemDirHandle } from '../sync/memfs.testutil';
import { folderStats, removeFolder, removeIfEmpty, removePlanOf, writeSkip } from './remove';
import type { LibBox, LibSong } from './scan';

function song(path: string, o: Partial<LibSong> = {}): LibSong {
  const p = path.split('/');
  return {
    id: `${o.root ?? ''}:${path.toLowerCase()}#${o.block ?? 0}`,
    root: '',
    path: p,
    block: 0,
    title: p[p.length - 1],
    artist: '',
    bpm: '120',
    box: [],
    charts: [],
    setDef: true,
    image: '',
    imageSig: '',
    preview: '',
    updated: 0,
    edited: false,
    drive: null,
    doubled: false,
    checks: [],
    ...o,
  };
}

function box(path: string, root = ''): LibBox {
  const p = path.split('/');
  return { key: `${root}:${path.toLowerCase()}`, title: p[p.length - 1], dirName: p[p.length - 1], dot: false, parent: null, depth: p.length, root, path: p };
}

const dir = (d: MemDirHandle) => d as unknown as FileSystemDirectoryHandle;

describe('何が消えるか（removePlanOf）', () => {
  it('同じ set.def のほかの #TITLE と、中のフォルダの曲・BOX も一緒に消える（この曲が先頭、同じフォルダの曲が先）', () => {
    const a = song('Rock/Neon');
    const b = song('Rock/Neon', { block: 1, title: 'Neon (Short)', id: ':rock/neon#1' });
    const inner = song('Rock/Neon/Extra/Bonus');
    const other = song('Rock/Neon Skyline');
    const elsewhere = song('Rock/Neon', { root: 'x0', id: 'x0:rock/neon#0' });
    const plan = removePlanOf(a, [other, inner, b, a, elsewhere], [box('Rock'), box('Rock/Neon/Extra'), box('Rock/Neon/Extra', 'x0')]);
    expect(plan?.songs.map((x) => x.id)).toEqual([a.id, b.id, inner.id]);
    expect(plan?.boxes.map((x) => x.key)).toEqual([':rock/neon/extra']);
    expect(plan?.path).toEqual(['Rock', 'Neon']);
    expect(plan?.outer).toBe(false);
  });

  it('大文字・小文字は同じフォルダ', () => {
    const a = song('Rock/Neon');
    const b = song('ROCK/NEON/sub', { id: ':rock/neon/sub#0' });
    expect(removePlanOf(a, [a, b])?.songs.map((x) => x.id)).toEqual([a.id, b.id]);
  });

  it('曲名のフォルダが二重なら、空になった外のフォルダも消す（外が場所そのものなら消さない）', () => {
    expect(removePlanOf(song('Rock/Neon/Neon', { doubled: true }), [])?.outer).toBe(true);
    expect(removePlanOf(song('Neon', { doubled: true }), [])?.outer).toBe(false);
  });

  it('選んだ場所そのものが曲のフォルダなら消さない', () => {
    expect(removePlanOf(song('', { path: [] }), [])).toBeNull();
  });
});

describe('曲のフォルダの中身（folderStats）', () => {
  it('ファイルの数と大きさ・動画・成績・作業ファイルを、中のフォルダも数える。つなぎの記録を読む', async () => {
    const root = new MemDirHandle('Neon');
    root.put('mstr.dtx', '#TITLE Neon');
    root.put('mstr.dtx.score.ini', '[File]');
    root.put('mstr.dtxe.json', '{}');
    root.put('bga/movie.mp4', new Uint8Array(1000));
    root.put('bgm.ogg', new Uint8Array(500));
    root.put('.dtxe-drive.json', JSON.stringify({ v: 1, folderId: 'F1', name: 'Neon', files: {} }));
    const st = await folderStats(dir(root));
    expect(st.files).toBe(6);
    expect(st.bytes).toBe(1000 + 500 + 11 + 6 + 2 + JSON.stringify({ v: 1, folderId: 'F1', name: 'Neon', files: {} }).length);
    expect(st.video).toBe(1000);
    expect(st.videos).toEqual(['bga/movie.mp4']);
    expect(st.scoreFiles).toBe(1);
    expect(st.work).toBe(1);
    expect(st.link?.folderId).toBe('F1');
    expect(st.link?.play).toBe(false);
    expect(st.skip).toBe(false);
    expect(st.partial).toBe(false);
  });

  it('成績だけの曲・「送らない」の印・読めない記録', async () => {
    const a = new MemDirHandle('A');
    a.put('.dtxe-drive.json', JSON.stringify({ v: 1, folderId: 'F2', play: true, files: {} }));
    expect((await folderStats(dir(a))).link).toMatchObject({ folderId: 'F2', play: true });
    const b = new MemDirHandle('B');
    b.put('.dtxe-drive.json', JSON.stringify({ v: 1, skip: true }));
    const sb = await folderStats(dir(b));
    expect(sb.link).toBeNull();
    expect(sb.skip).toBe(true);
    const c = new MemDirHandle('C');
    c.put('.dtxe-drive.json', '{oops');
    expect((await folderStats(dir(c))).link).toBeNull();
    // 中のフォルダのつなぎの記録は、この曲のものではない
    const d = new MemDirHandle('D');
    d.put('sub/.dtxe-drive.json', JSON.stringify({ v: 1, folderId: 'F3', files: {} }));
    expect((await folderStats(dir(d))).link).toBeNull();
  });
});

describe('フォルダを消す（removeFolder）', () => {
  it('中のファイルとフォルダを全部消して、フォルダも消す', async () => {
    const root = new MemDirHandle('DTXFiles');
    root.put('Rock/Neon/mstr.dtx', 'x');
    root.put('Rock/Neon/bga/movie.mp4', 'x');
    root.put('Rock/Neon/bga/deep/a.png', 'x');
    root.put('Rock/Other/other.dtx', 'x');
    const seen: [number, number][] = [];
    const r = await removeFolder(dir(root.dirAt('Rock')), 'Neon', { onProgress: (d, t) => seen.push([d, t]) });
    expect(r).toEqual({ removed: 3, left: [], gone: true });
    expect(seen[seen.length - 1]).toEqual([3, 3]);
    expect(root.list()).toEqual(['Rock/Other/other.dtx']);
  });

  it('開いていて消せないファイルは残して知らせる（ほかは消す）', async () => {
    const root = new MemDirHandle('DTXFiles');
    root.put('Neon/mstr.dtx', 'x');
    root.put('Neon/bga/movie.mp4', 'x');
    root.put('Neon/bgm.ogg', 'x');
    root.dirAt('Neon/bga').locked.add('movie.mp4');
    const r = await removeFolder(dir(root), 'Neon');
    expect(r.gone).toBe(false);
    expect(r.removed).toBe(2);
    expect(r.left).toEqual(['bga/movie.mp4']);
    expect(root.list()).toEqual(['Neon/bga/movie.mp4']);
  });

  it('もう無いフォルダは消えたことにする', async () => {
    const root = new MemDirHandle('DTXFiles');
    expect(await removeFolder(dir(root), 'Gone')).toEqual({ removed: 0, left: [], gone: true });
  });

  it('空になった外のフォルダだけ消す（removeIfEmpty）', async () => {
    const root = new MemDirHandle('DTXFiles');
    root.dirAt('Empty');
    root.put('Full/a.dtx', 'x');
    expect(await removeIfEmpty(dir(root), 'Empty')).toBe(true);
    expect(await removeIfEmpty(dir(root), 'Full')).toBe(false);
    expect(await removeIfEmpty(dir(root), 'None')).toBe(false);
    expect([...root.dirs.keys()]).toEqual(['Full']);
  });

  it('「Drive に送らない」の印を書く（つなぎの記録を上書き）', async () => {
    const root = new MemDirHandle('Neon');
    root.put('.dtxe-drive.json', JSON.stringify({ v: 1, folderId: 'F1', files: {} }));
    await writeSkip(dir(root));
    expect(JSON.parse(root.read('.dtxe-drive.json')!)).toEqual({ v: 1, skip: true });
  });
});
