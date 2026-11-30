import { afterEach, describe, expect, it } from 'vitest';
import type { SoundEvent } from '../audio/engine';
import { CH, emptyDoc, type DtxDoc } from '../dtx/model';
import { playbackEvents, setPlaybackTransform } from './derived';

const chip = (id: number, ch: number, m: number, n: number, d: number, v: number) => ({ id, ch, m, f: { n, d }, v });

/** 原曲（WAV01）を 1 小節目の頭から鳴らし、ハイハットを 1 つ置いた譜面 */
function song(): DtxDoc {
  return { ...emptyDoc(), fields: { BPM: '120', WAV01: 'bgm.ogg', WAV02: 'hh.wav' }, chips: [chip(1, CH.BGM, 1, 0, 1, 1), chip(2, CH.HHC, 1, 0, 1, 2)], nextId: 3 };
}

/** store/stems と同じ形の足し方：原曲（BGM）を鳴らさず、ステムの番号を原曲の位置に足す */
const withStems = (nos: number[]) => (_doc: DtxDoc, ev: SoundEvent[]) => [
  ...ev.filter((e) => e.bus !== 'bgm'),
  ...nos.map((no) => ({ sec: 2, wav: no, bus: 'stem' as const, choke: null, lane: -1 })),
];

const stems = (ev: SoundEvent[]) => ev.filter((e) => e.bus === 'stem').map((e) => e.wav);
const bgm = (ev: SoundEvent[]) => ev.filter((e) => e.bus === 'bgm').length;

afterEach(() => setPlaybackTransform(null));

describe('再生で鳴らす音（ステムを足す）', () => {
  it('開き直した曲では、前の曲のステムでなく今のステムを鳴らす（外して付け直しても、前の控えを使わない）', () => {
    // 前に開いていた曲のステム（2000 番から）が付いたまま、開き直した譜面の曲の長さを出した（画面を描くときに出す）
    setPlaybackTransform(withStems([2000, 2001]));
    const doc = song();
    expect(stems(playbackEvents(doc))).toEqual([2000, 2001]);
    // 開き直すと作業ファイルを読む前にステムを外す
    setPlaybackTransform(null);
    expect(stems(playbackEvents(doc))).toEqual([]);
    expect(bgm(playbackEvents(doc))).toBe(1);
    // 読み終わったステムは新しい番号（2002 番から）で付く。前の番号（エンジンにはもう無い）を鳴らすと曲の音が出ない
    setPlaybackTransform(withStems([2002, 2003]));
    expect(stems(playbackEvents(doc))).toEqual([2002, 2003]);
    expect(bgm(playbackEvents(doc))).toBe(0);
  });

  it('付け替えるまでは同じ譜面に同じ並びを返し、付け替えたら作り直す', () => {
    const doc = song();
    setPlaybackTransform(withStems([2000]));
    const a = playbackEvents(doc);
    expect(playbackEvents(doc)).toBe(a);
    setPlaybackTransform(withStems([2000]));
    const b = playbackEvents(doc);
    expect(b).not.toBe(a);
    expect(b).toEqual(a);
  });
});
