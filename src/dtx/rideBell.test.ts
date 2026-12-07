import { describe, expect, it } from 'vitest';
import { looksLikeRideBell, namedRideBell, NO_RIDE_BELL, readRideBells, rideBellValue, rideSounds } from './rideBell';
import { parseDtx } from './parse';

describe('DTXManiaST のライドのベル', () => {
  it('DTXManiaST と同じ読み方（区切り・大文字小文字・2 文字でない語と none は飛ばす）', () => {
    // crates/dtx/src/ride_bell.rs の marks と同じ例
    expect(readRideBells({ RIDEBELL: '1a, 1B zz none 1' })).toEqual(new Set([46, 47, 1295]));
    expect(readRideBells({ RIDEBELL: 'none' })).toEqual(new Set());
    // 行が無ければ決めていない（DTXManiaST が音で見分ける）
    expect(readRideBells({ TITLE: 'x' })).toBeNull();
  });

  it('ヘッダの値にする（無ければ none、書いて読むと同じ）', () => {
    expect(rideBellValue([47, 46, 46])).toBe('1A 1B');
    expect(rideBellValue([])).toBe(NO_RIDE_BELL);
    expect(readRideBells({ RIDEBELL: rideBellValue([1, 1295]) })).toEqual(new Set([1, 1295]));
  });

  it('名前の手がかり（カウベル・チャイム・ひな形の見出しは入れない）', () => {
    for (const n of ['RideBell_53_92.ogg', '053_RideBell.ogg', 'RideCup.ogg', '074_ride_cup__.ogg', 'Ride Cup', 'ライドベル', 'ﾗｲﾄﾞ ｶｯﾌﾟ']) expect(looksLikeRideBell(n), n).toBe(true);
    for (const n of ['051_Ride_Cymbal.ogg', 'Cowbell_56_100.ogg', 'cow_bell.wav', 'BellTree.wav', 'Sleigh Bells.ogg', 'WindChime_bell.wav', 'カウベル', 'Ride.ogg', '']) expect(looksLikeRideBell(n), n).toBe(false);
    expect(namedRideBell({ path: 'KAIJU-RIDEBLEED.ogg', label: 'CY* Ride Bell' })).toBe(false);
    expect(namedRideBell({ path: 'ride2.ogg', label: 'Ride Cup' })).toBe(true);
    expect(namedRideBell({ path: 'sounds\\RIDEBELL.ogg', label: 'CY* Ride Cymbal 1' })).toBe(true);
  });

  it('ライドのレーンの音をチップの多い順に', () => {
    const text = ['#WAV0A: Ride.ogg', '#WAV0B: RideBell.ogg ;Ride Bell', '#WAV0C: Crash.ogg', '#00119: 0A0A0B0A', '#00116: 0C'].join('\n');
    const doc = parseDtx(text).doc;
    expect(rideSounds(doc)).toEqual([
      { no: 10, count: 3, path: 'Ride.ogg', label: null },
      { no: 11, count: 1, path: 'RideBell.ogg', label: 'Ride Bell' },
    ]);
  });
});
