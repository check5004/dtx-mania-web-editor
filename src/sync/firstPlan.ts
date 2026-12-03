// 同期をはじめる窓の「ほかの PC から取る」「この PC から送る」の見積もり（Drive の様子とこの PC の曲の並びから。何も書かない）。
// 本当に何が起きるかは、次の段の下見（runSync の dry）で曲ごとに見せる。ここは名前と数と大きさのめやす。
import { libKey, type DriveOverview, type DriveSongInfo } from './engine';

export interface TakeView {
  /** この PC に無い曲（Drive と同じ BOX に取る） */
  fresh: DriveSongInfo[];
  /** この PC にも同じ場所にある曲（ファイルごとに比べて新しい方にし、成績はまとめる） */
  same: DriveSongInfo[];
  /** fresh のうち、Drive の BOX の外の曲（iPad などで作った曲。取り込む BOX に入れる） */
  outside: DriveSongInfo[];
  /** 新しい曲の大きさ（取るめやす） */
  bytes: number;
}

/** 取り込む BOX（設定の importBox。'' は DTXFiles の直下）の並び */
export function importLib(importBox: string): string[] {
  return importBox.split('/').filter(Boolean);
}

/** Drive の曲を、この PC のどこに置くか（DTXFiles からの並び。BOX の外の曲は取り込む BOX の中） */
export function driveLibOf(d: Pick<DriveSongInfo, 'lib' | 'name'>, importBox: string): string[] {
  return d.lib ?? [...importLib(importBox), d.name];
}

/** Drive の曲のうち、この PC に無い曲・同じ場所にある曲。localKeys はこの PC の曲の並び（libKey） */
export function takeView(ov: Pick<DriveOverview, 'songs'>, localKeys: ReadonlySet<string>, importBox: string): TakeView {
  const fresh: DriveSongInfo[] = [];
  const same: DriveSongInfo[] = [];
  const seen = new Set<string>();
  for (const d of ov.songs) {
    const k = libKey(driveLibOf(d, importBox));
    // Drive の同じ所に 2 つある曲（前の版で作った）は 1 曲と数える
    if (seen.has(k)) continue;
    seen.add(k);
    (localKeys.has(k) ? same : fresh).push(d);
  }
  return { fresh, same, outside: fresh.filter((d) => !d.lib), bytes: fresh.reduce((a, d) => a + d.bytes, 0) };
}

/** この PC にしか無い曲の並び（Drive に同じ所の曲が無い。「全部の曲」で新しく送る曲） */
export function onlyHere(localKeys: Iterable<string>, ov: Pick<DriveOverview, 'songs'>, importBox: string): string[] {
  const drive = new Set(ov.songs.map((d) => libKey(driveLibOf(d, importBox))));
  return [...localKeys].filter((k) => !drive.has(k));
}

/** 名前を並べる（多ければ「ほか 3 曲」） */
export function someNames(names: readonly string[], max: number, more: (n: number) => string, sep: string): string {
  const head = names.slice(0, max).join(sep);
  return names.length > max ? `${head}${sep}${more(names.length - max)}` : head;
}
