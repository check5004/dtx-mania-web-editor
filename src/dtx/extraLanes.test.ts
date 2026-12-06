import { describe, expect, it } from 'vitest';
import { countGameKinds, extraLaneValues, GAME_KINDS, presetGameKind, readExtraLanes, startingLanes } from './extraLanes';
import { SPECIAL_PRESETS } from './kinds';
import { parseDtx } from './parse';

describe('DTXManiaST の追加レーン', () => {
  it('DTXManiaST と同じ読み方（区切り・大文字小文字・知らない名前・両方に書いた音）', () => {
    const lanes = readExtraLanes({ EXLANE1: 'Splash, china gong', EXLANE2: 'cowbell CHINA clap' });
    expect(lanes).toEqual({ splash: 0, china: 0, cowbell: 1, clap: 1, tambourine: null, shaker: null, percussion: null });
    // どちらの行も無ければ決めていない（DTXManiaST の設定のまま）
    expect(readExtraLanes({ TITLE: 'x' })).toBeNull();
    // 片方だけでも、書いていない音は元のレーン
    expect(readExtraLanes({ EXLANE2: 'percussion' })?.splash).toBeNull();
  });

  it('ヘッダの値にする（使わないレーンは消す）', () => {
    expect(extraLaneValues({ splash: 0, china: 0, cowbell: 1, clap: null })).toEqual(['splash china', 'cowbell']);
    expect(extraLaneValues({ percussion: 1 })).toEqual([undefined, 'percussion']);
    // どちらにも出さないと決めたら 1 本目を none（行が無いと遊ぶ人の設定になる）
    expect(extraLaneValues({ splash: null })).toEqual(['none', undefined]);
    expect(readExtraLanes({ EXLANE1: 'none' })).toEqual(Object.fromEntries(GAME_KINDS.map((k) => [k.key, null])));
    // 書いて読むと同じ
    const lanes = readExtraLanes({ EXLANE1: 'shaker', EXLANE2: 'clap tambourine' })!;
    const [a, b] = extraLaneValues(lanes);
    expect(readExtraLanes({ EXLANE1: a!, EXLANE2: b! })).toEqual(lanes);
  });

  it('決め始めの分け方（譜面にあるシンバルは 1 本目、ほかの打楽器は 2 本目）', () => {
    const lanes = startingLanes(new Map([['china', 3], ['cowbell', 1], ['clap', 4]]));
    expect(lanes).toEqual({ splash: null, china: 0, cowbell: 1, clap: 1, tambourine: null, shaker: null, percussion: null });
    expect(startingLanes(new Map())).toMatchObject({ splash: 0, china: 0, cowbell: null });
  });

  it('種類の名前は DTXManiaST の並び。エディタの特殊ノーツの決まった種類はみな対応がある', () => {
    expect(GAME_KINDS.map((k) => k.key)).toEqual(['splash', 'china', 'cowbell', 'clap', 'tambourine', 'shaker', 'percussion']);
    for (const p of SPECIAL_PRESETS) expect(presetGameKind(p.id), p.id).toBeDefined();
  });

  it('譜面にある音の種類を数える（ハイハット・左ペダルのスプラッシュは数えない）', () => {
    const text = [
      '#TITLE: kinds',
      '#BPM: 120',
      '#WAV01: Splash.ogg',
      '#WAV02: 052_china.ogg',
      '#WAV03: HandClap.ogg',
      '#WAV04: perc04.ogg ;Cowbell',
      '#00116: 01010000',
      '#0011A: 02000000',
      '#00114: 00030003',
      '#00119: 04000000',
      '#0011B: 01000000',
    ].join('\n');
    const { doc } = parseDtx(text);
    expect(Object.fromEntries(countGameKinds(doc))).toEqual({ splash: 2, china: 1, clap: 2, cowbell: 1 });
  });
});
