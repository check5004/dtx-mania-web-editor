// キーの一覧（F1）が、メニューに書いたキーとずれないこと。
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CATS, catName, helpKeys, keyCaps, keyText, touchHelp } from './shortcuts';

/** メニュー（src/ui/TopBar.tsx）の項目の右に書いたキー（日本語の方） */
function menuKeys(): string[] {
  const src = readFileSync(new URL('../ui/TopBar.tsx', import.meta.url), 'utf8');
  return [...src.matchAll(/\bkey: (?:tr\()?'([^']+)'/g)].map((m) => m[1]);
}

describe('キーの一覧', () => {
  it('メニューに書いたキーは、どれも一覧にある', () => {
    const menu = menuKeys();
    expect(menu.length).toBeGreaterThan(20);
    const listed = new Set(helpKeys().flatMap((k) => k.keys));
    expect(menu.filter((k) => !listed.has(k)), 'src/help/shortcuts.ts の helpKeys() にも足してください').toEqual([]);
  });

  it('同じ名前（id）は 2 つ無く、分類はどれも並べる列にある', () => {
    const keys = helpKeys();
    expect(new Set(keys.map((k) => k.id)).size).toBe(keys.length);
    for (const k of keys) {
      expect(CATS, k.id).toContain(k.cat);
      expect(k.keys.length, k.id).toBeGreaterThan(0);
      expect(k.text, k.id).not.toBe('');
    }
    for (const c of CATS) {
      expect(catName(c)).not.toBe('');
      expect(keys.some((k) => k.cat === c), c).toBe(true);
    }
    for (const phone of [false, true]) {
      const touch = touchHelp(phone);
      expect(new Set(touch.map((t) => t.id)).size).toBe(touch.length);
    }
  });

  it('Mac では ⌘ ⌥ ⇧ で出す', () => {
    expect(keyCaps('Ctrl+Shift+S', true)).toEqual(['⌘', '⇧', 'S']);
    expect(keyCaps('Ctrl+Shift+S', false)).toEqual(['Ctrl', 'Shift', 'S']);
    expect(keyText('Alt+]', true)).toBe('⌥]');
    expect(keyText('Ctrl+Shift+S', false)).toBe('Ctrl+Shift+S');
    expect(keyText('F5', true)).toBe('F5');
  });
});
