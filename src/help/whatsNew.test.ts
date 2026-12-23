// 「この版で増えたこと」と、更新のあとの知らせの中身。
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { cmpVer, whatsNew } from './whatsNew';

const { version } = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8')) as { version: string };

describe('この版で増えたこと', () => {
  it('新しい順で、今の版より先の版は書いていない', () => {
    const list = whatsNew(false);
    expect(list.length).toBeGreaterThan(0);
    expect(cmpVer(list[0].v, version), `いちばん上の v${list[0].v} が package.json の v${version} より新しい`).toBeLessThanOrEqual(0);
    for (let i = 1; i < list.length; i++) {
      expect(cmpVer(list[i - 1].v, list[i].v), `${list[i - 1].v} → ${list[i].v}`).toBeGreaterThan(0);
      expect(list[i - 1].date >= list[i].date, `${list[i].v} の日付`).toBe(true);
    }
  });

  it('1 つの版に 3 つまで', () => {
    for (const n of whatsNew(false)) {
      expect(n.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(n.items.length, n.v).toBeGreaterThan(0);
      expect(n.items.length, n.v).toBeLessThanOrEqual(3);
      for (const i of n.items) expect(i.text).not.toBe('');
    }
  });

  it('iPad・iPhone には、PC だけの物とキーの操作を出さない', () => {
    const touch = whatsNew(true);
    for (const n of touch) expect(n.items.length, n.v).toBeGreaterThan(0);
    const text = touch.flatMap((n) => n.items.flatMap((i) => [i.text, i.sub ?? ''])).join('\n');
    expect(text).not.toMatch(/Shift|Ctrl|キー/);
    expect(touch.length).toBeLessThan(whatsNew(false).length);
  });

  it('版の番号は数で比べる', () => {
    expect(cmpVer('0.74.0', '0.73.9')).toBeGreaterThan(0);
    expect(cmpVer('0.9.0', '0.10.0')).toBeLessThan(0);
    expect(cmpVer('1.0.0', '1.0.0')).toBe(0);
  });
});
