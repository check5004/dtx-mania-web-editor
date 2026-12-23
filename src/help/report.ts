// 不具合・要望を送る：GitHub の Issue の画面を開くリンク（窓は src/ui/help/HelpHost.tsx）。
// GitHub は長いリンクを受けない（2026-12-23 に確かめた：約 8,200 バイトで 414。ログインしていない人は、ログインの画面へ移るときに
// もう一度 % の形に直され、それが約 8,000 バイトを超えると文が消える。日本語だと 500 字ほど）。入りきらない文は、リンクに入れずに
// コピーして、Issue の画面で貼り付けてもらう。

/** リンクに文を入れてよい長さ（ログインの画面へ移るときの形で数える） */
const MAX_LINK = 7500;

/** 対の片方だけの字（絵文字の切れ端）を外す。残っていると encodeURIComponent が投げる */
export const wellFormed = (s: string): string =>
  Array.from(s)
    .filter((c) => !/^[\uD800-\uDFFF]$/.test(c))
    .join('');

/** Issue の題名：種類と、文の 1 行目（60 字まで） */
export function issueTitle(kind: string, text: string): string {
  return `[${kind}] ${Array.from(wellFormed(text).trim().split('\n')[0]).slice(0, 60).join('')}`;
}

/** Issue の画面のリンク。fits が false なら、文が長くて届かない */
export function issueLink(repo: string, title: string, body: string): { url: string; fits: boolean } {
  const url = `${repo}/issues/new?title=${encodeURIComponent(wellFormed(title))}&body=${encodeURIComponent(wellFormed(body))}`;
  return { url, fits: encodeURIComponent(url).length <= MAX_LINK };
}
