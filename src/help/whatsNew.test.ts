// 「この版で増えたこと」と、更新のあとの知らせの中身。
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { cmpVer, whatsNew, type NewsDevice } from './whatsNew';

const { version } = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8')) as { version: string };

const DEVICES: NewsDevice[] = ['pc', 'tablet', 'phone'];

describe('この版で増えたこと', () => {
  it.each(DEVICES)('新しい順で、今の版より先の版は書いていない（%s）', (device) => {
    const list = whatsNew(device);
    expect(list.length).toBeGreaterThan(0);
    expect(cmpVer(list[0].v, version), `いちばん上の v${list[0].v} が package.json の v${version} より新しい`).toBeLessThanOrEqual(0);
    for (let i = 1; i < list.length; i++) {
      expect(cmpVer(list[i - 1].v, list[i].v), `${list[i - 1].v} → ${list[i].v}`).toBeGreaterThan(0);
      expect(list[i - 1].date >= list[i].date, `${list[i].v} の日付`).toBe(true);
    }
  });

  it.each(DEVICES)('1 つの版に 3 つまで（%s）', (device) => {
    for (const n of whatsNew(device)) {
      expect(n.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(n.items.length, n.v).toBeGreaterThan(0);
      expect(n.items.length, n.v).toBeLessThanOrEqual(3);
      for (const i of n.items) expect(i.text).not.toBe('');
    }
  });

  it('iPad・iPhone には、キーの操作と PC だけの物を出さない', () => {
    for (const device of ['tablet', 'phone'] as const) {
      const text = whatsNew(device).flatMap((n) => n.items.flatMap((i) => [i.text, i.sub ?? ''])).join('\n');
      expect(text).not.toMatch(/Shift|Ctrl|キー|落として/);
    }
    expect(whatsNew('pc').some((n) => n.v === '0.74.0')).toBe(false);
    expect(whatsNew('tablet').find((n) => n.v === '0.74.0')?.items).toHaveLength(3);
  });

  it('版の番号は数で比べる', () => {
    expect(cmpVer('0.74.0', '0.73.9')).toBeGreaterThan(0);
    expect(cmpVer('0.9.0', '0.10.0')).toBeLessThan(0);
    expect(cmpVer('1.0.0', '1.0.0')).toBe(0);
  });
});
