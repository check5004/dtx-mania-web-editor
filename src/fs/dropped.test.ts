import { describe, expect, it } from 'vitest';
import { droppedDirCount, droppedFilesFlat, hasDroppedDir, hasFiles, readDrop } from './dropped';

type Node = { name: string; file?: File; children?: Node[] };

/** ブラウザの FileSystemEntry の形（readEntries は batch 個ずつ返し、最後に空を返す） */
function entry(n: Node, batch = 2): FileSystemEntry {
  if (n.children) {
    const kids = n.children.map((c) => entry(c, batch));
    return {
      name: n.name,
      isFile: false,
      isDirectory: true,
      createReader: () => {
        let at = 0;
        return {
          readEntries: (ok: (list: FileSystemEntry[]) => void) => {
            const out = kids.slice(at, at + batch);
            at += batch;
            ok(out);
          },
        };
      },
    } as unknown as FileSystemEntry;
  }
  return { name: n.name, isFile: true, isDirectory: false, file: (ok: (f: File) => void) => ok(n.file ?? new File(['x'], n.name)) } as unknown as FileSystemEntry;
}

interface ItemOpts {
  /** Chrome・Edge：フォルダそのもの（handle）を返す。'fail' は取れなかったとき */
  handle?: FileSystemDirectoryHandle | 'fail';
}

function item(n: Node, o: ItemOpts = {}): DataTransferItem {
  const it: Record<string, unknown> = {
    kind: 'file',
    webkitGetAsEntry: () => entry(n),
    getAsFile: () => (n.children ? null : (n.file ?? new File(['x'], n.name))),
  };
  if (o.handle) it.getAsFileSystemHandle = () => (o.handle === 'fail' ? Promise.reject(new Error('no')) : Promise.resolve(o.handle));
  return it as unknown as DataTransferItem;
}

const dt = (items: DataTransferItem[], files: File[] = []): DataTransfer => ({ types: ['Files'], items, files }) as unknown as DataTransfer;

const song: Node = {
  name: 'Neon Skyline',
  children: [
    { name: 'mstr.dtx' },
    { name: 'bgm.ogg' },
    { name: 'set.def' },
    { name: 'stems', children: [{ name: 'drums.ogg' }, { name: 'bass.ogg' }, { name: 'other.ogg' }] },
  ],
};

const dirHandle = (name: string, files: string[] = []): FileSystemDirectoryHandle =>
  ({
    kind: 'directory',
    name,
    async *values() {
      for (const f of files) yield { kind: 'file', name: f, getFile: async () => new File(['x'], f) };
      yield { kind: 'directory', name: 'stems' };
    },
  }) as unknown as FileSystemDirectoryHandle;

describe('readDrop（落としたファイル・フォルダを読む）', () => {
  it('ファイルを落としているかを見分ける（文字のドラッグは数えない）', () => {
    expect(hasFiles(dt([]))).toBe(true);
    expect(hasFiles({ types: ['text/plain'] } as unknown as DataTransfer)).toBe(false);
    expect(hasFiles(null)).toBe(false);
  });

  it('フォルダがあるかを見分ける', () => {
    expect(hasDroppedDir(dt([item({ name: 'a.ogg' }), item(song)]))).toBe(true);
    expect(hasDroppedDir(dt([item({ name: 'a.ogg' })]))).toBe(false);
    // 文字（kind が string）は見ない
    expect(hasDroppedDir(dt([{ kind: 'string' } as unknown as DataTransferItem]))).toBe(false);
  });

  it('Chrome・Edge：フォルダそのもの（handle）で受け取る', async () => {
    const h = dirHandle('Neon Skyline');
    const d = await readDrop(dt([item(song, { handle: h })]));
    expect(d.dirs).toEqual([h]);
    expect(d.trees).toEqual([]);
    expect(d.files).toEqual([]);
    expect(droppedDirCount(d)).toBe(1);
  });

  it('ほかのブラウザ：中のファイルを、サブフォルダごと全部読む（少しずつ返ってきても）', async () => {
    const d = await readDrop(dt([item(song)]));
    expect(d.dirs).toEqual([]);
    expect(d.trees).toHaveLength(1);
    expect(d.trees[0].name).toBe('Neon Skyline');
    expect(d.trees[0].partial).toBe(false);
    expect(d.trees[0].files.map((f) => f.path).sort()).toEqual(['bgm.ogg', 'mstr.dtx', 'set.def', 'stems/bass.ogg', 'stems/drums.ogg', 'stems/other.ogg']);
  });

  it('handle を取れなかったら、中のファイルを読むだけにする', async () => {
    const d = await readDrop(dt([item(song, { handle: 'fail' })]));
    expect(d.dirs).toEqual([]);
    expect(d.trees.map((t) => t.name)).toEqual(['Neon Skyline']);
    expect(d.trees[0].files).toHaveLength(6);
  });

  it('深すぎるフォルダは、4 段より下を読まない', async () => {
    const deep: Node = { name: 'a', children: [{ name: 'b', children: [{ name: 'c', children: [{ name: 'd', children: [{ name: 'e', children: [{ name: 'f', children: [{ name: 'x.ogg' }] }, { name: 'e.ogg' }] }] }] }] }] };
    const d = await readDrop(dt([item(deep)]));
    expect(d.trees[0].files.map((f) => f.path)).toEqual(['b/c/d/e/e.ogg']);
  });

  it('ファイルとフォルダを一緒に落としたら分けて、落とした順に並べる', async () => {
    const a = new File(['a'], 'a.ogg');
    const b = new File(['b'], 'b.ogg');
    const d = await readDrop(dt([item({ name: 'a.ogg', file: a }), item({ name: 'Two', children: [{ name: 'two.dtx' }] }), item(song), item({ name: 'b.ogg', file: b })]));
    expect(d.files).toEqual([a, b]);
    expect(d.trees.map((t) => t.name)).toEqual(['Two', 'Neon Skyline']);
    expect(droppedDirCount(d)).toBe(2);
  });

  it('中身を 1 つずつ見られないブラウザでは、ファイルの一覧だけを使う', async () => {
    const a = new File(['a'], 'a.dtx');
    const d = await readDrop({ types: ['Files'], items: [], files: [a] } as unknown as DataTransfer);
    expect(d).toEqual({ dirs: [], trees: [], files: [a] });
  });
});

describe('droppedFilesFlat（フォルダごと落としても、中の音を使う所）', () => {
  it('落としたファイルと、フォルダの直下のファイルを合わせる（サブフォルダの中は入れない）', async () => {
    const a = new File(['a'], 'a.ogg');
    const d = await readDrop(dt([item({ name: 'a.ogg', file: a }), item(song)]));
    expect((await droppedFilesFlat(d)).map((f) => f.name).sort()).toEqual(['a.ogg', 'bgm.ogg', 'mstr.dtx', 'set.def']);
  });

  it('handle のフォルダも、直下のファイルを読む', async () => {
    const d = await readDrop(dt([item(song, { handle: dirHandle('stems', ['drums.ogg', 'bass.ogg']) })]));
    expect((await droppedFilesFlat(d)).map((f) => f.name)).toEqual(['drums.ogg', 'bass.ogg']);
  });
});
