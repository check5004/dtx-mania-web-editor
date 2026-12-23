// 入力パッドのステップ入力：同時に押したパッドは同じ位置に置き、「元に戻す」1 回で戻り、名前には置いた物を全部出す
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { engine } from '../audio/engine';
import { parseDtx } from '../dtx/parse';

const noop = () => undefined;
vi.stubGlobal('window', { setTimeout: () => 0, clearTimeout: noop, addEventListener: noop, removeEventListener: noop, innerWidth: 1280, innerHeight: 800 });
vi.stubGlobal('document', { addEventListener: noop, querySelector: () => null, documentElement: { classList: { toggle: noop }, style: { setProperty: noop } } });

const { openDocument, undo, useEditor, setCursorBeat } = await import('./editor');
const { setInputMode } = await import('./assist');
const { setTouchPrefs } = await import('./device');
const { chordLabel, padDown, padUp } = await import('./pads');

const meta = { fileName: 'pads.dtx', encoding: 'shift_jis' as const, warnings: [], hasRandom: false, siblings: [] };
const HH = 1;
const SD = 3;
const BD = 5;

function open() {
  openDocument(parseDtx('#BPM: 120\n#WAV01: hh.ogg\n#WAV02: sd.ogg\n#WAV03: bd.ogg').doc, meta, null);
  useEditor.setState({ screen: 'editor', page: 'chart' });
  setInputMode('key');
  setTouchPrefs({ stepChord: true, stepAdvance: true });
  setCursorBeat(4);
}

// パッドは押した瞬間に鳴らす。試験では音の出力を作らない
beforeEach(() => {
  vi.spyOn(engine, 'ensure').mockReturnValue({} as AudioContext);
  vi.spyOn(engine, 'has').mockReturnValue(true);
  vi.spyOn(engine, 'preview').mockReturnValue(true);
  vi.spyOn(engine, 'prepare').mockResolvedValue([]);
});

afterEach(() => {
  vi.restoreAllMocks();
});

const past = () => useEditor.getState().past;
const drums = () => useEditor.getState().doc.chips.filter((c) => c.m === 1).length;

describe('ステップ入力の「元に戻す」の名前', () => {
  it('1 つなら今までどおり、いくつかなら全部を並べる', () => {
    expect(chordLabel(['HHクローズ'])).toBe('HHクローズを置く');
    expect(chordLabel(['HHクローズ', 'バスドラム'])).toBe('HHクローズ・バスドラムを置く');
  });

  it('同時に押した HH と BD は 1 回で戻り、名前は両方を言う', () => {
    open();
    padDown(HH, false, 0);
    padDown(BD, false, 0);
    expect(drums()).toBe(2);
    expect(past()).toHaveLength(1);
    expect(past()[0].label).toBe('HHクローズ・バスドラムを置く');
    padUp();
    padUp();
    undo();
    expect(drums()).toBe(0);
  });

  it('指を全部離したら次の位置。次に置いた物の名前に、前の同時押しは混ざらない', () => {
    open();
    padDown(HH, false, 0);
    padDown(BD, false, 0);
    padUp();
    padUp();
    padDown(SD, false, 0);
    padUp();
    expect(past()).toHaveLength(2);
    expect(past()[1].label).toBe('スネアを置く');
  });

  it('2 種目（HHオープン）はその名前で、同じパッドを押し直しても名前を重ねない', () => {
    open();
    padDown(HH, true, 0);
    padDown(SD, false, 0);
    // もう置いてあるパッドをもう一度押しても置かない（名前も増やさない）
    padDown(SD, false, 0);
    expect(past()[0].label).toBe('HHオープン・スネアを置く');
    padUp();
    padUp();
    padUp();
  });
});
