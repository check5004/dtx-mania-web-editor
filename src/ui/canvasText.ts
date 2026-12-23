// キャンバスに描く文の書き方。

type Ctx = Pick<CanvasRenderingContext2D, 'measureText' | 'font'>;

/** 折り返す単位の言葉。英語は空白で、日本語は文の中のゼロ幅スペース（\u200b）で分ける */
function wordsOf(text: string): string[] {
  return text.split('\u200b').flatMap((p) => p.match(/\S+\s*/g) ?? []);
}

/**
 * 細い列に収まるように文を行に分ける（ctx.font の大きさで測る）。それでも入らない言葉は字で分ける
 */
export function fitLines(ctx: Ctx, text: string, maxW: number): string[] {
  const fits = (t: string) => ctx.measureText(t.trimEnd()).width <= maxW;
  const lines: string[] = [];
  let line = '';
  const add = (w: string) => {
    if (line && !fits(line + w)) {
      lines.push(line.trimEnd());
      line = w.trimStart();
    } else line += w;
  };
  for (const w of wordsOf(text)) {
    if (fits(w)) add(w);
    else for (const ch of w) add(ch);
  }
  if (line.trim()) lines.push(line.trimEnd());
  return lines;
}

/**
 * どの言葉も maxW に入る字の大きさ（px）を決めて ctx.font にする。base から 0.5 ずつ小さくし、min までで止める
 * （それでも入らなければ fitLines が字で分ける）。font は大きさから ctx.font の値を作る
 */
export function fitFont(ctx: Ctx, texts: readonly string[], maxW: number, font: (px: number) => string, base: number, min: number): number {
  for (let px = base; px > min; px -= 0.5) {
    ctx.font = font(px);
    if (texts.every((t) => wordsOf(t).every((w) => ctx.measureText(w.trimEnd()).width <= maxW))) return px;
  }
  ctx.font = font(min);
  return min;
}
