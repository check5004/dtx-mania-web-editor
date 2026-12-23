import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SongFolder } from '../fs/folder';
import { useEditor } from '../store/editor';
import { initOtherWindows, openElsewhere, songMark } from './otherWindows';

const dir = (name: string) => ({ kind: 'directory', name, isSameEntry: async (o: unknown) => o === undefined }) as unknown as FileSystemDirectoryHandle;
const local = (id: string, name = 'Song'): SongFolder => ({ name, dir: dir(id), local: id, files: new Map() });
const disk = (name: string): SongFolder => ({ name, dir: dir(name), files: new Map() });
const memory = (name: string): SongFolder => ({ name, files: new Map() });

/** navigator.locks の代わり：持っている印を並べるだけ（ほかの窓の印は others に足す） */
function fakeLocks() {
  const held: { name: string; mode: string; clientId: string }[] = [];
  return {
    held,
    request(name: string, opts: { mode: string }, cb: () => Promise<void>) {
      const l = { name, mode: opts.mode, clientId: 'me' };
      held.push(l);
      return Promise.resolve(cb()).then(() => {
        held.splice(held.indexOf(l), 1);
      });
    },
    query: async () => ({ held: [...held], pending: [] }),
  };
}

const tick = () => new Promise((r) => setTimeout(r, 0));

describe('songMark（開いている曲の印）', () => {
  it('まだどこにも置いていない曲（落としたファイル・ZIP・新しい曲）は印を持たない', () => {
    expect(songMark(null)).toBeNull();
    expect(songMark(memory('Neon Skyline'))).toBeNull();
  });

  it('ブラウザの中の曲は id、PC のフォルダは名前（大文字・小文字と文字の組み方は見ない）', () => {
    expect(songMark(local('abc123'))).toBe('dtxe-song:local:abc123');
    expect(songMark(disk('Neon Skyline'))).toBe('dtxe-song:dir:neon skyline');
    // 「が」を 1 文字で書いても、か＋濁点で書いても同じ
    expect(songMark(disk('\u304c'))).toBe(songMark(disk('\u304b\u3099')));
  });
});

describe('openElsewhere（同じ曲をほかの窓で開いているか）', () => {
  let locks: ReturnType<typeof fakeLocks>;
  let stop: () => void;

  beforeEach(() => {
    locks = fakeLocks();
    vi.stubGlobal('navigator', { locks });
    useEditor.setState({ folder: null });
    stop = initOtherWindows();
  });
  afterEach(() => {
    stop();
    useEditor.setState({ folder: null });
    vi.unstubAllGlobals();
  });

  it('どの窓も開いていなければ false', async () => {
    expect(await openElsewhere(local('abc'))).toBe(false);
  });

  it('この窓が開いているだけなら false（開き直しても聞かない）', async () => {
    const f = local('abc');
    useEditor.setState({ folder: f });
    await tick();
    expect(locks.held.map((l) => l.name)).toEqual(['dtxe-song:local:abc']);
    expect(await openElsewhere(local('abc'))).toBe(false);
  });

  it('ほかの窓が開いていれば true。その窓が閉じれば false', async () => {
    const other = { name: 'dtxe-song:local:abc', mode: 'shared', clientId: 'other' };
    locks.held.push(other);
    expect(await openElsewhere(local('abc'))).toBe(true);
    // この窓も開いている（「それでも開く」のあと）
    useEditor.setState({ folder: local('abc') });
    await tick();
    expect(await openElsewhere(local('abc'))).toBe(true);
    locks.held.splice(locks.held.indexOf(other), 1);
    expect(await openElsewhere(local('abc'))).toBe(false);
  });

  it('別の曲の印は数えない', async () => {
    locks.held.push({ name: 'dtxe-song:local:zzz', mode: 'shared', clientId: 'other' });
    expect(await openElsewhere(local('abc'))).toBe(false);
  });

  it('曲を替える・閉じると、この窓の印も替わる・外れる', async () => {
    useEditor.setState({ folder: local('abc') });
    await tick();
    useEditor.setState({ folder: disk('Neon Skyline') });
    await tick();
    expect(locks.held.map((l) => l.name)).toEqual(['dtxe-song:dir:neon skyline']);
    useEditor.setState({ folder: null });
    await tick();
    expect(locks.held).toEqual([]);
  });

  it('まだどこにも置いていない曲・印を持てないブラウザでは、いつも false', async () => {
    locks.held.push({ name: 'dtxe-song:dir:neon skyline', mode: 'shared', clientId: 'other' });
    expect(await openElsewhere(memory('Neon Skyline'))).toBe(false);
    vi.stubGlobal('navigator', {});
    expect(await openElsewhere(disk('Neon Skyline'))).toBe(false);
  });
});
