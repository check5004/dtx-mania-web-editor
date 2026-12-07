// シンバルのチョーク（叩いたシンバルのふちを握って音を止める所）。DTXManiaST と同じ書き方
// （DTXManiaST の crates/dtx/src/choke.rs）。
// シンバルのレーンのチャンネルに 0x30 を足したチャンネル（左シンバル 4A・右シンバル 46・ライド 49）に、止める所を 01 で置く。
// 止めるのは同じレーンでその前に鳴ったシンバル。ハイハットはペダルで止めるので無い。
// ほかの DTXMania は知らないチャンネルとして読み飛ばすので、チョークを書いた譜面もそのまま遊べる。
import { CH, DRUM_LANES, type Chip } from './model';

/** シンバルのレーンのチャンネルに足すと、そのレーンのチョークのチャンネルになる */
export const CHOKE_OFFSET = 0x30;

/** チョークのチップの値（DTXManiaST は値を見ない。エディタは 01 を書く） */
export const CHOKE_VALUE = 1;

/** チョークを書けるレーン（DRUM_LANES の番号。左シンバル・右シンバル・ライド） */
export const CHOKE_LANES: readonly number[] = [CH.LC, CH.CY, CH.RD].map((ch) => DRUM_LANES.findIndex((l) => l.main === ch));

/** レーン lane のチョークのチャンネル（シンバルのレーンでなければ null） */
export function chokeChannel(lane: number): number | null {
  return CHOKE_LANES.includes(lane) ? DRUM_LANES[lane].main + CHOKE_OFFSET : null;
}

/** レーン lane にチョークを置けるか（シンバルのレーン） */
export function canChoke(lane: number): boolean {
  return CHOKE_LANES.includes(lane);
}

/** チャンネル ch がチョークのチャンネルなら、止めるシンバルのレーン（DRUM_LANES の番号） */
export function chokeLane(ch: number): number | null {
  return CHOKE_LANES.find((l) => DRUM_LANES[l].main + CHOKE_OFFSET === ch) ?? null;
}

/** チョークのチップか */
export function isChokeChip(c: Pick<Chip, 'ch'>): boolean {
  return chokeLane(c.ch) !== null;
}

/** 譜面にチョークがあるか */
export function hasChokes(chips: readonly Pick<Chip, 'ch'>[]): boolean {
  return chips.some(isChokeChip);
}
