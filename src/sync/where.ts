// Drive の曲が、この PC の DTXMania のどの曲か（PC どうしの同期の記録から）。
// 「Drive から開く」で、同期で DTXMania に入っている曲を開くとき、このブラウザの中に 2 つ目を作らないために使う。
import type { SyncState } from './types';

const low = (s: string) => s.normalize('NFC').toLowerCase();

/** PC どうしの同期で Drive の曲 driveId と合わせている、この PC の曲のフォルダ（記録に無ければ null） */
export function syncedPlaceOf(driveId: string, state: Pick<SyncState, 'songs'>): { root: string; path: string[] } | null {
  const at = state.songs[driveId];
  return at ? { root: at.root, path: [...at.path] } : null;
}

/** 一覧の曲のうち、その場所の曲（大文字・小文字は見ない。set.def の曲は、はじめの 1 つ） */
export function songAt<T extends { root: string; path: readonly string[] }>(songs: readonly T[], at: { root: string; path: readonly string[] }): T | null {
  const want = at.path.map(low).join('/');
  return songs.find((s) => s.root === at.root && s.path.length === at.path.length && s.path.map(low).join('/') === want) ?? null;
}
