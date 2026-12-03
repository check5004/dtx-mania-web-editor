import { afterEach, describe, expect, it } from 'vitest';
import { emptyDoc } from '../dtx/model';
import { buildTempoMap } from '../dtx/timing';
import { guidelinePrompt, guideSchema, levelSchema, planSchema } from '../ai/judge';
import { buildMeasureContext, measurePrompt, measureSchema } from '../ai/measureGen';
import { phraseSchema } from '../ai/phrase';
import { agentSystemPrompt } from '../ai/songAgent';
import { songInfoSchema } from '../ai/songInfo';
import { aiLangRule, aiTextLimit, getLang, pl, setLang, takeLangFromUrl, tr, withTr } from './index';

// テストは日本語で動かしている（src/test-setup.ts）。ここで英語にしたら必ず戻す
afterEach(() => setLang('ja', false));

describe('言語の切り替え', () => {
  it('tr・pl・withTr は今の言語の文を返す', () => {
    const o = withTr({ id: 'x', label: '' }, { label: ['全部', 'All'] });
    expect(tr('はい', 'Yes')).toBe('はい');
    expect(o.label).toBe('全部');
    setLang('en', false);
    expect(getLang()).toBe('en');
    expect(tr('はい', 'Yes')).toBe('Yes');
    expect(o.label).toBe('All');
    expect(`3 ${pl(3, 'note')}`).toBe('3 notes');
    expect(`1 ${pl(1, 'note')}`).toBe('1 note');
  });
});

describe('アドレスの ?lang（紹介ページの「アプリを開く」から）', () => {
  const hist = () => {
    const calls: { state: unknown; url: string }[] = [];
    return { calls, state: { page: 'home' }, replaceState: (state: unknown, _t: string, url?: string | URL | null) => void calls.push({ state, url: String(url) }) };
  };

  it('?lang=ja|en を読み、アドレスからは消す（ほかの問い合わせ・# と、履歴の状態は残す）', () => {
    const h = hist();
    expect(takeLangFromUrl({ search: '?lang=ja', pathname: '/', hash: '' }, h)).toBe('ja');
    expect(h.calls).toEqual([{ state: { page: 'home' }, url: '/' }]);
    const h2 = hist();
    expect(takeLangFromUrl({ search: '?x=1&lang=en', pathname: '/', hash: '#a' }, h2)).toBe('en');
    expect(h2.calls[0].url).toBe('/?x=1#a');
  });

  it('?lang が無い・ほかの言語のときは何もしない', () => {
    for (const search of ['', '?lang=fr', '?x=1']) {
      const h = hist();
      expect(takeLangFromUrl({ search, pathname: '/', hash: '' }, h)).toBeNull();
      expect(h.calls).toEqual([]);
    }
    expect(takeLangFromUrl(undefined, undefined)).toBeNull();
  });
});

describe('AI の答えの言語', () => {
  const doc = { ...emptyDoc(), fields: { BPM: '120' } };
  const measure = () => measurePrompt(buildMeasureContext(doc, buildTempoMap(doc), { from: 0, to: 0, onsets: null, offsetSec: 0, level: null, style: [], sectionOf: () => null }));
  const guide = () => guidelinePrompt({ stats: [], reps: {}, bands: [], confirmed: '' });
  const schemas = () => [phraseSchema(), measureSchema(), songInfoSchema(), levelSchema(), guideSchema(), planSchema()].map((s) => JSON.stringify(s.schema));

  it('日本語のときは、ユーザーが読む文を日本語で書かせる', () => {
    expect(measure().system).toContain(aiLangRule());
    expect(aiLangRule()).toContain('日本語');
    expect(aiTextLimit(12)).toBe('日本語で12字以内');
    for (const s of schemas()) expect(s).not.toContain('US English');
  });

  it('英語のときは、どの頼み方にも英語で書く指示が入り、字数の上限も英語向けに広げる', () => {
    setLang('en', false);
    for (const p of [measure().system, guide().system, agentSystemPrompt()]) expect(p).toContain('[Output language]');
    expect(aiTextLimit(12)).toBe('US English で30文字以内');
    for (const s of schemas()) expect(s).toContain('US English');
  });
});
