import { describe, expect, it } from 'vitest';
import { unzipSync } from 'fflate';
import { readZip, songFoldersOf } from './zip';
import { ZIP_MAX_BYTES, ZipTooBigError, zipToBlob, type ZipSource } from './zipStream';

const bytesOf = async (b: Blob) => new Uint8Array(await b.arrayBuffer());

/** 中身が場所で決まる、大きめのデータ */
function pattern(n: number, seed = 1): Uint8Array {
  const out = new Uint8Array(n);
  let x = seed;
  for (let i = 0; i < n; i++) {
    x = (x * 1103515245 + 12345) & 0x7fffffff;
    out[i] = x >>> 16;
  }
  return out;
}

describe('zipToBlob（少しずつ読んで作る ZIP）', () => {
  it('バイト列・Blob・あとで開くファイルを、同じ中身で入れる', async () => {
    const big = pattern(9 * 1024 * 1024 + 123);
    const sources: ZipSource[] = [
      { path: 'mstr.dtx', size: 8, data: new TextEncoder().encode('#TITLE A') },
      { path: 'bgm.ogg', size: big.length, data: new Blob([big as Uint8Array<ArrayBuffer>]) },
      { path: 'stems/ドラム.ogg', size: 5, data: async () => new File([new Uint8Array([1, 2, 3, 4, 5])], 'ドラム.ogg', { lastModified: Date.UTC(2026, 0, 2, 3, 4, 6) }) },
      { path: 'empty.txt', size: 0, data: new Blob([]) },
    ];
    const seen: [number, number][] = [];
    const blob = await zipToBlob(sources, (done, total) => seen.push([done, total]));
    expect(blob.type).toBe('application/zip');
    const out = unzipSync(await bytesOf(blob));
    expect(Object.keys(out)).toEqual(['mstr.dtx', 'bgm.ogg', 'stems/ドラム.ogg', 'empty.txt']);
    expect(new TextDecoder().decode(out['mstr.dtx'])).toBe('#TITLE A');
    expect(out['bgm.ogg'].length).toBe(big.length);
    expect(Buffer.from(out['bgm.ogg']).equals(Buffer.from(big))).toBe(true);
    expect([...out['stems/ドラム.ogg']]).toEqual([1, 2, 3, 4, 5]);
    expect(out['empty.txt'].length).toBe(0);
    // 進み具合は増えていき、最後は全部
    const total = 8 + big.length + 5;
    expect(seen.at(-1)).toEqual([total, total]);
    expect(seen.every(([d], i) => i === 0 || d >= seen[i - 1][0])).toBe(true);
  });

  it('このアプリの「ZIP を開く」で、曲フォルダとして読める', async () => {
    const blob = await zipToBlob([
      { path: 'mstr.dtx', size: 8, data: new TextEncoder().encode('#TITLE A') },
      { path: '音/キック.wav', size: 3, data: new Uint8Array([7, 8, 9]) },
    ]);
    const z = await readZip(new File([blob], 'Neon Skyline.zip'));
    const folders = songFoldersOf(z);
    expect(folders.map((f) => f.name)).toEqual(['Neon Skyline']);
    expect([...folders[0].files.keys()].sort()).toEqual(['mstr.dtx', '音/キック.wav']);
    const f = await folders[0].files.get('音/キック.wav')!.getFile();
    expect([...(await bytesOf(f))]).toEqual([7, 8, 9]);
  });

  it('たまった分を途中でまとめても、中身は同じ（32 MB を超える ZIP）', async () => {
    const a = pattern(20 * 1024 * 1024, 3);
    const b = pattern(15 * 1024 * 1024, 5);
    const blob = await zipToBlob([
      { path: 'a.bin', size: a.length, data: new Blob([a as Uint8Array<ArrayBuffer>]) },
      { path: 'b.bin', size: b.length, data: new Blob([b as Uint8Array<ArrayBuffer>]) },
      { path: 'c.txt', size: 2, data: new Uint8Array([1, 2]) },
    ]);
    const out = unzipSync(await bytesOf(blob));
    expect(Buffer.from(out['a.bin']).equals(Buffer.from(a))).toBe(true);
    expect(Buffer.from(out['b.bin']).equals(Buffer.from(b))).toBe(true);
    expect([...out['c.txt']]).toEqual([1, 2]);
  });

  it('大きすぎるときは、読む前に ZipTooBigError', async () => {
    let opened = false;
    const p = zipToBlob([
      {
        path: 'movie.mp4',
        size: ZIP_MAX_BYTES + 1,
        data: async () => {
          opened = true;
          return new Blob([]);
        },
      },
    ]);
    await expect(p).rejects.toBeInstanceOf(ZipTooBigError);
    expect(opened).toBe(false);
  });

  it('書けない日時（1980 年より前）のファイルも入る', async () => {
    const blob = await zipToBlob([{ path: 'old.wav', size: 1, data: new File([new Uint8Array([1])], 'old.wav', { lastModified: 0 }) }]);
    expect([...unzipSync(await bytesOf(blob))['old.wav']]).toEqual([1]);
  });
});
