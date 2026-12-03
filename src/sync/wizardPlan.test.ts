// 同期をはじめる窓の見積もり（取る・送る）と、この PC の名前、Drive の曲がこの PC のどの曲か。
import { describe, expect, it } from 'vitest';
import { setLang } from '../i18n';
import { driveLibOf, importLib, onlyHere, someNames, takeView } from './firstPlan';
import { freeChips, freeName, twinOf } from './names';
import { songAt, syncedPlaceOf } from './where';
import { emptyState } from './types';
import type { DriveSongInfo } from './engine';

setLang('ja', false);

const song = (name: string, lib: string[] | null, bytes = 100): DriveSongInfo => ({ id: `id-${name}`, name, title: name, lib, bytes });

describe('この PC の名前', () => {
  it('ほかの PC と重ならない、はじめの名前（例から。全部使っていれば PC 2…）', () => {
    expect(freeName([])).toBe('デスクトップ');
    expect(freeName([{ name: 'デスクトップ' }])).toBe('ノートPC');
    // 大文字・小文字と前後の空白は見ない
    expect(freeName([{ name: ' デスクトップ ' }, { name: 'ノートpc' }])).toBe('リビングPC');
    expect(freeName([{ name: 'デスクトップ' }, { name: 'ノートPC' }, { name: 'リビングPC' }])).toBe('PC 2');
    expect(freeName([{ name: 'デスクトップ' }, { name: 'ノートPC' }, { name: 'リビングPC' }, { name: 'PC 2' }])).toBe('PC 3');
  });

  it('出す名前の例は、ほかの PC が使っていない物（いま入っている名前は出す）', () => {
    expect(freeChips('ノートPC', [{ name: 'デスクトップ' }])).toEqual(['ノートPC', 'リビングPC']);
    expect(freeChips('デスクトップ', [{ name: 'デスクトップ' }])).toEqual(['デスクトップ', 'ノートPC', 'リビングPC']);
  });

  it('同じ名前のほかの PC（空の名前は見ない）', () => {
    const others = [{ name: 'デスクトップ', id: 'a' }];
    expect(twinOf('デスクトップ', others)?.id).toBe('a');
    expect(twinOf('ノートPC', others)).toBeUndefined();
    expect(twinOf(' ', [{ name: '' }])).toBeUndefined();
  });
});

describe('取る・送るの見積もり', () => {
  const ov = {
    songs: [
      song('Neon Skyline', ['オリジナル', 'Neon Skyline'], 300),
      song('Midnight Engine', ['オリジナル', 'Midnight Engine'], 200),
      // 前の版で Drive の同じ所に 2 つできた曲は 1 曲と数える
      song('Midnight Engine', ['オリジナル', 'Midnight Engine'], 200),
      // iPad などで作った曲（Drive の BOX の外）
      song('Summer Sketch', null, 50),
    ],
  };

  it('この PC に無い曲・同じ場所にある曲・BOX の外の曲と、取る大きさ', () => {
    const local = new Set(['オリジナル/neon skyline', 'j-pop/night drive']);
    const tv = takeView(ov, local, '');
    expect(tv.same.map((d) => d.name)).toEqual(['Neon Skyline']);
    expect(tv.fresh.map((d) => d.name)).toEqual(['Midnight Engine', 'Summer Sketch']);
    expect(tv.outside.map((d) => d.name)).toEqual(['Summer Sketch']);
    expect(tv.bytes).toBe(250);
  });

  it('BOX の外の曲は、取り込む BOX の中（その BOX にもうあれば同じ場所の曲）', () => {
    expect(importLib('')).toEqual([]);
    expect(importLib('オリジナル/iPad')).toEqual(['オリジナル', 'iPad']);
    expect(driveLibOf({ lib: null, name: 'Summer Sketch' }, 'オリジナル')).toEqual(['オリジナル', 'Summer Sketch']);
    const tv = takeView(ov, new Set(['オリジナル/summer sketch']), 'オリジナル');
    expect(tv.same.map((d) => d.name)).toEqual(['Summer Sketch']);
    expect(tv.outside).toEqual([]);
  });

  it('この PC にしか無い曲（全部の曲で新しく送る）', () => {
    const local = ['オリジナル/neon skyline', 'j-pop/night drive', 'summer sketch'];
    expect(onlyHere(local, ov, '')).toEqual(['j-pop/night drive']);
  });

  it('名前は 3 つまで（多ければ「ほか 2 曲」）', () => {
    const more = (n: number) => `ほか ${n} 曲`;
    expect(someNames(['A', 'B'], 3, more, '・')).toBe('A・B');
    expect(someNames(['A', 'B', 'C', 'D', 'E'], 3, more, '・')).toBe('A・B・C・ほか 2 曲');
  });
});

describe('Drive の曲が、この PC の DTXMania のどの曲か', () => {
  it('同期の記録から場所を出し、一覧の曲を大文字・小文字を見ずに見つける', () => {
    const state = emptyState();
    state.songs['drive-1'] = { root: '', path: ['DTXFiles', 'オリジナル', 'Neon Skyline'] } as (typeof state.songs)[string];
    expect(syncedPlaceOf('drive-1', state)).toEqual({ root: '', path: ['DTXFiles', 'オリジナル', 'Neon Skyline'] });
    expect(syncedPlaceOf('drive-2', state)).toBeNull();
    const songs = [
      { id: 'a', root: '', path: ['DTXFiles', 'J-POP', 'Night Drive'] },
      { id: 'b', root: '', path: ['dtxfiles', 'オリジナル', 'neon skyline'] },
      { id: 'c', root: 'x', path: ['DTXFiles', 'オリジナル', 'Neon Skyline'] },
    ];
    expect(songAt(songs, syncedPlaceOf('drive-1', state)!)?.id).toBe('b');
    expect(songAt(songs, { root: '', path: ['DTXFiles', 'オリジナル'] })).toBeNull();
  });
});
