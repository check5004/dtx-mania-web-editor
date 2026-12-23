// タブレット：向きを変えた・窓を狭めた／広げたとき、開いていたパネル・シートのタブを開いたままにする（carryOpen）。
import { describe, expect, it } from 'vitest';
import { carryOpen, type DeviceState } from './device';

type S = Parameters<typeof carryOpen>[0];

const base: S = { tablet: true, phone: false, portrait: false, panel: null, tracksOpen: false, sheetTab: 'pad', sheetSize: 'tabs', sheetSizes: {}, pTab: null, pHigh: false };
const land = (p: Partial<S> = {}): S => ({ ...base, portrait: false, ...p });
const port = (p: Partial<S> = {}): S => ({ ...base, portrait: true, ...p });
const phone = (p: Partial<S> = {}): S => ({ ...base, phone: true, portrait: true, ...p });

const TO_PORT = { tablet: true, phone: false, portrait: true };
const TO_LAND = { tablet: true, phone: false, portrait: false };
const TO_PHONE = { tablet: true, phone: true, portrait: true };

/** 変えたあとの状態 */
const after = (s: S, next: Pick<DeviceState, 'tablet' | 'phone' | 'portrait'>): S => ({ ...s, ...next, ...carryOpen(s, next) });

describe('向きを変えても、開いていたパネルを開いたままにする', () => {
  it('横で開いていたパネルは、縦では下のシートのそのタブで開く（高さは「半分」から）', () => {
    expect(carryOpen(land({ panel: 'asst' }), TO_PORT)).toEqual({ sheetTab: 'asst', sheetSize: 'half' });
  });

  it('そのタブで最後に開いていた高さで開く', () => {
    expect(carryOpen(land({ panel: 'snd', sheetSizes: { snd: 'full' } }), TO_PORT)).toEqual({ sheetTab: 'snd', sheetSize: 'full' });
  });

  it('横でパネルを開いていなければ、縦のシートも閉じる（前に縦で開いていたタブは選んだまま）', () => {
    expect(carryOpen(land({ sheetTab: 'chk', sheetSize: 'half' }), TO_PORT)).toEqual({ sheetSize: 'tabs' });
  });

  it('横で下のトラックだけ開いていたら、縦ではトラックのタブを開く', () => {
    expect(carryOpen(land({ tracksOpen: true, sheetSizes: { trk: 'low' } }), TO_PORT)).toEqual({ sheetTab: 'trk', sheetSize: 'low' });
  });

  it('横でパネルとトラックの両方を開いていたら、縦ではパネルのタブ（トラックは横に戻ったときも開いたまま）', () => {
    const p = after(land({ panel: 'pad', tracksOpen: true }), TO_PORT);
    expect([p.sheetTab, p.sheetSize]).toEqual(['pad', 'half']);
    const back = after(p, TO_LAND);
    expect([back.panel, back.tracksOpen]).toEqual(['pad', true]);
  });

  it('縦で開いていたシートのタブは、横では右のパネルで開く', () => {
    expect(carryOpen(port({ sheetTab: 'src', sheetSize: 'half' }), TO_LAND)).toEqual({ panel: 'src' });
  });

  it('縦でトラックのタブを開いていたら、横では下のトラックを開く（パネルは閉じる）', () => {
    expect(carryOpen(port({ sheetTab: 'trk', sheetSize: 'full', panel: 'asst' }), TO_LAND)).toEqual({ panel: null, tracksOpen: true });
  });

  it('縦でシートを閉じていたら、横のパネルも閉じる', () => {
    expect(carryOpen(port({ sheetTab: 'asst', sheetSize: 'tabs', panel: 'asst', tracksOpen: true }), TO_LAND)).toEqual({ panel: null });
  });

  it('縦でトラックのタブを閉じていたら、横の下のトラックも閉じる', () => {
    expect(carryOpen(port({ sheetTab: 'trk', sheetSize: 'tabs', tracksOpen: true }), TO_LAND)).toEqual({ panel: null, tracksOpen: false });
  });

  it('横 → 縦 → 横と回しても、開いていたパネルに戻る', () => {
    const s0 = land({ panel: 'prev' });
    const s2 = after(after(s0, TO_PORT), TO_LAND);
    expect(s2.panel).toBe('prev');
  });

  it('向きが同じなら何も変えない', () => {
    expect(carryOpen(land({ panel: 'asst' }), TO_LAND)).toEqual({});
    expect(carryOpen(port({ sheetTab: 'asst', sheetSize: 'half' }), TO_PORT)).toEqual({});
  });
});

describe('窓を狭めた・広げた（タブレット ⇄ スマホの画面）', () => {
  it('タブレットの縦で開いていたタブは、スマホの画面でも開く', () => {
    expect(carryOpen(port({ sheetTab: 'snd', sheetSize: 'half' }), TO_PHONE)).toEqual({ pTab: 'snd', pHigh: false });
  });

  it('タブレットの横で開いていたパネルも、スマホの画面で開く（トラックだけならトラック）', () => {
    expect(carryOpen(land({ panel: 'chk' }), TO_PHONE)).toEqual({ pTab: 'chk', pHigh: false });
    expect(carryOpen(land({ tracksOpen: true }), TO_PHONE)).toEqual({ pTab: 'trk', pHigh: false });
  });

  it('プレビューのパネルは、スマホの画面では開かない（スマホのプレビューは全画面だけ）', () => {
    expect(carryOpen(land({ panel: 'prev' }), TO_PHONE)).toEqual({ pTab: null, pHigh: false });
  });

  it('スマホの画面で開いていたタブは、広げたらタブレットの画面でも開く', () => {
    expect(carryOpen(phone({ pTab: 'asst' }), TO_PORT)).toEqual({ sheetTab: 'asst', sheetSize: 'half' });
    expect(carryOpen(phone({ pTab: 'asst' }), TO_LAND)).toEqual({ panel: 'asst' });
    expect(carryOpen(phone({ pTab: 'trk' }), TO_LAND)).toEqual({ panel: null, tracksOpen: true });
  });

  it('スマホの画面で何も開いていなければ、タブレットの画面でも閉じる', () => {
    expect(carryOpen(phone(), TO_PORT)).toEqual({ sheetSize: 'tabs' });
    expect(carryOpen(phone({ panel: 'asst' }), TO_LAND)).toEqual({ panel: null });
  });

  it('スマホの縦と横（同じスマホの画面）では何も変えない', () => {
    expect(carryOpen(phone({ pTab: 'pad' }), { tablet: true, phone: true, portrait: false })).toEqual({});
  });

  it('タブレット版でない（PC の画面）なら何も変えない', () => {
    expect(carryOpen({ ...base, tablet: false, panel: 'asst' }, TO_PORT)).toEqual({});
    expect(carryOpen(land({ panel: 'asst' }), { tablet: false, phone: false, portrait: false })).toEqual({});
  });
});
