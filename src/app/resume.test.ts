import { describe, expect, it } from 'vitest';
import { RESUME_FRESH_MS, parseResume } from './resume';

const NOW = 1_800_000_000_000;
const note = (over: Record<string, unknown> = {}) =>
  JSON.stringify({ id: 'neon skyline/mstr.dtx', fileName: 'mstr.dtx', cursorBeat: 64, scrollBeat: 60.5, pxPerBeat: 96, div: 32, follow: false, at: NOW - 3000, ...over });

describe('parseResume（新しい版に読み込み直したあとに戻る書き置き）', () => {
  it('書いたばかりの書き置きは、そのまま読める', () => {
    expect(parseResume(note(), NOW)).toEqual({ id: 'neon skyline/mstr.dtx', fileName: 'mstr.dtx', cursorBeat: 64, scrollBeat: 60.5, pxPerBeat: 96, div: 32, follow: false, at: NOW - 3000 });
  });

  it('古い書き置き（読み込み直さなかった・あとで手で読み込み直した）は使わない', () => {
    expect(parseResume(note({ at: NOW - RESUME_FRESH_MS - 1 }), NOW)).toBeNull();
    expect(parseResume(note({ at: NOW - RESUME_FRESH_MS + 1000 }), NOW)).not.toBeNull();
    // 時計が戻った：先の時刻の書き置きも使わない
    expect(parseResume(note({ at: NOW + 60_000 }), NOW)).toBeNull();
  });

  it('形が違う・壊れている書き置きは使わない', () => {
    expect(parseResume(null, NOW)).toBeNull();
    expect(parseResume('', NOW)).toBeNull();
    expect(parseResume('{', NOW)).toBeNull();
    expect(parseResume('null', NOW)).toBeNull();
    expect(parseResume(note({ id: '' }), NOW)).toBeNull();
    expect(parseResume(note({ fileName: 5 }), NOW)).toBeNull();
    expect(parseResume(note({ cursorBeat: '64' }), NOW)).toBeNull();
    expect(parseResume(note({ scrollBeat: null }), NOW)).toBeNull();
  });

  it('外れた値は、画面で使える範囲に直す', () => {
    const r = parseResume(note({ cursorBeat: -3, scrollBeat: -9, pxPerBeat: 9999, div: 0, follow: undefined }), NOW)!;
    expect(r.cursorBeat).toBe(0);
    expect(r.scrollBeat).toBe(-1);
    expect(r.pxPerBeat).toBe(480);
    expect(r.div).toBe(16);
    expect(r.follow).toBe(true);
  });
});
