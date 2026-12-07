// DTXManiaST の「ライドのベル」: ライドのレーンの音符のうち、ベル（カップ）を叩く音符を、形を変えて出す。
// DTX のドラムのレーンにベルのレーンは無く、作者はベルの音をライドのレーン（ch19）に置く。
// 譜面のヘッダの `#RIDEBELL 1A 1B` で、どの音（#WAV の番号）がベルかを譜面ごとに決める。ベルの音符は無いと決めたら `#RIDEBELL none`。
// ほかの DTXMania は知らないヘッダとして読み飛ばすので、書いても今までどおり遊べる。
//
// 読み方は DTXManiaST（crates/dtx/src/ride_bell.rs）と同じ: #WAV の番号（2 文字の 36 進数）を空白かカンマで区切る、
// 大文字・小文字は問わない、2 文字でない語と none は飛ばす（行があることだけが効く）。
// 行が無ければ、DTXManiaST は音そのもので見分ける（同じ譜面のライドのレーンのほかの音と比べる。名前は後押しだけ）。
// #WAV の番号で書くので、難易度ごとの譜面のもの（曲のものではない）。
import { parseBase36x2, toBase36x2 } from './base36';
import { CH, type DtxDoc } from './model';

/** ベルの音の印のヘッダ */
export const RIDE_BELL_KEY = 'RIDEBELL';

/** ベルの音符は無いと決めたときの値（DTXManiaST は読めない語として飛ばし、行があることだけが効く） */
export const NO_RIDE_BELL = 'none';

/** ヘッダからベルの音（#WAV の番号）を読む。行が無ければ null（DTXManiaST が音で見分ける） */
export function readRideBells(fields: Readonly<Record<string, string>>): Set<number> | null {
  const value = fields[RIDE_BELL_KEY];
  if (value === undefined) return null;
  const out = new Set<number>();
  for (const word of value.split(/[\s,]+/)) {
    if (word.length !== 2) continue;
    const n = parseBase36x2(word);
    if (n > 0) out.add(n);
  }
  return out;
}

/** ベルの音をヘッダの値にする（無ければ none） */
export function rideBellValue(wavs: Iterable<number>): string {
  const list = [...new Set(wavs)].filter((n) => n > 0).sort((a, b) => a - b);
  return list.length ? list.map(toBase36x2).join(' ') : NO_RIDE_BELL;
}

/** ライドのレーンに置いた音 */
export interface RideSound {
  /** #WAV の番号 */
  no: number;
  /** 音のファイル */
  path: string;
  /** #WAV の行のラベル（「;」の後ろ） */
  label: string | null;
  /** ライドのレーンのチップの数 */
  count: number;
}

/** ライドのレーン（ch19）に置いた音を、チップの多い順に */
export function rideSounds(doc: Pick<DtxDoc, 'header' | 'fields' | 'chips'>): RideSound[] {
  const counts = new Map<number, number>();
  for (const c of doc.chips) if (c.ch === CH.RD) counts.set(c.v, (counts.get(c.v) ?? 0) + 1);
  const labels = new Map<number, string | null>();
  for (const h of doc.header) {
    if (h.kind !== 'field' || !/^WAV[0-9A-Z]{2}$/.test(h.key)) continue;
    labels.set(parseInt(h.key.slice(3), 36), h.comment?.trim() || null);
  }
  return [...counts]
    .map(([no, count]) => ({ no, count, path: doc.fields['WAV' + toBase36x2(no)] ?? '', label: labels.get(no) ?? null }))
    .sort((a, b) => b.count - a.count || a.no - b.no);
}

/** 名前の中の、ライドのベルでない音（チャイム・鉄琴・スレイベルなど）。あればベルにしない */
const OTHER_INSTRUMENT = /chime|glock|tubular|sleigh|jingle|チャイム|ﾁｬｲﾑ|スレイ|ｽﾚｲ|鈴/;
/** ベルの語ごと消す「〇〇bell」（カウベル・ハンドベルなど）とベルツリー */
const OTHER_BELL = /(?:cow|hand|door|church|temple|bike)[\s_-]?bell|bell[\s_-]?tree|カウベル|ｶｳﾍﾞﾙ|ベルツリー|ﾍﾞﾙﾂﾘｰ|ハンドベル|ﾊﾝﾄﾞﾍﾞﾙ/g;
const BELL = /bell|cup|ベル|ﾍﾞﾙ|カップ|ｶｯﾌﾟ/;

/** 名前（ファイル名かラベル）に、ライドのベルらしい語（bell・cup・ベル・カップ）があるか。DTXManiaST の名前の手がかりと同じ */
export function looksLikeRideBell(name: string): boolean {
  const s = name.toLowerCase();
  if (OTHER_INSTRUMENT.test(s)) return false;
  return BELL.test(s.replace(OTHER_BELL, ' '));
}

/** DTXCreator のひな形の見出しのままのラベルか（`CY* Ride Bell`・`SE1 Hand Clap` など）。音の名前の手がかりにしない */
function headingLabel(label: string): boolean {
  const words = label.trim().split(/[\s_:-]+/);
  const first = (words[0] ?? '').toUpperCase().replace(/\*$/, '');
  const lane = ['BD', 'HH', 'SD', 'HT', 'LT', 'FT', 'CY', 'RD', 'LBD', 'LC', 'HHO', 'LP'].includes(first);
  const se = /^SE\d+$/.test(first);
  return (lane || se) && words.slice(1).some((w) => w !== '');
}

/** 名前がベルらしい音か（ファイル名か、見出しでないラベル）。印を付け始めるときの初めの選び方に使う */
export function namedRideBell(s: Pick<RideSound, 'path' | 'label'>): boolean {
  const file = s.path.replace(/\\/g, '/').split('/').pop() ?? '';
  return looksLikeRideBell(file) || (s.label !== null && !headingLabel(s.label) && looksLikeRideBell(s.label));
}
