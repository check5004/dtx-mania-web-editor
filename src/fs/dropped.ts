// 画面に落とした物（ファイル・フォルダ）を読む。
// フォルダは、Chrome と Edge ではそのフォルダそのもの（handle。そのまま上書き保存できる）として、
// ほかのブラウザ（Firefox・Safari）では中のファイルの一覧（読むだけ）として受け取る。
// 落とした物は drop のイベントの中でしか取り出せないので、readDrop は最初の await より前に全部を取りにいく。

/** 落としたフォルダの中身（handle を取れないブラウザ） */
export interface DroppedTree {
  name: string;
  /** フォルダからの相対パス（'/' 区切り）とファイル */
  files: { path: string; file: File }[];
  /** 多すぎて途中でやめた */
  partial: boolean;
}

export interface Dropped {
  /** 落としたフォルダ（Chrome・Edge。読む許可が付いている。書く許可は保存のときに聞く） */
  dirs: FileSystemDirectoryHandle[];
  /** 落としたフォルダの中身（ほかのブラウザ） */
  trees: DroppedTree[];
  /** 落としたファイル */
  files: File[];
}

type HandleItem = DataTransferItem & { getAsFileSystemHandle?: () => Promise<FileSystemHandle | null> };

/** 曲フォルダとして読む数と深さの上限（src/fs/folder.ts の walk と同じ） */
const MAX_FILES = 8000;
const MAX_DEPTH = 4;

/** ファイルを落としているか（文字や画像のドラッグではなく） */
export function hasFiles(dt: DataTransfer | null): boolean {
  return !!dt && [...dt.types].includes('Files');
}

/** 落とした物にフォルダがあるか（drop のイベントの中で呼ぶ） */
export function hasDroppedDir(dt: DataTransfer): boolean {
  for (const it of [...(dt.items ?? [])]) {
    if (it.kind !== 'file') continue;
    try {
      if (it.webkitGetAsEntry?.()?.isDirectory) return true;
    } catch {
      // 分からなければファイルとして扱う
    }
  }
  return false;
}

function readEntries(reader: FileSystemDirectoryReader): Promise<FileSystemEntry[]> {
  return new Promise((resolve, reject) => reader.readEntries(resolve, reject));
}

function fileOf(entry: FileSystemFileEntry): Promise<File> {
  return new Promise((resolve, reject) => entry.file(resolve, reject));
}

async function walkEntry(dir: FileSystemDirectoryEntry, prefix: string, depth: number, out: DroppedTree) {
  const reader = dir.createReader();
  // 1 回では全部返ってこない（Chrome は 100 個ずつ）ので、空になるまで読む
  for (;;) {
    const batch = await readEntries(reader);
    if (batch.length === 0) return;
    for (const e of batch) {
      if (out.files.length >= MAX_FILES) {
        out.partial = true;
        return;
      }
      const path = prefix ? `${prefix}/${e.name}` : e.name;
      if (e.isFile) {
        try {
          out.files.push({ path, file: await fileOf(e as FileSystemFileEntry) });
        } catch {
          // 読めないファイルは飛ばす
        }
      } else if (e.isDirectory && depth < MAX_DEPTH) {
        await walkEntry(e as FileSystemDirectoryEntry, path, depth + 1, out);
      }
    }
  }
}

async function readTree(dir: FileSystemDirectoryEntry): Promise<DroppedTree> {
  const out: DroppedTree = { name: dir.name, files: [], partial: false };
  await walkEntry(dir, '', 0, out);
  return out;
}

/**
 * 落とした物を読む。drop のイベントの中で、await より前に呼ぶ（返った Promise はあとで待ってよい）。
 * フォルダは落とした順、ファイルも落とした順
 */
export function readDrop(dt: DataTransfer): Promise<Dropped> {
  const out: Dropped = { dirs: [], trees: [], files: [] };
  const items = [...(dt.items ?? [])].filter((it) => it.kind === 'file');
  if (items.length === 0) {
    // 中身を 1 つずつ見られないブラウザ：ファイルの一覧だけ
    out.files = [...dt.files];
    return Promise.resolve(out);
  }
  // 落とした順を保つため、場所を取っておいてから埋める
  const slots: ({ dir: FileSystemDirectoryHandle } | { tree: DroppedTree } | { file: File } | null)[] = items.map(() => null);
  const jobs: Promise<void>[] = [];
  items.forEach((it, i) => {
    let entry: FileSystemEntry | null = null;
    try {
      entry = it.webkitGetAsEntry?.() ?? null;
    } catch {
      entry = null;
    }
    if (entry?.isDirectory) {
      const dirEntry = entry as FileSystemDirectoryEntry;
      const tree = () =>
        readTree(dirEntry).then((t) => {
          slots[i] = { tree: t };
        });
      const asHandle = (it as HandleItem).getAsFileSystemHandle;
      if (typeof asHandle === 'function') {
        jobs.push(
          asHandle
            .call(it)
            .then((h) => {
              if (h?.kind === 'directory') slots[i] = { dir: h as FileSystemDirectoryHandle };
              else return tree();
            })
            // handle を取れなかった（許可されない場所など）ら、中身を読むだけにする
            .catch(tree)
            .catch(() => undefined),
        );
      } else jobs.push(tree().catch(() => undefined));
      return;
    }
    const f = it.getAsFile();
    if (f) slots[i] = { file: f };
  });
  return Promise.all(jobs).then(() => {
    for (const s of slots) {
      if (!s) continue;
      if ('dir' in s) out.dirs.push(s.dir);
      else if ('tree' in s) out.trees.push(s.tree);
      else out.files.push(s.file);
    }
    return out;
  });
}

/** 落としたフォルダの数 */
export function droppedDirCount(d: Dropped): number {
  return d.dirs.length + d.trees.length;
}

/** 落とした物の中のファイルを全部（フォルダは直下だけ。ステムの読み込みなど、フォルダごと落としても中の音を使う所で） */
export async function droppedFilesFlat(d: Dropped): Promise<File[]> {
  const files = [...d.files];
  for (const t of d.trees) for (const f of t.files) if (!f.path.includes('/')) files.push(f.file);
  for (const dir of d.dirs) {
    for await (const h of dir.values()) {
      if (h.kind !== 'file') continue;
      try {
        files.push(await (h as FileSystemFileHandle).getFile());
      } catch {
        // 読めないファイルは飛ばす
      }
    }
  }
  return files;
}
