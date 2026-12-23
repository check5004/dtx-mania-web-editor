// ブラウザの「戻る」：画面が変わったときに、履歴をどう動かすか（本物の履歴との通しは Chrome で確かめる）。
import { describe, expect, it, vi } from 'vitest';

vi.stubGlobal('window', { setTimeout: () => 0, clearTimeout: () => undefined, addEventListener: () => undefined, removeEventListener: () => undefined, innerWidth: 1280, innerHeight: 800 });
vi.stubGlobal('document', { addEventListener: () => undefined, documentElement: { classList: { toggle: () => undefined }, style: { setProperty: () => undefined } } });

const { moveFor, samePlace } = await import('./appHistory');
type Place = import('./appHistory').Place;

const home: Place = { screen: 'home', page: 'chart', doc: 0 };
const songs: Place = { screen: 'songs', page: 'chart', doc: 0 };
const chart = (doc = 1): Place => ({ screen: 'editor', page: 'chart', doc });
const page = (p: Place['page'], doc = 1): Place => ({ screen: 'editor', page: p, doc });

describe('画面が変わったときの履歴', () => {
  it('同じ画面なら動かさない（ホームと曲の一覧は、開いていた譜面が違っても同じ画面）', () => {
    expect(moveFor([home], 0, { ...home, doc: 3 })).toBe('stay');
    expect(samePlace(chart(1), chart(1))).toBe(true);
    expect(samePlace(chart(1), chart(2))).toBe(false);
    expect(samePlace(page('settings'), page('ai'))).toBe(false);
  });

  it('奥へ進むと 1 つ足す', () => {
    expect(moveFor([home], 0, songs)).toBe('push');
    expect(moveFor([home, songs], 1, chart())).toBe('push');
    expect(moveFor([home, chart()], 1, page('settings'))).toBe('push');
    // ページからページへ（設定 → AI難易度生成）も、戻ると前のページ
    expect(moveFor([home, chart(), page('settings')], 2, page('ai'))).toBe('push');
  });

  it('アプリの中の「戻る」では、履歴も戻す（すぐ前・いくつか前の浅い画面）', () => {
    expect(moveFor([home, chart(), page('settings')], 2, chart())).toBe(-1);
    expect(moveFor([home, songs, chart(), page('ai')], 3, songs)).toBe(-2);
    expect(moveFor([home, songs, chart(), page('ai')], 3, home)).toBe(-3);
    // 前に見ていない浅い画面なら足す（曲を直に開いてから曲の一覧へ）
    expect(moveFor([home, chart()], 1, songs)).toBe('push');
  });

  it('iPad・iPhone のホーム画面のアプリ：譜面までは 1 つの履歴にまとめ、ページだけ足す', () => {
    expect(moveFor([home], 0, chart(), true)).toBe('stay');
    expect(moveFor([chart()], 0, page('settings'), true)).toBe('push');
    expect(moveFor([chart(), page('settings')], 1, chart(), true)).toBe(-1);
    expect(moveFor([chart(), page('settings'), page('ai')], 2, home, true)).toBe(-2);
  });
});
