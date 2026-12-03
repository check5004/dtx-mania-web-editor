import { describe, expect, it } from 'vitest';
import { AI_KEY_ITEM, isCarried, makeSettingsFile, NOT_CARRIED, parseSettingsFile, safeFileName } from './backup';

const store: Record<string, string> = {
  'dtxe.lang': 'ja',
  'dtxe.input.v1': '{"profiles":[]}',
  'dtxe.kit.v1': 'rock',
  'dtxe.nxview.v1': '{"sort":"title"}',
  [AI_KEY_ITEM]: 'sk-or-v1-test',
  'dtxe.drive.token': '{"t":"x"}',
  'dtxe.drive.resume': '{}',
  'dtxe.pcsync': '{"on":true,"pcId":"abc"}',
  'dtxe.pcsync.lock': '1',
  'dtxe.pwa.offlineReady': '1',
  'other.app': 'not ours',
};
const keys = Object.keys(store);
const get = (k: string) => store[k] ?? null;
const now = new Date('2026-12-03T12:00:00Z');

describe('データの書き出し（設定）', () => {
  it('このアプリの設定だけを書き出す。ログインの札・同期の印・この端末だけの状態・ほかのアプリの物は入れない', () => {
    const f = makeSettingsFile(keys, get, { withAiKey: false, from: 'https://check5004.github.io/dtx-mania-web-editor/', now });
    expect(Object.keys(f.items)).toEqual(['dtxe.input.v1', 'dtxe.kit.v1', 'dtxe.lang', 'dtxe.nxview.v1']);
    expect(f).toMatchObject({ app: 'DTX Web Editor', kind: 'settings', version: 1, at: '2026-12-03T12:00:00.000Z' });
    for (const k of NOT_CARRIED) expect(f.items[k]).toBeUndefined();
  });

  it('AI のキーは選んだときだけ入れる', () => {
    expect(makeSettingsFile(keys, get, { withAiKey: false, from: '', now }).items[AI_KEY_ITEM]).toBeUndefined();
    expect(makeSettingsFile(keys, get, { withAiKey: true, from: '', now }).items[AI_KEY_ITEM]).toBe('sk-or-v1-test');
    expect(isCarried(AI_KEY_ITEM, false)).toBe(false);
    expect(isCarried(AI_KEY_ITEM, true)).toBe(true);
  });

  it('書き出した物はそのまま読み込める', () => {
    const f = makeSettingsFile(keys, get, { withAiKey: true, from: 'https://example.test/', now });
    const back = parseSettingsFile(JSON.stringify(f));
    expect(back?.items).toEqual(f.items);
    expect(back?.from).toBe('https://example.test/');
  });

  it('このアプリの設定のファイルでなければ読まない', () => {
    expect(parseSettingsFile('not json')).toBeNull();
    expect(parseSettingsFile('[]')).toBeNull();
    expect(parseSettingsFile(JSON.stringify({ app: 'DTX Web Editor', kind: 'library', version: 1, items: {} }))).toBeNull();
    expect(parseSettingsFile(JSON.stringify({ app: 'DTX Web Editor', kind: 'settings', version: 2, items: {} }))).toBeNull();
    expect(parseSettingsFile(JSON.stringify({ app: 'DTX Web Editor', kind: 'settings', version: 1, items: [] }))).toBeNull();
  });

  it('読み込むときも、ログインの札・同期の印・ほかのアプリの物・文字でない物は入れない', () => {
    const f = parseSettingsFile(
      JSON.stringify({
        app: 'DTX Web Editor',
        kind: 'settings',
        version: 1,
        items: { 'dtxe.lang': 'en', 'dtxe.drive.token': 'x', 'dtxe.pcsync': '{}', 'other.app': 'y', 'dtxe.kit.v1': 3 },
      }),
    );
    expect(f?.items).toEqual({ 'dtxe.lang': 'en' });
  });
});

describe('曲の ZIP の名前', () => {
  it('ファイルの名前に使えない文字を _ に', () => {
    expect(safeFileName('A/B: C?')).toBe('A_B_ C_');
    expect(safeFileName('  ')).toBe('song');
    expect(safeFileName('ネオンの空')).toBe('ネオンの空');
  });
});
