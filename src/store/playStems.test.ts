import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { engine, type PlayRequest, type SoundEvent } from '../audio/engine';
import { CH, emptyDoc, type DtxDoc } from '../dtx/model';
import * as assist from './assist';
import { setPlaybackTransform } from './derived';
import { playFrom, useEditor } from './editor';

// スロー再生の準備（伸ばす）を待っている間に、鳴らす音が変わったとき（ステムが読み終わった・原曲の M を変えた）。
// 伸ばす処理（ワーカー）は node に無いので、伸ばした音はまだ無いことにして、頼まれた音（WAV 番号）を数える
const chip = (id: number, ch: number, m: number, n: number, d: number, v: number) => ({ id, ch, m, f: { n, d }, v });

/** 原曲（WAV01）を 1 小節目の頭（2 秒）から鳴らし、ハイハットを 1 つ置いた譜面。再生は 1 小節目の頭（4 拍目）から */
function song(): DtxDoc {
  return { ...emptyDoc(), fields: { BPM: '120', WAV01: 'bgm.ogg', WAV02: 'hh.wav' }, chips: [chip(1, CH.BGM, 1, 0, 1, 1), chip(2, CH.HHC, 1, 0, 1, 2)], nextId: 3 };
}

/** store/stems と同じ形の足し方：原曲（BGM）を鳴らさず、ステムを原曲の位置に足す */
const withStems = (nos: number[]) => (_doc: DtxDoc, ev: SoundEvent[]) => [
  ...ev.filter((e) => e.bus !== 'bgm'),
  ...nos.map((no) => ({ sec: 2, wav: no, bus: 'stem' as const, choke: null, lane: -1 })),
];

let played: PlayRequest | null;
/** 伸ばすよう頼まれた音（WAV 番号） */
let stretched: number[];
/** 伸ばしている間に起こすこと */
let duringStretch: (() => void) | null;

beforeEach(() => {
  played = null;
  stretched = [];
  duringStretch = null;
  vi.spyOn(assist.stretchProvider, 'get').mockReturnValue(null);
  vi.spyOn(assist.stretchProvider, 'request').mockImplementation(async (wav) => {
    stretched.push(wav);
    const f = duringStretch;
    duringStretch = null;
    f?.();
    return null;
  });
  vi.spyOn(engine, 'ensure').mockReturnValue({} as AudioContext);
  vi.spyOn(engine, 'stop').mockImplementation(() => {});
  vi.spyOn(engine, 'stopAudition').mockReturnValue(false);
  vi.spyOn(engine, 'prepare').mockResolvedValue([]);
  vi.spyOn(engine, 'duration').mockReturnValue(120);
  vi.spyOn(engine, 'buffer').mockReturnValue(null);
  vi.spyOn(engine, 'play').mockImplementation((req) => {
    played = req;
  });
  const doc = song();
  useEditor.setState({ screen: 'editor', page: 'chart', doc, savedDoc: doc, folder: null, cursorBeat: 0, playing: false });
  assist.useAssist.setState({ speed: 0.5, loop: null, loopMark: null });
});

afterEach(() => {
  vi.restoreAllMocks();
  setPlaybackTransform(null);
  assist.useAssist.setState({ speed: 1 });
  useEditor.setState({ playing: false });
});

describe('スロー再生の準備の間に鳴らす音が変わったとき', () => {
  it('準備の間に読み終わったステムも鳴らす（読み終わったときの鳴らし直しは、まだ鳴らしていないので効かない）', async () => {
    // 原曲を伸ばしている間に、ステムが読み終わった
    duringStretch = () => setPlaybackTransform(withStems([2000, 2001]));
    await playFrom(4);
    expect(played).not.toBeNull();
    expect(played!.events.filter((e) => e.bus === 'stem').map((e) => e.wav)).toEqual([2000, 2001]);
    expect(played!.events.some((e) => e.bus === 'bgm')).toBe(false);
    // 新しく鳴らすステムも、鳴らす前に伸ばしておく
    expect(stretched[0]).toBe(1);
    expect(stretched).toContain(2000);
    expect(stretched).toContain(2001);
    expect(useEditor.getState().playing).toBe(true);
  });

  it('変わらなければ、伸ばすのは 1 回だけ', async () => {
    await playFrom(4);
    expect(played!.events.some((e) => e.bus === 'bgm')).toBe(true);
    expect(stretched).toEqual([1]);
  });
});
