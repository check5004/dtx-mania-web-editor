// iPad：原曲の採譜を自動で始めない（電池と発熱をおさえる）。覚えている結果は出し、無ければボタン（startDrums）で始める。
// PC・iPhone は今までどおり自動で始める。
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { DrumActivations } from '../transcribe/model';

const cached = new Map<string, DrumActivations>();
const jobs: { key: string; done: (d: DrumActivations) => void; fail: (e: Error) => void }[] = [];

vi.mock('../transcribe/client', () => ({
  cachedTranscript: async (key: string) => cached.get(key) ?? null,
  transcribe: (_ch: readonly Float32Array[], _sr: number, o: { key?: string } = {}) =>
    new Promise<DrumActivations>((done, fail) => {
      jobs.push({ key: o.key ?? '', done, fail });
    }),
}));

import { holdDrums, requestDrums, setDrumsEnabled, setDrumsManualStart, setDrumSource, startDrums, useDrums } from './drums';

const act = (): DrumActivations => ({ model: 'test', fps: 100, frames: 1, act: new Float32Array(5) });

function source(key: string) {
  const data = new Float32Array(8);
  const buf = { numberOfChannels: 1, sampleRate: 44100, length: 8, getChannelData: () => data } as unknown as AudioBuffer;
  return { key, buf, name: `${key}.ogg` };
}

const ck = (key: string) => `${key}|44100|8`;
/** 待っている処理（覚えている結果を探す・状態を入れる）を済ませる */
const settle = async () => {
  for (let i = 0; i < 5; i++) await Promise.resolve();
};

beforeEach(() => {
  vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => undefined });
  cached.clear();
  jobs.length = 0;
  setDrumSource(null);
  setDrumsEnabled(true);
  holdDrums(false);
});

afterEach(() => {
  setDrumsManualStart(false);
  setDrumSource(null);
  vi.unstubAllGlobals();
});

describe('採譜を始めるとき', () => {
  it('PC・iPhone：解析元の音が決まったら自動で始める', async () => {
    setDrumsManualStart(false);
    setDrumSource(source('a'));
    await settle();
    expect(useDrums.getState().status).toBe('loading');
    expect(useDrums.getState().waiting).toBe(false);
    expect(jobs.map((j) => j.key)).toEqual([ck('a')]);
  });

  it('iPad：自動では始めず、始めるボタンを待つ', async () => {
    setDrumsManualStart(true);
    setDrumSource(source('a'));
    await settle();
    const d = useDrums.getState();
    expect(d.status).toBe('none');
    expect(d.waiting).toBe(true);
    expect(d.key).toBe('a');
    expect(jobs).toHaveLength(0);
    // 同じ音でもう一度呼ばれても（譜面を直すたびに呼ばれる）、始めない
    requestDrums();
    await settle();
    expect(jobs).toHaveLength(0);
    expect(useDrums.getState().waiting).toBe(true);
  });

  it('iPad：ボタンで始まり、終わったら結果が出る', async () => {
    setDrumsManualStart(true);
    setDrumSource(source('a'));
    await settle();
    startDrums();
    expect(useDrums.getState().status).toBe('loading');
    expect(useDrums.getState().waiting).toBe(false);
    expect(jobs).toHaveLength(1);
    jobs[0].done(act());
    await settle();
    expect(useDrums.getState().status).toBe('ready');
    expect(useDrums.getState().data).not.toBeNull();
  });

  it('iPad：前に採譜した音（覚えている結果）は、ボタンを押さなくてもすぐ出す', async () => {
    setDrumsManualStart(true);
    cached.set(ck('a'), act());
    setDrumSource(source('a'));
    await settle();
    const d = useDrums.getState();
    expect(d.status).toBe('ready');
    expect(d.waiting).toBe(false);
    expect(jobs).toHaveLength(0);
  });

  it('iPad：別の音に替えたら、その音でまたボタンを待つ', async () => {
    setDrumsManualStart(true);
    setDrumSource(source('a'));
    await settle();
    startDrums();
    jobs[0].done(act());
    await settle();
    setDrumSource(source('b'));
    await settle();
    const d = useDrums.getState();
    expect(d.key).toBe('b');
    expect(d.status).toBe('none');
    expect(d.waiting).toBe(true);
    expect(jobs).toHaveLength(1);
  });

  it('iPad：おまかせで準備の「ドラムの打点」は、待たせたあとボタンなしで始める', async () => {
    setDrumsManualStart(true);
    holdDrums(true);
    setDrumSource(source('a'));
    await settle();
    expect(useDrums.getState().waiting).toBe(false);
    expect(jobs).toHaveLength(0);
    holdDrums(false, true);
    await settle();
    expect(useDrums.getState().status).toBe('loading');
    expect(jobs).toHaveLength(1);
  });

  it('iPad：失敗したら失敗を出したままにし、ボタンでやり直せる', async () => {
    setDrumsManualStart(true);
    setDrumSource(source('a'));
    await settle();
    startDrums();
    jobs[0].fail(new Error('メモリが足りません'));
    await settle();
    expect(useDrums.getState().status).toBe('error');
    requestDrums();
    await settle();
    expect(useDrums.getState().status).toBe('error');
    startDrums();
    expect(useDrums.getState().status).toBe('loading');
    expect(jobs).toHaveLength(2);
  });

  it('iPad：使わない設定にしたら待つのをやめ、入れ直したらまた待つ', async () => {
    setDrumsManualStart(true);
    setDrumSource(source('a'));
    await settle();
    setDrumsEnabled(false);
    expect(useDrums.getState().waiting).toBe(false);
    setDrumsEnabled(true);
    await settle();
    expect(useDrums.getState().waiting).toBe(true);
    expect(jobs).toHaveLength(0);
  });
});
