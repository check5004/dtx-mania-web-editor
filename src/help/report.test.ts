import { describe, expect, it } from 'vitest';
import { issueLink, issueTitle, wellFormed } from './report';

const REPO = 'https://github.com/check5004/dtx-mania-web-editor';

describe('不具合・要望を送るリンク', () => {
  it('題名は種類と 1 行目。60 字で切っても、絵文字を半分にしない', () => {
    expect(issueTitle('不具合', '  貼ると消える\nくわしく')).toBe('[不具合] 貼ると消える');
    const t = issueTitle('不具合', `${'あ'.repeat(59)}🥁🥁`);
    expect(t).toBe(`[不具合] ${'あ'.repeat(59)}🥁`);
    expect(() => encodeURIComponent(t)).not.toThrow();
  });
  it('絵文字の切れ端が混ざっていても、リンクを作れる', () => {
    expect(wellFormed('a\uD83Eb🥁\uDD41')).toBe('ab🥁');
    expect(() => issueLink(REPO, '題\uD83E', '文\uD83E')).not.toThrow();
  });
  it('ふつうの長さの文は、そのままリンクに入る', () => {
    const l = issueLink(REPO, '[不具合] 貼ると消える', '小節をコピーして貼ると、最後の 1 打が消える');
    expect(l.fits).toBe(true);
    expect(new URL(l.url).searchParams.get('body')).toBe('小節をコピーして貼ると、最後の 1 打が消える');
  });
  it('GitHub が受けない長さは、入らないと分かる（日本語は 1 字が 9 バイト、ログインの画面へ移るときは 15 バイト）', () => {
    expect(issueLink(REPO, 't', 'あ'.repeat(450)).fits).toBe(true);
    expect(issueLink(REPO, 't', 'あ'.repeat(520)).fits).toBe(false);
    expect(issueLink(REPO, 't', 'a'.repeat(7000)).fits).toBe(true);
    expect(issueLink(REPO, 't', 'a'.repeat(8000)).fits).toBe(false);
  });
});
