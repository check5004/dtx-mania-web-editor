// はじめの案内：途中かどうかと、案内の途中は重ねない知らせ（iPad の「聞き取る」）。
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import './assist';
import { useDrums } from './drums';
import { useEditor } from './editor';
import { closeSteps, doneStep, inFirstSteps, restartSteps, STEP_IDS } from './firstSteps';

const offers = () => useEditor.getState().toasts.filter((t) => t.action && /聞き取る|Detect/.test(t.action.label)).length;
const wait = (key: string) => useDrums.setState({ key, waiting: true });

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('window', globalThis);
  useEditor.setState({ screen: 'editor', toasts: [] });
  useDrums.setState({ key: null, waiting: false });
  closeSteps();
});
afterEach(() => {
  useEditor.setState({ screen: 'home', toasts: [] });
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('はじめの案内', () => {
  it('閉じる・4 つとも済むと、途中ではなくなる', () => {
    expect(inFirstSteps()).toBe(false);
    restartSteps();
    expect(inFirstSteps()).toBe(true);
    for (const id of STEP_IDS) doneStep(id);
    expect(inFirstSteps()).toBe(false);
    restartSteps();
    closeSteps();
    expect(inFirstSteps()).toBe(false);
  });

  it('「聞き取る」の知らせは、案内の途中は出さず、済んだら 1 度だけ出す', () => {
    restartSteps();
    wait('song-1');
    expect(offers()).toBe(0);
    for (const id of STEP_IDS.slice(0, 3)) doneStep(id);
    expect(offers()).toBe(0);
    doneStep('save');
    expect(offers()).toBe(1);
    closeSteps();
    expect(offers()).toBe(1);
  });

  it('案内を閉じたときも出す。出していなければ、曲を開いたときすぐ出す', () => {
    restartSteps();
    wait('song-2');
    closeSteps();
    expect(offers()).toBe(1);
    useEditor.setState({ toasts: [] });
    useDrums.setState({ key: null, waiting: false });
    wait('song-3');
    expect(offers()).toBe(1);
  });

  it('案内の途中に別の画面から聞き取りを始めたら、出さない', () => {
    restartSteps();
    wait('song-4');
    useDrums.setState({ waiting: false });
    closeSteps();
    expect(offers()).toBe(0);
  });
});
