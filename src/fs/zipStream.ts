// 曲フォルダを 1 つの ZIP にまとめる（PC のフォルダの曲の「ZIP に書き出す」。src/app/fileActions.ts の exportFolderZip）。
// 動画や長い原曲が入るので、全部を一度にメモリへ読まず、ファイルを少しずつ読んで足していく（圧縮はしない）。
import { Zip, ZipPassThrough } from 'fflate';

export interface ZipSource {
  /** ZIP の中のパス（'/' 区切り） */
  path: string;
  /** 大きさ（進み具合と上限を見るため。読んでみて違っていてもよい） */
  size: number;
  /** 中身。大きいファイルは Blob（File）を返す関数で渡す（書く番になってから開き、少しずつ読む） */
  data: Uint8Array | Blob | (() => Promise<Blob | Uint8Array>);
  /** 更新日時（ミリ秒）。無ければ File の更新日時、それも無ければ今 */
  mtime?: number;
}

/** ZIP64 は書けない（fflate）ので、合計はここまで（約 3.7 GB）。ファイルは 65,535 個まで */
export const ZIP_MAX_BYTES = 0xf0000000;
export const ZIP_MAX_FILES = 0xffff;

/** 大きすぎて 1 つの ZIP にできない */
export class ZipTooBigError extends Error {
  readonly bytes: number;
  readonly files: number;
  constructor(bytes: number, files: number) {
    super('too big for one ZIP');
    this.name = 'ZipTooBigError';
    this.bytes = bytes;
    this.files = files;
  }
}

/** 1 回に読む大きさ */
const PIECE = 4 << 20;
/** これだけたまったら Blob にまとめる（メモリに持つ分を増やさない。大きな Blob はブラウザがディスクに置く） */
const FOLD = 32 << 20;

/** ZIP の日時（1980〜2099 年）に入る時刻か */
function zipTime(ms: number | undefined): number | undefined {
  if (ms === undefined || !Number.isFinite(ms)) return undefined;
  const y = new Date(ms).getFullYear();
  return y >= 1980 && y <= 2099 ? ms : undefined;
}

/**
 * sources を順に入れた ZIP（圧縮なし）を作る。名前は UTF-8 で書く。
 * onProgress には読んだ量と全体（どちらもバイト）を渡す。大きすぎるときは ZipTooBigError
 */
export async function zipToBlob(sources: readonly ZipSource[], onProgress?: (done: number, total: number) => void): Promise<Blob> {
  const total = sources.reduce((a, s) => a + s.size, 0);
  if (total > ZIP_MAX_BYTES || sources.length > ZIP_MAX_FILES) throw new ZipTooBigError(total, sources.length);
  let blob = new Blob([]);
  let parts: Uint8Array[] = [];
  let held = 0;
  let failed: Error | null = null;
  const zip = new Zip((err, dat) => {
    if (err) {
      failed ??= err;
      return;
    }
    parts.push(dat);
    held += dat.length;
  });
  const fold = () => {
    blob = new Blob([blob, ...(parts as Uint8Array<ArrayBuffer>[])]);
    parts = [];
    held = 0;
  };
  const check = () => {
    if (failed) throw failed;
  };
  let done = 0;
  const step = (n: number) => {
    done += n;
    if (done > ZIP_MAX_BYTES) throw new ZipTooBigError(done, sources.length);
    if (held >= FOLD) fold();
    onProgress?.(done, Math.max(total, done));
  };
  for (const s of sources) {
    const data = typeof s.data === 'function' ? await s.data() : s.data;
    const f = new ZipPassThrough(s.path);
    // 更新日時は、渡された時刻か、ファイルの時刻（ZIP に書ける範囲のときだけ）
    const t = zipTime(s.mtime ?? (typeof File !== 'undefined' && data instanceof File ? data.lastModified : undefined));
    if (t !== undefined) f.mtime = t;
    zip.add(f);
    check();
    if (data instanceof Uint8Array) {
      f.push(data, true);
      check();
      step(data.length);
      continue;
    }
    for (let o = 0; o < data.size; o += PIECE) {
      const piece = new Uint8Array(await data.slice(o, o + PIECE).arrayBuffer());
      f.push(piece, false);
      check();
      step(piece.length);
    }
    f.push(new Uint8Array(0), true);
    check();
  }
  zip.end();
  check();
  return new Blob([blob, ...(parts as Uint8Array<ArrayBuffer>[])], { type: 'application/zip' });
}
