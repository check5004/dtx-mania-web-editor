// 保存していない変更：譜面（履歴の名前）と作業ファイル（変えたもの）を合わせて見せる。
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CH, emptyDoc, type DtxDoc } from '../dtx/model';

vi.stubGlobal('window', { setTimeout: () => 0 });

const { edit, jumpHistory, redo, undo, useEditor } = await import('./editor');
const { loadSidecar, markSidecarSaved, setSection, useSidecar } = await import('./sidecar');
const { hasUnsaved, unsavedOf, unsavedText } = await import('./unsaved');

const now = () => unsavedOf(useEditor.getState(), useSidecar.getState());

function song(): DtxDoc {
  return { ...emptyDoc(), fields: { TITLE: 'テスト', BPM: '120' }, chips: [{ id: 1, ch: CH.BD, m: 1, f: { n: 0, d: 1 }, v: 1 }], nextId: 2 };
}

/** 保存したことにする（fileActions の markSaved と同じ） */
function save() {
  useEditor.setState((s) => ({ savedDoc: s.doc, savedHistory: s.past.length }));
  markSidecarSaved();
}

describe('保存していない変更', () => {
  beforeEach(() => {
    const doc = song();
    useEditor.setState({ doc, savedDoc: doc, savedHistory: 0, past: [], future: [] });
    loadSidecar(null);
  });

  it('開いたばかりは無し', () => {
    expect(now()).toBeNull();
    expect(hasUnsaved()).toBe(false);
  });

  it('譜面の変更は履歴の名前を新しい順に。保存すると消え、保存のあとの変更だけを数える', () => {
    edit('A', (d) => void (d.fields.ARTIST = 'a'));
    edit('B', (d) => void (d.fields.ARTIST = 'b'));
    expect(now()).toEqual({ chart: { labels: ['B', 'A'], undone: 0 }, work: null });
    expect(unsavedText(now()!)).toBe('譜面（B ほか1件）');
    save();
    expect(now()).toBeNull();
    edit('C', (d) => void (d.fields.ARTIST = 'c'));
    expect(now()?.chart?.labels).toEqual(['C']);
  });

  it('保存したあとに元に戻すと「元に戻した変更」', () => {
    edit('A', (d) => void (d.fields.ARTIST = 'a'));
    save();
    undo();
    expect(now()).toEqual({ chart: { labels: [], undone: 1 }, work: null });
    expect(unsavedText(now()!)).toBe('譜面（元に戻した変更）');
  });

  it('元に戻して保存した所に戻ったら、未保存ではない（やり直すとまた未保存）', () => {
    edit('A', (d) => void (d.fields.ARTIST = 'a'));
    undo();
    expect(now()).toBeNull();
    expect(hasUnsaved()).toBe(false);
    redo();
    expect(now()?.chart?.labels).toEqual(['A']);
    save();
    edit('B', (d) => void d.chips.push({ id: 2, ch: CH.SD, m: 1, f: { n: 1, d: 4 }, v: 1 }));
    edit('C', (d) => void (d.chips[0].v = 2));
    undo();
    expect(now()?.chart?.labels).toEqual(['B']);
    undo();
    expect(now()).toBeNull();
    // 保存した所より前に戻ると「元に戻した変更」、また保存した所に進めば無し
    undo();
    expect(now()?.chart).toEqual({ labels: [], undone: 1 });
    redo();
    expect(now()).toBeNull();
    // 履歴の好きな所へ飛んでも同じ
    jumpHistory(3);
    expect(now()?.chart?.labels).toEqual(['C', 'B']);
    jumpHistory(1);
    expect(now()).toBeNull();
  });

  it('BOM なしの UTF-8 で開いた譜面は、変えていなくても「文字コードを Shift_JIS に」（保存すると Shift_JIS に直す）', () => {
    const meta = useEditor.getState().meta;
    useEditor.setState({ savedDoc: null, meta: { ...meta, encoding: 'utf-8' } });
    expect(now()).toEqual({ chart: { labels: [], undone: 0, sjis: true }, work: null });
    expect(unsavedText(now()!)).toBe('譜面（文字コードを Shift_JIS に）');
    // 変えたら変えたことを出す
    edit('A', (d) => void (d.fields.ARTIST = 'a'));
    expect(unsavedText(now()!)).toBe('譜面（A）');
    // Shift_JIS の譜面を続き（自動保存）から開いたときは理由を書かない
    useEditor.setState({ savedDoc: null, past: [], meta: { ...meta, encoding: 'shift_jis' } });
    expect(unsavedText(now()!)).toBe('譜面');
    useEditor.setState({ meta });
  });

  it('作業ファイルだけの変更も数え、何を変えたかを出す（聴く音量は数えない）', () => {
    useSidecar.setState({ mix: { bgm: 0.5 } as never });
    expect(hasUnsaved()).toBe(false);
    setSection(4, 'サビ');
    expect(hasUnsaved()).toBe(true);
    expect(now()).toEqual({ chart: null, work: ['セクション'] });
    edit('A', (d) => void (d.fields.ARTIST = 'a'));
    expect(unsavedText(now()!)).toBe('譜面（A） · 作業ファイル（セクション）');
    save();
    expect(now()).toBeNull();
  });
});
