import { describe, expect, it } from 'vitest';
import { fitFont, fitLines } from './canvasText';

// 日本語の字は字の大きさ、英語の字はその半分ほどの幅
const ctx = {
  font: '11px x',
  measureText(t: string) {
    const px = parseFloat(this.font);
    return { width: [...t].reduce((a, c) => a + (/[ -~]/.test(c) ? px * 0.55 : px), 0) } as TextMetrics;
  },
};
const font = (px: number) => `${px}px x`;

describe('fitLines（細い列の文の折り返し）', () => {
  it('入れば 1 行のまま', () => {
    ctx.font = font(11);
    expect(fitLines(ctx, '原曲が\u200bありません', 104)).toEqual(['原曲がありません']);
  });
  it('日本語は \\u200b の所で折り返す（字の途中で切らない）', () => {
    ctx.font = font(11);
    expect(fitLines(ctx, '原曲が\u200bありません', 56)).toEqual(['原曲が', 'ありません']);
    expect(fitLines(ctx, '（右の\u200b「原曲」\u200bからも）', 104)).toEqual(['（右の「原曲」', 'からも）']);
    expect(fitLines(ctx, '（右の\u200b「原曲」\u200bからも）', 56)).toEqual(['（右の', '「原曲」', 'からも）']);
  });
  it('英語は空白で折り返す', () => {
    ctx.font = font(10);
    expect(fitLines(ctx, 'Click to load it', 50)).toEqual(['Click to', 'load it']);
    expect(fitLines(ctx, 'No original audio', 104)).toEqual(['No original audio']);
  });
  it('1 つの言葉が入らなければ字で分ける', () => {
    ctx.font = font(11);
    expect(fitLines(ctx, 'できませんでした', 44)).toEqual(['できませ', 'んでした']);
  });
});

describe('fitFont（言葉が入る字の大きさ）', () => {
  it('入れば元の大きさ、入らなければ 0.5 ずつ小さくし、下の限りで止める', () => {
    expect(fitFont(ctx, ['原曲が\u200bありません'], 60, font, 11, 9)).toBe(11);
    expect(ctx.font).toBe('11px x');
    // 「ありません」（5 字）が 52 に入るのは 10px
    expect(fitFont(ctx, ['原曲が\u200bありません', 'クリックで\u200b読み込む'], 52, font, 11, 9)).toBe(10);
    expect(ctx.font).toBe('10px x');
    expect(fitFont(ctx, ['ありません'], 30, font, 11, 9)).toBe(9);
  });
});
