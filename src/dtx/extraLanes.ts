// DTXManiaST の「追加レーン」: スプラッシュやカウベルなどの音を、ドラムのレーンとは別のレーン（2 本まで）に出す。
// 譜面のヘッダの `#EXLANE1 splash china` と `#EXLANE2 cowbell` で、どの音をどちらのレーンに出すかを曲ごとに決める。
// ほかの DTXMania は知らないヘッダとして読み飛ばすので、書いても今までどおり遊べる。
//
// 読み方は DTXManiaST（crates/dtx/src/extra_lane.rs）と同じ: 音の名前を空白かカンマで区切る、大文字・小文字は問わない、
// 知らない名前は飛ばす、両方に書いた音は 1 本目。どちらかの行があれば、書いていない音は元のレーンのまま。
// 音の名前は DTXManiaST の音の種類（SoundKind の key）。並びも同じ。
import { tr, withTr } from '../i18n';
import { specialWavs } from './kinds';
import type { DtxDoc } from './model';

/** 追加レーンのヘッダ（1 本目・2 本目） */
export const EXTRA_LANE_KEYS = ['EXLANE1', 'EXLANE2'] as const;

/** DTXManiaST の音の種類 */
export interface GameKind {
  /** ヘッダに書く名前 */
  key: string;
  name: string;
}

const kind = (key: string, name: readonly [string, string]): GameKind => withTr({ key } as GameKind, { name });

/** DTXManiaST の音の種類（ヘッダに書く並び） */
export const GAME_KINDS: readonly GameKind[] = [
  kind('splash', ['スプラッシュ', 'Splash']),
  kind('china', ['チャイナ', 'China']),
  kind('cowbell', ['カウベル', 'Cowbell']),
  kind('clap', ['クラップ', 'Clap']),
  kind('tambourine', ['タンバリン', 'Tambourine']),
  kind('shaker', ['シェイカー', 'Shaker']),
  kind('percussion', ['そのほかの打楽器', 'Other percussion']),
];

/** 音の種類ごとの追加レーン（0 が 1 本目、null は元のレーン） */
export type ExtraLanes = Record<string, 0 | 1 | null>;

/** ヘッダから追加レーンを読む。どちらの行も無ければ null（DTXManiaST の設定のまま） */
export function readExtraLanes(fields: Readonly<Record<string, string>>): ExtraLanes | null {
  const values = EXTRA_LANE_KEYS.map((k) => fields[k]);
  if (values.every((v) => v === undefined)) return null;
  const out: ExtraLanes = Object.fromEntries(GAME_KINDS.map((k) => [k.key, null]));
  // 2 本目から書き、1 本目で上書きする（両方に書いた音は 1 本目）
  for (const lane of [1, 0] as const) {
    for (const word of (values[lane] ?? '').split(/[\s,]+/)) {
      const key = word.trim().toLowerCase();
      if (key in out) out[key] = lane;
    }
  }
  return out;
}

/** どちらの追加レーンにも出さないと決めたときの 1 本目の値（DTXManiaST は知らない名前として読み飛ばし、行があることだけが効く） */
export const NO_EXTRA_LANE = 'none';

/**
 * 追加レーンをヘッダの値にする（譜面で決めるとき）。使わない 2 本目は undefined（行を消す）。
 * どちらにも出さないなら 1 本目を `none` にする（行が無いと、遊ぶ人の設定になるため）
 */
export function extraLaneValues(lanes: Readonly<ExtraLanes>): [string | undefined, string | undefined] {
  const value = (lane: 0 | 1) => {
    const keys = GAME_KINDS.filter((k) => lanes[k.key] === lane).map((k) => k.key);
    return keys.length ? keys.join(' ') : undefined;
  };
  const [a, b] = [value(0), value(1)];
  return [a ?? (b === undefined ? NO_EXTRA_LANE : undefined), b];
}

/** 譜面で決め始めるときの分け方: 譜面にあるシンバル（スプラッシュ・チャイナ）は 1 本目、ほかの打楽器は 2 本目。どれも無ければシンバルを 1 本目 */
export function startingLanes(counts: ReadonlyMap<string, number>): ExtraLanes {
  const cymbal = (key: string) => key === 'splash' || key === 'china';
  const any = GAME_KINDS.some((k) => (counts.get(k.key) ?? 0) > 0);
  return Object.fromEntries(
    GAME_KINDS.map((k) => {
      if (!any) return [k.key, cymbal(k.key) ? 0 : null];
      if (!(counts.get(k.key) ?? 0)) return [k.key, null];
      return [k.key, cymbal(k.key) ? 0 : 1];
    }),
  );
}

/** エディタの特殊ノーツの種類 → DTXManiaST の音の種類 */
const PRESET_TO_GAME: Record<string, string> = { clap: 'clap', tamb: 'tambourine', cowbell: 'cowbell', shaker: 'shaker' };

/** ドラムのレーンのチャンネル（0x11〜0x1C）と、スプラッシュを見ない左ペダル・ハイハット */
const isDrum = (ch: number) => ch >= 0x11 && ch <= 0x1c;
const FOOT_OR_HAT = new Set([0x11, 0x18, 0x1b, 0x1c]);

/**
 * 譜面にある DTXManiaST の音の種類と、そのチップの数（おおよそ。曲情報の画面で、どの音がある曲か見せるため）。
 * クラップ・タンバリン・カウベル・シェイカーはエディタの特殊ノーツの見分け方、スプラッシュ・チャイナは #WAV のラベルかファイル名で見る
 * （ハイハット・左ペダルの「スプラッシュ」はフットスプラッシュなので数えない）
 */
export function countGameKinds(doc: Pick<DtxDoc, 'header' | 'fields' | 'chips'>): Map<string, number> {
  const special = specialWavs(doc);
  const labels = new Map<number, string>();
  for (const h of doc.header) {
    if (h.kind !== 'field' || !/^WAV[0-9A-Z]{2}$/.test(h.key)) continue;
    labels.set(parseInt(h.key.slice(3), 36), `${h.comment ?? ''} ${doc.fields[h.key] ?? ''}`.toLowerCase());
  }
  const out = new Map<string, number>();
  const add = (key: string) => out.set(key, (out.get(key) ?? 0) + 1);
  for (const c of doc.chips) {
    if (!isDrum(c.ch)) continue;
    const preset = special.get(c.v);
    if (preset && PRESET_TO_GAME[preset]) {
      add(PRESET_TO_GAME[preset]);
      continue;
    }
    const name = labels.get(c.v) ?? '';
    if (/china|チャイナ/.test(name)) add('china');
    else if (/splash|スプラッシュ/.test(name) && !FOOT_OR_HAT.has(c.ch)) add('splash');
  }
  return out;
}

/** 種類の名前（GAME_KINDS の並び） */
export function gameKindName(key: string): string {
  return GAME_KINDS.find((k) => k.key === key)?.name ?? key;
}

/** 追加レーンの選択肢の名前 */
export function extraLaneLabel(lane: 0 | 1 | null): string {
  if (lane === 0) return tr('追加レーン 1', 'Extra lane 1');
  if (lane === 1) return tr('追加レーン 2', 'Extra lane 2');
  return tr('元のレーン', 'Usual lane');
}

/** エディタの特殊ノーツの決まった種類にあたる DTXManiaST の音の種類（種類が増えたら PRESET_TO_GAME に足す。テストが見張る） */
export function presetGameKind(id: string): string | undefined {
  return PRESET_TO_GAME[id];
}
