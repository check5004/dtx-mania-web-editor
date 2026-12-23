// はじめの案内の「この曲で試す」：全部打ってある曲でも、空けた小節と点線がぴったり合うこと・点線を出せない間は譜面に触らないこと。
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CH, emptyDoc, type DtxDoc } from '../dtx/model';
import { setField } from '../edit/ops';

const noop = () => undefined;
vi.stubGlobal('window', { setTimeout: () => 0, clearTimeout: noop, addEventListener: noop, removeEventListener: noop, innerWidth: 1280, innerHeight: 800 });
vi.stubGlobal('document', { addEventListener: noop, documentElement: { classList: { toggle: noop }, style: { setProperty: noop } } });
const { undo, useEditor } = await import('./editor');
const { tryCompletion, visibleGhost } = await import('./complete');

/** 全部の小節を打った曲。kick(m) はバスドラムの 16 分の位置 */
function song(measures: number, kick: (m: number) => number[]): DtxDoc {
  const d: DtxDoc = { ...emptyDoc(), chips: [], nextId: 1 };
  setField(d, 'BPM', '172');
  const add = (ch: number, m: number, n: number, k: number) => d.chips.push({ id: d.nextId++, ch, m, f: { n, d: k }, v: 1 });
  for (let m = 1; m <= measures; m++) {
    for (let i = 0; i < 8; i++) add(CH.HHC, m, i, 8);
    for (const i of [1, 3]) add(CH.SD, m, i, 4);
    for (const i of kick(m)) add(CH.BD, m, i, 16);
  }
  return d;
}
const open = (doc: DtxDoc) => useEditor.setState({ screen: 'editor', page: 'chart', doc, savedDoc: doc, past: [], future: [], toasts: [], cursorBeat: 0, selection: [], playing: false });
const empty = () => {
  const s = useEditor.getState().doc;
  const have = new Set(s.chips.map((c) => c.m));
  return Array.from({ length: Math.max(...have) }, (_, i) => i + 1).filter((m) => !have.has(m));
};
const range = (r: { from: number; to: number }) => Array.from({ length: r.to - r.from + 1 }, (_, i) => r.from + i);

beforeEach(() => useEditor.setState({ playing: false }));

describe('この曲で試す', () => {
  it('同じ形の続く曲：4 小節を空けて、そこに点線を出す。元に戻すと、空けた小節が戻る', () => {
    const doc = song(32, (m) => (m % 2 ? [0, 6, 8] : [0, 3, 10]));
    open(doc);
    const r = tryCompletion()!;
    expect(r).toMatchObject({ cleared: true });
    expect(r.to - r.from + 1).toBe(4);
    expect(empty()).toEqual(range(r));
    expect(visibleGhost()!.measures).toHaveLength(4);
    undo();
    expect(useEditor.getState().doc.chips).toHaveLength(doc.chips.length);
  });

  it('小節ごとに違う長い曲：点線が続く小節の分だけ空ける（空いたまま残る小節が無い）', () => {
    let seed = 7;
    const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
    open(song(240, () => Array.from({ length: 16 }, (_, i) => i).filter(() => rnd() < 0.35)));
    const r = tryCompletion()!;
    expect(empty()).toEqual(range(r));
    expect(visibleGhost()!.measures).toHaveLength(r.to - r.from + 1);
  });

  it('途中に空いた小節のある曲：譜面には触らず、そこに点線を出す', () => {
    const doc = song(24, () => [0, 8]);
    doc.chips = doc.chips.filter((c) => c.m !== 13 && c.m !== 14);
    open(doc);
    expect(tryCompletion()).toEqual({ from: 13, to: 14, cleared: false });
    expect(useEditor.getState().doc).toBe(doc);
  });

  it('点線を出せない間（再生中）は、小節を空けない', () => {
    const doc = song(32, () => [0, 8]);
    open(doc);
    useEditor.setState({ playing: true });
    expect(tryCompletion()).toBeNull();
    expect(useEditor.getState().doc).toBe(doc);
  });
});
