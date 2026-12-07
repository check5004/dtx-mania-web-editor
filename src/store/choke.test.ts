// シンバルのチョーク：Shift＋クリックで置く・消す、再生で止める、印の線の元。書き方は DTXManiaST と同じ（dtx/choke）
import { describe, expect, it, vi } from 'vitest';
import { frac } from '../dtx/fraction';
import { DRUM_LANES } from '../dtx/model';
import { parseDtx } from '../dtx/parse';
import { serializeDtx } from '../dtx/serialize';

vi.mock('../ui/dialogs', () => ({
  chooseDialog: () => Promise.resolve(null),
  confirmDialog: () => Promise.resolve(true),
}));
vi.stubGlobal('window', { setTimeout: () => 0, clearTimeout: () => undefined });

const { openDocument, placeChoke, toggleChoke, undo, useEditor } = await import('./editor');
const { chokeViews, soundEvents } = await import('./derived');

const meta = { fileName: 'choke.dtx', encoding: 'shift_jis' as const, warnings: [], hasRandom: false, siblings: [] };
const laneOf = (key: string) => DRUM_LANES.findIndex((l) => l.key === key);
const CY = laneOf('CY');

function open(lines: string[]) {
  openDocument(parseDtx(['#BPM: 120', '#WAV01: crash.ogg', ...lines].join('\n')).doc, meta, null);
}

const doc = () => useEditor.getState().doc;

describe('チョークを置く', () => {
  it('シンバルのレーンだけに置け、もう一度で消える。書き出すとチョークのチャンネル', () => {
    open(['#00116: 01000000']);
    const pos = { m: 1, f: frac(1, 4) };
    toggleChoke(CY, pos);
    expect(serializeDtx(doc())).toContain('#00146: 0001');
    // 同じ所にはもう置かない（録音で重ねて握っても 1 つ）
    expect(placeChoke(CY, pos)).toBe(false);
    toggleChoke(CY, pos);
    expect(serializeDtx(doc())).not.toContain('#00146');
    undo();
    expect(serializeDtx(doc())).toContain('#00146');
    // ハイハットのレーンには置けない
    expect(placeChoke(laneOf('HH'), pos)).toBe(false);
  });

  it('再生では、同じレーンで鳴っているシンバルを止める（音は鳴らさない）', () => {
    open(['#00116: 01000000', '#00146: 00010000', '#0011A: 01']);
    const stop = soundEvents(doc()).filter((e) => e.stop);
    expect(stop).toHaveLength(1);
    const hit = soundEvents(doc()).find((e) => e.lane === CY && !e.stop)!;
    // 同じグループで止める（ほかのシンバルは止めない）
    expect(stop[0].choke).toBe(hit.choke);
    expect(stop[0].sec).toBeCloseTo(2.5);
    const lc = soundEvents(doc()).find((e) => e.lane === laneOf('LC'))!;
    expect(lc.choke).not.toBe(stop[0].choke);
  });

  it('印の線は、同じレーンでチョークの前にいちばん後に鳴るチップから', () => {
    open(['#00116: 01010000', '#00146: 00000100', '#00246: 01']);
    const v = chokeViews(doc());
    expect(v.map((x) => [x.beat, x.from])).toEqual([
      [6, 5],
      [8, 5],
    ]);
    expect(v.every((x) => x.lane === CY)).toBe(true);
  });
});
