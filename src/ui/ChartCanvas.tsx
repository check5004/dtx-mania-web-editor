// 譜面の縦スクロール表示と、マウスでの編集。下から上へ時間が進む（NXと同じ向き）。
// 右に「原曲の打点」（ドラムの採譜モデルの5種。使えないときは低・中・高の3帯域）と「原曲の波形」の列を出す。
import { tr, pl, subscribeLang, isJa } from '../i18n';
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { create } from 'zustand';
import type { Onset } from '../audio/analysis';
import { engine } from '../audio/engine';
import { SPEC_F_HI, SPEC_F_LO, specFreq, specPos, type SpectroData } from '../audio/spectro';
import { sameMeasures } from '../assist/similar';
import { toMeasure } from '../dtx/base36';
import { sub, type Frac } from '../dtx/fraction';
import { bgaChannel, CH, chipColor, DRUM_LANES, drumChannel, voiceColor, type DtxDoc } from '../dtx/model';
import type { TempoMap } from '../dtx/timing';
import { gridLabel, gridStep, posToBeatFrac, snapToGrid, type Pos } from '../edit/ops';
import {
  bandOnsets,
  beginLoopDrag,
  dragLoop,
  endLoopDrag,
  loopGrab,
  setBandFilter,
  setWaveMode,
  useAssist,
  LOOP_DIV,
  type AssistState,
  type LoopDrag,
} from '../store/assist';
import { bgmSource, COL_BGA, COL_BGM, COL_BPM, chipViews, chokeViews, docStats, isSpCol, spCol, spIndex, tempoOf, viewsInRange, wavVel, type ChipView, type ChokeView } from '../store/derived';
import { destCode, destName, specialColumns, specialLayout, useSpecialView, type SpecialKind } from '../store/specialLayout';
import { openKindSettings, placeSpecial } from '../store/special';
import {
  autoEndMeasure,
  deleteChips,
  dismissToast,
  dragSongEnd,
  minSongEnd,
  moveSelection,
  openPage,
  placeChip,
  placeChips,
  playFrom,
  previewChipMove,
  previewWav,
  redo,
  resetSongEnd,
  setCursorBeat,
  setView,
  songEndReason,
  toast,
  toggleChoke,
  undo,
  useEditor,
  zoom,
} from '../store/editor';
import { canChoke } from '../dtx/choke';
import { penUsed, setPenMode, setTouchPrefs, useDevice, type Tool } from '../store/device';
import { setPadViewport } from '../store/pads';
import { fixBpm, fixStart, fixStemLag, fmtMs, offsetBadge, offsetReport, stemLag, stemLagWarn, useOffset, STEM_LAG_LIMIT } from '../store/offset';
import { chooseAnalysisStem } from '../store/stems';
import { placeSongBpm } from '../store/songSync';
import { sectionAt, sectionColor, useSidecar } from '../store/sidecar';
import { applyVel, nudgeSelection, useVel, weakVel } from '../store/velocity';
import { addPoint, cancelLive, chipFx, chipValueAt, finishLive, fxSide, movePointLive, pointBeatOf, selectPoint, shapeName, sideBeats, specTypes, typeName, useFx, valueText } from '../store/fx';
import { FX_COLORS, PITCH_RANGE, isFilter, pitchX, sortPoints, valueAt, xPitch, type FxCurve, type FxSide, type FxType } from '../fx/model';
import { inFirstSteps } from '../store/firstSteps';
import { flamModHeld, flamOptions, flamRoles, placeFlam, useFlam, wantFlam } from '../store/flam';
import { flamSpot } from '../edit/flam';
import { keyLabel, laneAt, shiftLane, slotOf, useInputSettings } from '../input/settings';
import { useFind } from '../store/find';
import { usePhrase } from '../store/phrase';
import { doubtKey, setGhostRevealer, useComplete, visibleGhost, type Ghost } from '../store/complete';
import { CompleteBadge, type GhostAnchor } from './CompleteBadge';
import { genView, openMeasureGen, toggleGenKeep, toggleGenNote, useMeasureGen, type GenView } from '../store/measureGen';
import { noteId, noteRim, type ProposedNote } from '../edit/merge';
import { rimWavs } from '../dtx/rim';
import { GenBadge } from './GenBadge';
import { gotoNextIssue, issuesOf, useCheck, type Issue } from '../store/check';
import { bgaChipLabel, bgaVisible, hasBga, materials, placeBga, setBgaFits, useBga } from '../store/bga';
import { thumb, useThumbs } from './thumbs';
import { drumHitsByClass, drumStatusText, readyDrums, startDrums, useDrums } from '../store/drums';
import { DRUM_CLASSES, CLASS_LABEL, type DrumClass } from '../bench/classes';
import { ADTOF } from '../transcribe/model';
import type { OffsetReport } from '../assist/offsetCheck';
import { promptDialog } from './dialogs';
import { songEndM, songSpan } from './hooks';
import { chipBpmLabel, formatPosition, formatTime, meterLabel } from './format';
import { PlaceBubble, type AimInfo } from './phone/PlaceBubble';
import { SectionPopover } from './SectionPopover';
import { SPEC_ZONES, zoneLut, type SpecZone } from './specColors';
import { fitFont, fitLines } from './canvasText';
import { pickBgmFile } from '../app/fileActions';
import { addLaneMenuItems, closeCtxMenu, dismissedBy, openCtxMenu, type CtxItem } from '../store/ctxMenu';

export const GEO = {
  head: 30,
  bottom: 28,
  /** ループの帯（いちばん左。ドラッグでループの範囲） */
  loopW: 14,
  /** 小節の生成の ✨ の列（ループの帯の右。小節線ごとにボタン） */
  genW: 18,
  gutterW: 36,
  bpmX: 68,
  bpmW: 44,
  laneX: 116,
  laneW: 40,
  bgmX: 520,
  bgmW: 28,
  /** 特殊ノーツの列（種類ごと。RD の右、BGM・SE の左）。列が無ければ幅 0 */
  spX: 520,
  spW: 0,
  hitsX: 552,
  hitsW: 64,
  waveX: 620,
  waveW: 108,
  miniW: 86,
  /** 全体図の左のループの帯 */
  miniLoopW: 13,
  /** ベロシティのレーン（ベロシティの編集モード） */
  velGap: 10,
  velW: 84,
  /** チップの半分の幅・フラムの1打目の半分の幅・高さ */
  chipHW: 17,
  graceHW: 12,
  chipH: 10,
};

/** デスクトップの寸法（タブレット版から戻すとき） */
const DESK_GEO = { ...GEO };

let BASE_W = GEO.bgmX + GEO.bgmW;

/** 小節番号の列の左端（✨ の列の右） */
let GUT_X = GEO.loopW + GEO.genW;
/** ✨ のボタンの中心（譜面の左端から）と、小節線からの当たりの幅 */
let GEN_CX = GEO.loopW + GEO.genW / 2;
const GEN_HIT = 9;

/**
 * タブレット版の寸法か。タブレット版は画面の幅に合わせてレーンを 22〜64px に広げ、
 * 小節番号は押せるボタン（48×44）、チップの当たりは上下 ±11px、ループの A・B は 44px のつまみにする
 */
let tabletGeo = false;
/** 特殊ノーツの列に出す種類（左から。列に分けないときは空） */
let spKinds: SpecialKind[] = [];
/** スマホの寸法か（tabletGeo も true。小節の列に番号と BPM の札、BPM・BGM の列なし、全体の帯は細い 8） */
let phoneGeo = false;
let geoKey = '';

/**
 * スマホの寸法（承認されたデザインの「幅の内わけ」）。レーンは画面の幅から小節の列・原曲の列・全体の帯を引いた残りを 10 で割る：
 * iPhone 17 の縦で 36（原曲の列を出すと 32＋打点 40）、横（左右の安全域と道具・再生の帯を除いた 618）で 48＋打点 36＋波形 60。
 * 押し分け試験でレーンを広げるなら、ここの bar（小節の列）・mini（全体の帯）を細くする
 */
export const PHONE_GEO = {
  head: 22,
  bar: 34,
  mini: 8,
  /** 縦で原曲の列を出したときの打点の列（波形は横だけ） */
  hits: 40,
  hitsLand: 36,
  waveLand: 60,
  laneMin: 22,
  laneMax: 64,
  chipH: 10,
};

/** タブレット版の小節番号のボタンの高さ（小節線から上） */
const MEASURE_BTN_H = 44;

/** タブレットで、指で押し分けやすいレーンの幅。縦でこれを切るときは、右の列を畳んでレーンに回す */
export const TABLET_LANE_MIN = 44;

/**
 * タブレットの縦で、レーンを広げるために畳んでいる右の列。
 * wave: 原曲の波形（スペクトル）の列、hits: 原曲の打点の列も、bga: BGA の列（自動のとき。store/bga の bgaVisible）。
 * tight: 畳まなければレーンが TABLET_LANE_MIN を切る（設定で畳まないようにしているときも true。画面の案内に使う）
 */
export interface ColsFold {
  wave: boolean;
  hits: boolean;
  bga: boolean;
  tight: boolean;
}
export const useColsFold = create<ColsFold>(() => ({ wave: false, hits: false, bga: false, tight: false }));
function setColsFold(f: ColsFold) {
  const c = useColsFold.getState();
  if (c.wave === f.wave && c.hits === f.hits && c.bga === f.bga && c.tight === f.tight) return;
  useColsFold.setState(f);
  if (f.wave || f.bga) tellFoldOnce();
}
/**
 * はじめて列を畳んだときに、1 度だけ知らせる（列がどこへ行ったか・出し方。前の版では縦でも出ていたので）。
 * 曲を開いたときのほかの知らせに重ねないよう、出ている知らせが消えてから出す。はじめの案内の途中も、終わるか閉じるまで待つ
 */
const FOLD_TOLD_KEY = 'dtxe.foldCols.told';
let foldTellTimer = 0;
function foldTold(): boolean {
  try {
    return !!localStorage.getItem(FOLD_TOLD_KEY);
  } catch {
    return true;
  }
}
function tellFoldOnce() {
  if (foldTellTimer || foldTold()) return;
  const tell = () => {
    foldTellTimer = 0;
    const f = useColsFold.getState();
    // 待っている間に畳むのをやめた（横にした・設定を変えた・譜面を閉じた）
    if (!(f.wave || f.bga) || !chartWrap || foldTold()) return;
    if (useEditor.getState().toasts.length || inFirstSteps()) {
      foldTellTimer = window.setTimeout(tell, 2500);
      return;
    }
    showFoldToast(f);
  };
  foldTellTimer = window.setTimeout(tell, 1500);
}
function showFoldToast(f: ColsFold) {
  try {
    localStorage.setItem(FOLD_TOLD_KEY, '1');
  } catch {
    return;
  }
  const text = f.hits
    ? tr('縦の画面ではレーンを広げるため、原曲の打点と波形の列を畳んでいます。横にすると出ます', 'In portrait, the hits and waveform columns are folded away to widen the lanes. Turn to landscape to see them')
    : f.wave
      ? tr('縦の画面ではレーンを広げるため、原曲の波形の列を畳んでいます。横にすると出ます', 'In portrait, the waveform column is folded away to widen the lanes. Turn to landscape to see it')
      : tr('縦の画面ではレーンを広げるため、BGA の列を畳んでいます。横にすると出ます', 'In portrait, the BGA columns are folded away to widen the lanes. Turn to landscape to see them');
  toast(text, 'info', 9000, {
    label: tr('畳まずに出す', 'Show anyway'),
    run: () => setTouchPrefs({ foldCols: false }),
  });
}
/** いま打点の列まで畳んでいるか（原曲の列を出す設定でも、列は無い） */
let foldHits = false;
/** 原曲の列（打点・波形）を譜面に出しているか。タブレットの縦で打点の列まで畳んでいるときは出していない */
const audioColsShown = () => useAssist.getState().audioCols && !foldHits;

/**
 * タブレットで譜面の幅が w のときのレーンの幅（右の列を畳まないときの applyGeo と同じ計算。横でパネルを重ねるかどうかを決めるのに使う。
 * 縦で列を畳んでいても変わらないよう、BGA の列は「出したいか」で数える）
 */
export function tabletLaneW(w: number): number {
  const a = useAssist.getState();
  const v = useVel.getState();
  const bga = bgaOn(useEditor.getState().doc) ? bgaW() + 6 : 0;
  const velW = v.mode ? DESK_GEO.velGap + v.lanes.length * DESK_GEO.velW : 0;
  const audio = a.audioCols ? TABLET_AUDIO_W : 0;
  const n = specialColumns(useEditor.getState().doc).length;
  return tabletLaneFor(w, audio, velW, bga, n);
}

/** タブレットの原曲の列の幅：打点（40）と波形（いちばん細くて 38）と間、打点だけ */
const TABLET_AUDIO_W = 4 + 40 + 4 + 38;
const TABLET_HITS_W = 4 + 40;

/** タブレットで譜面の幅が w のとき、右の列（原曲 audio・ベロシティ velW・BGA bga）を引いた残りを分けたレーンの幅（n: 特殊ノーツの列の数） */
function tabletLaneFor(w: number, audio: number, velW: number, bga: number, n: number): number {
  return Math.floor((w - 54 - 6 - 98 - audio - velW - bga - (n ? 4 : 0)) / (10 + n));
}

/** BGA の列を出したいか（畳むかどうかを決める前）：「出す」に決めたか、自動で BGA のある曲 */
function bgaOn(doc: DtxDoc): boolean {
  const c = useBga.getState().column;
  return c === 'show' || (c === 'auto' && hasBga(doc));
}

/**
 * 列の幅を決め直す（画面の幅・タブレットか・原曲の列・ベロシティのレーン・BGA の列で変わる）。変えたら true
 */
function applyGeo(w: number): boolean {
  const dev = useDevice.getState();
  const tablet = dev.tablet;
  const phone = dev.phone;
  const land = phone && !dev.portrait;
  const a = useAssist.getState();
  const v = useVel.getState();
  // 特殊ノーツの列（種類ごと。列に分けないときは無し）
  const doc = useEditor.getState().doc;
  const sp = specialColumns(doc);
  const n = sp.length;
  // PC：BGA の列が原曲の列に重ならずに入るか（決めていなければ、入らないときは隠す。store/bga の bgaVisible）
  if (!tablet && !phone) setBgaFits(deskCoreW(n, a.audioCols) + BGA_GAP + bgaW() + deskVelW(v) <= w - DESK_GEO.miniW - 16);
  const fx = tablet && useFx.getState().open;
  // タブレットの縦：右の列を出すとレーンが 44 を切るなら、BGA の列（自動のとき）→ 波形の列 → 打点の列 の順に畳んでレーンに回す
  const foldable = tablet && !phone && dev.portrait && !fx;
  const tLane = (audio: number, bgaCol: number) => tabletLaneFor(w, audio, v.mode ? DESK_GEO.velGap + v.lanes.length * DESK_GEO.velW : 0, bgaCol, n);
  const audioAll = a.audioCols ? TABLET_AUDIO_W : 0;
  const tight = foldable && tLane(audioAll, bgaOn(doc) ? bgaW() + 6 : 0) < TABLET_LANE_MIN;
  if (tablet && !phone) setBgaFits(!(tight && dev.foldCols));
  const bga = bgaVisible() ? bgaW() + 6 : 0;
  let foldWave = false;
  let foldAll = false;
  if (tight && dev.foldCols && a.audioCols && tLane(TABLET_AUDIO_W, bga) < TABLET_LANE_MIN) {
    foldWave = true;
    foldAll = tLane(TABLET_HITS_W, bga) < TABLET_LANE_MIN;
  }
  const key = `${tablet}|${phone}|${land}|${w}|${a.audioCols}|${v.mode ? v.lanes.length : 0}|${bga}|${fx}|${foldWave}|${foldAll}|${specialLayout(doc).key}|${sp.map((k) => k.id + k.dest + k.color + k.code).join(',')}`;
  setColsFold({ wave: foldWave, hits: foldAll, bga: tight && dev.foldCols && bgaOn(doc) && !bga, tight });
  if (key === geoKey) return false;
  geoKey = key;
  foldHits = foldAll;
  tabletGeo = tablet;
  phoneGeo = phone;
  spKinds = sp;
  Object.assign(GEO, DESK_GEO);
  if (phone) {
    // スマホ：小節の列（番号・▶・BPM の札・ループの印）｜レーン×10｜（原曲の打点・横は波形も）｜全体の帯
    const velW = v.mode ? DESK_GEO.velGap + v.lanes.length * DESK_GEO.velW : 0;
    GEO.head = PHONE_GEO.head;
    GEO.loopW = 0;
    GEO.genW = 0;
    GEO.miniW = PHONE_GEO.mini;
    GEO.miniLoopW = 0;
    const hitsW = a.audioCols ? (land ? PHONE_GEO.hitsLand : PHONE_GEO.hits) : 0;
    const waveW = a.audioCols && land ? PHONE_GEO.waveLand : 0;
    const room = w - GEO.miniW - hitsW - waveW - velW - bga;
    const spGap = n ? 3 : 0;
    GEO.laneW = Math.max(PHONE_GEO.laneMin, Math.min(PHONE_GEO.laneMax, Math.floor((room - PHONE_GEO.bar - spGap) / (10 + n))));
    GEO.bpmX = PHONE_GEO.bar;
    GEO.bpmW = 0;
    GEO.laneX = PHONE_GEO.bar;
    GEO.spX = GEO.laneX + GEO.laneW * 10 + spGap;
    GEO.spW = n ? GEO.laneW : 0;
    const x = GEO.spX + GEO.spW * n;
    GEO.bgmX = x;
    GEO.bgmW = 0;
    GEO.hitsX = x;
    GEO.hitsW = hitsW;
    GEO.waveX = x + hitsW;
    GEO.waveW = waveW;
    const pad = GEO.laneW <= 32 ? 3 : 4;
    GEO.chipHW = Math.max(8, Math.round((GEO.laneW - pad * 2) / 2));
    GEO.graceHW = Math.max(6, Math.round(GEO.chipHW * 0.7));
    GEO.chipH = PHONE_GEO.chipH;
  } else if (tablet) {
    const velW = v.mode ? DESK_GEO.velGap + v.lanes.length * DESK_GEO.velW : 0;
    GEO.head = 34;
    GEO.loopW = 14;
    GEO.genW = 0;
    GEO.bpmX = 64;
    GEO.bpmW = 34;
    GEO.laneX = 98;
    GEO.miniW = 54;
    // エフェクトの編集では、カーブの列（原曲の列を広げる）の幅を先に取り、残りをレーンに分ける
    const audio = fx ? 4 + 40 + 4 + FX_W_TABLET : !a.audioCols || foldAll ? 0 : foldWave ? TABLET_HITS_W : TABLET_AUDIO_W;
    const spGap = n ? 4 : 0;
    const room = w - GEO.miniW - 6 - GEO.laneX - audio - velW - bga - spGap;
    GEO.laneW = Math.max(22, Math.min(64, Math.floor(room / (10 + n))));
    GEO.spX = GEO.laneX + GEO.laneW * 10 + spGap;
    GEO.spW = n ? GEO.laneW : 0;
    let x = GEO.spX + GEO.spW * n;
    // 余れば BGM・SE の列を出す（足りなければ出さない。BGM の開始はテンポ合わせの画面でも決められる）
    const spare = room - GEO.laneW * (10 + n);
    GEO.bgmX = spare >= 34 ? x + 4 : x;
    GEO.bgmW = spare >= 34 ? 28 : 0;
    x = GEO.bgmX + GEO.bgmW;
    GEO.hitsX = x + 4;
    GEO.hitsW = 40;
    // 縦で畳んでいるときは、波形の列を出さない（幅 0。スマホの縦と同じく打点の列のすぐ右で終わる。打点の列まで畳んだら audioColsShown が false で、列ごと描かない）
    GEO.waveX = GEO.hitsX + GEO.hitsW + (foldWave ? 0 : 4);
    GEO.waveW = foldWave ? 0 : Math.max(38, Math.min(196, w - GEO.miniW - 6 - GEO.waveX - velW - bga));
    GEO.chipHW = Math.max(8, Math.round((GEO.laneW - 10) / 2));
    GEO.graceHW = Math.max(6, Math.round(GEO.chipHW * 0.7));
    GEO.chipH = 12;
  } else {
    // 右の全体図の下に隠れないよう、はみ出す分だけ ベロシティのレーン → 原曲の波形の列 → ドラムのレーン の順に狭める
    // （狭めすぎない。BGA の列は自動ならその前に隠している。スペクトルの列はその残りに広がる）
    let over = deskCoreW(n, a.audioCols) + bga + deskVelW(v) - (w - GEO.miniW - 16);
    if (over > 0 && v.mode && v.lanes.length) {
      const per = Math.min(DESK_GEO.velW - VEL_W_MIN, Math.ceil(over / v.lanes.length));
      GEO.velW = DESK_GEO.velW - per;
      over -= per * v.lanes.length;
    }
    if (over > 0 && a.audioCols) {
      const d = Math.min(DESK_GEO.waveW - WAVE_W_MIN, over);
      GEO.waveW = DESK_GEO.waveW - d;
      over -= d;
    }
    // ドラムのレーンは、狭めれば全部入るときだけ狭める（入らないなら狭めずに、パネルを閉じれば見える）。
    // ベロシティの編集では、いちばん右のベロシティのレーンを見せるため、狭められるだけ狭める
    const d = over > 0 ? Math.min(DESK_GEO.laneW - LANE_W_MIN, Math.ceil(over / (10 + n))) : 0;
    if (d > 0 && (v.mode || d * (10 + n) >= over)) {
      GEO.laneW = DESK_GEO.laneW - d;
      GEO.chipHW = Math.round((GEO.laneW - 6) / 2);
      GEO.graceHW = Math.max(6, Math.round(GEO.chipHW * 0.7));
    }
    // レーンの右の列：RD の右に特殊ノーツの種類ごとの列（レーンと同じ幅）、その右に BGM・SE と原曲の列
    let x = GEO.laneX + GEO.laneW * 10 + 4;
    if (n) {
      GEO.spX = x;
      GEO.spW = GEO.laneW;
      x += GEO.spW * n + 4;
    }
    const shift = x - DESK_GEO.bgmX;
    GEO.bgmX += shift;
    GEO.hitsX += shift;
    GEO.waveX += shift;
  }
  BASE_W = GEO.bgmX + GEO.bgmW;
  GUT_X = GEO.loopW + GEO.genW;
  GEN_CX = GEO.loopW + GEO.genW / 2;
  return true;
}

/** PC で、譜面の左端から原曲の列（波形はいちばん細いとき）の右端まで。原曲の列が無ければ BGM・SE の列の右端まで */
function deskCoreW(specialCols: number, audioCols: boolean): number {
  const shift = specialCols ? DESK_GEO.laneW * specialCols + 4 : 0;
  return shift + (audioCols ? DESK_GEO.waveX + DESK_GEO.waveW : DESK_GEO.bgmX + DESK_GEO.bgmW);
}

/** PC でベロシティのレーンを狭めずに並べる幅（編集していなければ 0） */
function deskVelW(v: { mode: boolean; lanes: readonly unknown[] }): number {
  return v.mode ? DESK_GEO.velGap + v.lanes.length * DESK_GEO.velW : 0;
}

/**
 * PC で譜面を狭めずに出せる列の幅（譜面の横に参照映像を置けるかを決める）。
 * specialCols: 特殊ノーツの列の数、velLanes: ベロシティのレーンの数（編集していなければ 0）、bga: 「出す」に決めた BGA の列の幅（0 は数えない）
 */
export function deskChartNeed(specialCols: number, audioCols: boolean, velLanes: number, bga: number): number {
  const vel = velLanes > 0 ? DESK_GEO.velGap + velLanes * DESK_GEO.velW : 0;
  return deskCoreW(specialCols, audioCols) + (bga > 0 ? bga + BGA_GAP : 0) + vel + DESK_GEO.miniW + 16;
}

/** ベロシティのレーンをいちばん狭めたときの幅 */
const VEL_W_MIN = 60;
/** PC で原曲の波形の列をいちばん狭めたときの幅 */
const WAVE_W_MIN = 60;
/** PC でドラムのレーンをいちばん狭めたときの幅（ふつうは 40） */
const LANE_W_MIN = 32;

/** スペクトルを出すときの列の最大幅（画面に余裕があれば広げる） */
const SPEC_W_MAX = 196;

/** 原曲の波形・スペクトルの列の幅 */
function waveColW(): number {
  const fx = useFx.getState().open && !phoneGeo;
  if ((tabletGeo && !fx) || useAssist.getState().waveMode !== 'spec') return GEO.waveW;
  const v = useVel.getState();
  const vel = v.mode ? GEO.velGap + v.lanes.length * GEO.velW : 0;
  const room = viewport.w - GEO.miniW - (tabletGeo ? 6 : 24) - GEO.waveX - vel;
  // エフェクトの編集では、カーブを引きやすいように広げる
  return Math.max(GEO.waveW, Math.min(fx ? FX_W_MAX : SPEC_W_MAX, Math.floor(room)));
}

/** エフェクトの編集のときの列の最大幅 */
const FX_W_MAX = 440;
/** タブレットでエフェクトを編集するとき、レーンより先に取っておく列の幅 */
const FX_W_TABLET = 200;

/** 原曲の列まで含めた幅 */
function fullW(): number {
  return GEO.waveX + waveColW();
}

const C = {
  bg: '#0B0E13',
  laneA: '#0E1217',
  laneB: '#10141A',
  col: '#0C1015',
  sep: '#1A2029',
  measure: '#3A4452',
  beat: '#252C37',
  grid: '#161B22',
  text: '#8B95A4',
  dim: '#5F6978',
  accent: '#4CC2FF',
  amber: '#FFC768',
  playhead: '#FFB547',
  bgm: '#5BD69A',
  se: '#7E8EA3',
  wave: '#5D7189',
  low: '#B9A6F2',
  mid: '#FFD54F',
  high: '#7FD3F9',
  loop: '#FFC768',
};

/** 「原曲の打点」の5種の色（帯域の色とそろえる：BD=低、SD=中、HH=高） */
const DRUM_COL: Record<DrumClass, string> = { BD: '#B9A6F2', SD: '#FFD54F', TT: '#7BD88F', HH: '#7FD3F9', CY: '#FF8FB3' };

/** 「原曲の打点」の列の中の小さな列（採譜モデルなら5種、無ければ3帯域）。x は列の左端から */
function hitLanes(model: boolean): { n: number; w: number; x: (i: number) => number } {
  const n = model ? DRUM_CLASSES.length : 3;
  const w = Math.floor((GEO.hitsW - 4) / n);
  return { n, w, x: (i) => 2 + i * w };
}

/** 見出しの下の段（凡例・採譜の進み具合）を 1 段で書くときの高さ */
const HIT_ROW_Y = 21;

/**
 * 見出しの下の段を 2 段に分けるときの上・下の段の高さ。
 * 見出しが低くて「打点」の下に 2 段入らないとき（デスクトップの 30px）は null（列が広いので 1 段で入る）
 */
function hitRowsY(): [number, number] | null {
  return GEO.head >= 34 ? [GEO.head - 15.5, GEO.head - 6.5] : null;
}

/**
 * 「原曲の打点」の見出しの凡例（小さな列ごとの名前）。フォントは先に決めておく。
 * 列が細くて隣の名前と重なるとき（タブレットの 40px に 5 種で、1 つが 7px）は、上下 2 段に互い違いに置く
 */
function drawHitLegend(ctx: CanvasRenderingContext2D, ox: number, hl: ReturnType<typeof hitLanes>, items: readonly { label: string; color: string }[]) {
  const ws = items.map((it) => ctx.measureText(it.label).width);
  // 隣との間が 1px 空くなら 1 段
  const rows = ws.every((w, i) => i === 0 || (ws[i - 1] + w) / 2 + 1 <= hl.w) ? null : hitRowsY();
  items.forEach((it, i) => {
    ctx.fillStyle = it.color;
    ctx.fillText(it.label, ox + GEO.hitsX + hl.x(i) + hl.w / 2, rows ? rows[i % 2] : HIT_ROW_Y);
  });
}

type Drag =
  /** 押した所（x0・y0 は画面、b0 は譜面の拍）。動かさずに離せば置く、動かせば範囲選択 */
  | { type: 'pending'; x0: number; y0: number; b0: number; lane: number; alt: boolean; pos: Pos; weak: boolean; bga?: boolean; flam?: boolean; sp?: string }
  /**
   * 範囲選択。押した角は譜面の上の位置（rx0: 譜面の左端からの x、b0: 拍）で持ち、スクロールしても譜面に付いてくる。
   * もう一方の角（x1・y1）はマウス（画面）
   */
  | { type: 'rubber'; rx0: number; b0: number; x1: number; y1: number; additive: boolean; base: number[] }
  /** lastBeat: 前に塗った所（拍。スクロールしても譜面の同じ所） */
  | { type: 'velPencil'; idx: number; group: string; lastBeat: number }
  /** 直線。始め（b0）は拍で持ち、終わり（y1）はマウス */
  | { type: 'velLine'; idx: number; b0: number; v0: number; y1: number; v1: number }
  /** heard: 動かした先の音を鳴らしたときのレーンのずれ（まだ鳴らしていなければ null） */
  | { type: 'move'; anchor: ChipView; anchorBeat: Frac; grab: number; x0: number; dBeat: Frac | null; dLane: number; moved: boolean; clickedSelected: boolean; heard: number | null }
  | { type: 'erase'; ids: Set<number> }
  /** 右ボタンを押している：動かさずに離せばメニュー、チップの上からなぞれば消す（erase へ） */
  | { type: 'rpress'; x0: number; y0: number; cx: number; cy: number; hit: Hit; beat: number; shift: boolean }
  | { type: 'cursor' }
  | { type: 'loop'; ld: LoopDrag; y0: number; where: 'chart' | 'mini' }
  | { type: 'mini' }
  /** 曲の終わり（END）の線。grab: 掴んだ所と線の差（拍） */
  | { type: 'end'; group: string; grab: number }
  /** スマホ：吹き出しを見ながら置く所を狙っている（離すと置く。端に寄せるとスクロール） */
  | { type: 'aim' }
  /**
   * エフェクトの点を動かしている。index は押したときの（時刻の順の）番号、base は押したときのカーブ、before は作業ファイルの前の形。
   * dx・dy は押した所と点のずれ（px）。axis は Shift で縦か横だけにしたとき
   */
  | { type: 'fxPoint'; curveId: string; index: number; base: FxSide; before: FxSide | null; x0: number; y0: number; dx: number; dy: number; moved: boolean; axis: 'x' | 'y' | null; v0: number; b0: number };

interface Hover {
  x: number;
  y: number;
  lane: number;
  pos: Pos | null;
  alt: boolean;
  /** 特殊ノーツの列の上（種類の id） */
  sp?: string;
  /** クリックするとフラムで置く */
  flam?: boolean;
  /** 小節番号の列・波形の上：クリックで再生を始める位置（拍） */
  start?: number;
  /** ✨ の上：生成する小節 */
  gen?: number;
}

/** 譜面の上に出す説明（警告の中身・操作のヒント） */
interface Tip {
  key: string;
  x: number;
  y: number;
  level: 'error' | 'warn' | 'hint';
  title: string;
  lines: string[];
  /** 操作のヒントでも待たずに出す（ドラッグ中の位置など） */
  now?: boolean;
}

interface Local {
  w: number;
  h: number;
  dpr: number;
  dirty: boolean;
  drag: Drag | null;
  hover: Hover | null;
  followScroll: number | null;
  mini: { canvas: HTMLCanvasElement; doc: unknown; h: number; endBeat: number; sections: unknown } | null;
  spec: SpecTiles | null;
  pointer: { x: number; y: number } | null;
  /** 直前の2回の左クリックで掴んだチップ（ダブルクリックで消すのは、1回目の前からあったチップだけ） */
  down0: number | null;
  down1: number | null;
  /** Ctrl（Mac は ⌘）を押しているか（1回だけフラムで置く） */
  mod: boolean;
  /** 譜面の枠の左端（画面の x。入力パッドのレーンを譜面のレーンにそろえる） */
  left: number;
  /** タブレット版：押している小節番号のボタン（押した色にする） */
  pressM?: number;
  /** 指の操作（タブレット版） */
  touch: TouchG | null;
  /** 「ペンで書く」のペンを押している（ペンはマウスと同じ扱いで、道具で置く・選ぶを分ける） */
  penPress: PenPress | null;
  penTool: Tool | null;
  /** 長押しの輪（指の周り。閉じたらメニュー） */
  ring: { x: number; y: number; t0: number; ms: number } | null;
  /** 弾いたあとの慣性スクロール（px/ms） */
  fling: { v: number; t: number } | null;
  /** 前のタップ（ダブルタップで消す）。id は叩いたチップ（置いたときは null：置いたばかりのチップは消さない） */
  lastTap: { t: number; x: number; y: number; id: number | null } | null;
  /** 直前の押下の種類（タブレット版の指・ペンではダブルクリックを使わない） */
  lastType: string;
}

/** 指1本の位置（x・y は譜面の枠の中、cx・cy は画面） */
interface TouchPt {
  x: number;
  y: number;
  x0: number;
  y0: number;
  cx: number;
  cy: number;
}

/**
 * 指の操作。wait: 1本指でまだ決まっていない（動かせばスクロールか範囲選択、離せばタップ、長押しでメニュー）／
 * scroll: 1本指のスクロール／drag: 譜面の操作（▶・ループの端・範囲選択・チップの移動・END）／
 * mouse: ベロシティのレーン（マウスと同じ）／menu: 長押しでメニューを出した／multi: 2本指以上（スクロールとピンチ）
 */
interface TouchG {
  pts: Map<number, TouchPt>;
  /** この操作で同時に触れた指の最大数（2本指タップ・3本指タップ） */
  max: number;
  /** aim: スマホの吹き出しで置く所を狙っている */
  mode: 'wait' | 'scroll' | 'drag' | 'mouse' | 'menu' | 'multi' | 'done' | 'aim';
  /** スマホの吹き出しで置く（触れてすぐなぞればスクロール、少し置いてから動かせば狙う） */
  bubble: boolean;
  /** 吹き出しを出すまでのタイマー */
  aimTimer: number;
  t0: number;
  hit: Hit | null;
  /** 押した所の拍（範囲選択の角・置く位置） */
  b0: number;
  /** メニューを出す拍（全体図なら全体図の拍） */
  menuBeat: number;
  /** 「ペンで書く」の指：譜面の中ではスクロールとピンチだけ（手のひらで置かない） */
  fingerOnly: boolean;
  timer: number;
  moved: boolean;
  /** 2本目の指が来たとき、まだ何もしていなかった（2本指タップで元に戻してよい） */
  tapOk: boolean;
  lastY: number;
  lastT: number;
  vy: number;
  d0: number;
  px0: number;
  pinchBeat: number;
  zooming: boolean;
  /** 慣性で流れているのを止めた指（タップしても置かない。iPad のスクロールと同じ） */
  stopper: boolean;
}

interface PenPress {
  id: number;
  x0: number;
  y0: number;
  cx: number;
  cy: number;
  moved: boolean;
  hit: Hit | null;
  beat: number;
  timer: number;
  /** 長押しでメニューを出した */
  menu: boolean;
}

/** 指を動かしたと見なす距離（これより小さければタップ） */
const TOUCH_SLOP = 10;
/** スマホ：触れてからこれより後に動かしたら（または動かさずにいたら）吹き出しで狙う。これより早く動かしたらスクロール */
const AIM_MS = 120;
/** スマホの吹き出しのとき、何もない所の長押しのメニューは、ふつうの長押しよりこれだけ長く待つ（狙っている間に出ないように） */
const AIM_HOLD_EXTRA = 250;
/** ダブルタップの間（ミリ秒）と、ずれてよい距離 */
const DBL_TAP_MS = 350;
const DBL_TAP_PX = 30;

/** 右のパネルから「表示中の範囲」を知るための値 */
const viewport = { h: 600, w: 1000, follow: null as number | null };

/** スマホの吹き出し：譜面が動いたら（端での自動スクロール）、指の下の位置で狙い直す */
let aimFollower: ((x: number, y: number) => void) | null = null;

let sectionOpener: ((m: number) => void) | null = null;

/** 小節 m のセクション名を付ける小窓を開く（右クリックのメニューから） */
export function openSectionEditor(m: number) {
  sectionOpener?.(m);
}

/**
 * 譜面の下の端に重ねている帯の高さ（px。スマホの TAB補完の帯）。その下は見えていないとみなす
 * （点線を見せるスクロール・パッドで ▶ を見える所に保つときに使う）。PC・iPad はいつも 0
 */
let bottomCover = 0;
/** 最後に測った TAB補完の帯の高さ（縦・横）。帯を出す前に点線を見せるとき（呼び出したとき）に使う */
const tabCover = { port: 0, land: 0 };
export function setChartBottomCover(px: number) {
  bottomCover = Math.max(0, px);
  if (px > 0) tabCover[useDevice.getState().portrait ? 'port' : 'land'] = px;
}

/** 下の端に重ねている帯で隠れている拍の長さ（譜面の下の余白 GEO.bottom より上にはみ出した分） */
function coverBeats(px: number, cover = bottomCover): number {
  return Math.max(0, cover - GEO.bottom) / px;
}

/** 譜面で見えている拍の範囲 */
/** TAB補完の点線（小節 from から len 小節）が見えていなければ、見える所までスクロールする */
function revealMeasures(from: number, len: number) {
  const s = useEditor.getState();
  const px = s.view.pxPerBeat;
  const tm = tempoOf(s.doc);
  const b0 = tm.measureStart(from);
  const b1 = tm.measureStart(from + len);
  // スマホは点線と一緒に下の端に TAB補完の帯が出る。まだ出ていなければ、前に測った高さ（初めは見込み）の分を空ける
  const dev = useDevice.getState();
  const cover = phoneGeo ? bottomCover || tabCover[dev.portrait ? 'port' : 'land'] || (dev.portrait ? 90 : 56) : bottomCover;
  const vis = visibleBeatsFor(viewport.h, cover);
  // 札の分（上に 40px ほど）も空ける。スマホは帯を下の端に出すので、上は少しだけ
  const pad = (phoneGeo ? 12 : 44) / px;
  if (b0 >= vis.from && b1 + pad <= vis.to) return;
  const span = vis.to - vis.from;
  // 点線が下から 3割の所から始まるように（長くて入らなければ点線の頭を見せる）。下の帯で隠れている分は数えない
  const at = b1 - b0 + pad > span * 0.7 ? b0 - span * 0.1 : b0 - span * 0.3;
  setView({ scrollBeat: Math.max(-1, at - coverBeats(px, cover)), follow: false });
}
setGhostRevealer(revealMeasures);

/** 点線（小節 from から len 小節）を見せる（スマホの TAB補完の帯の「↑ 小節 …」から） */
export function revealGhost(from: number, len: number) {
  revealMeasures(from, len);
}

/**
 * 小節 from から len 小節が譜面に見えるようにする（スマホの小節の生成・フレーズ候補。譜面の下にパネルを出したあと）。
 * もう全部見えていれば動かさない。入るなら真ん中に、入らなければ頭を下の端のすぐ上に（下の余白も使って、なるべく多く見せる）
 */
export function revealChartRange(from: number, len: number) {
  const s = useEditor.getState();
  const px = s.view.pxPerBeat;
  const tm = tempoOf(s.doc);
  const b0 = tm.measureStart(from);
  const b1 = tm.measureStart(from + len);
  // パネルを出した直後は譜面の枠の大きさがまだ伝わっていないことがあるので、今の高さで数える
  const vis = visibleBeatsFor(liveChartH());
  if (b0 >= vis.from && b1 <= vis.to) return;
  const span = vis.to - vis.from;
  const below = b1 - b0 + 28 / px <= span ? (span - (b1 - b0)) / 2 : -Math.max(0, GEO.bottom - 12) / px;
  setView({ scrollBeat: Math.max(-1, b0 - below - coverBeats(px)), follow: false });
}

/**
 * 拍 b が下の帯の陰（か譜面の下の外）にあるとき、帯の少し上に来るまでだけ上へ送る（スマホの TAB補完の帯）。動かしたら true
 */
export function liftAboveCover(b: number): boolean {
  const s = useEditor.getState();
  const px = s.view.pxPerBeat;
  const vis = visibleBeats();
  const want = vis.from + 16 / px;
  if (b >= want || b > vis.to) return false;
  setView({ scrollBeat: Math.max(-1, s.view.scrollBeat - (want - b)), follow: false });
  return true;
}

/**
 * スマホ：選んだチップ（拍 b0〜b1）が、譜面の上端に浮かせた選択バー（譜面の上端から coverPx まで）の陰にあるとき、
 * バーの下に見えるまでだけ下へ送る（いちばん前のチップは下の端より下へ送らない）。再生中は動かさない。動かしたら true
 */
export function lowerBelowTopCover(b0: number, b1: number, coverPx: number): boolean {
  if (engine.playing) return false;
  const s = useEditor.getState();
  const px = s.view.pxPerBeat;
  const vis = visibleBeats();
  const top = vis.to - (Math.max(0, coverPx - GEO.head) + 10) / px;
  // バーの陰に無い（バーより下・見えている所より上の外）なら何もしない
  if (b1 <= top || b1 > vis.to + 1e-6) return false;
  const d = Math.min(b1 - top, b0 - (vis.from + 10 / px));
  if (d <= 1e-6) return false;
  setView({ scrollBeat: s.view.scrollBeat + d });
  return true;
}

export function visibleBeats(): { from: number; to: number } {
  return visibleBeatsFor(viewport.h);
}

/**
 * いま見ている所の 1 小節と少しの余白が、譜面の高さに入る 1 拍の大きさ（px）。譜面の高さがまだ分からなければ null。
 * スマホの横（高さ 331px ほど）で、既定の大きさ（1 拍 88px）だと 1 小節も入らないので縮めるのに使う
 */
export function measureFitPx(): number | null {
  const avail = liveChartH() - GEO.head - GEO.bottom;
  if (avail < 60) return null;
  const s = useEditor.getState();
  const tm = tempoOf(s.doc);
  const beats = Math.max(1, tm.measureBeats(tm.locate(Math.max(0, s.view.scrollBeat)).m));
  return Math.floor((avail / (beats + 0.3)) * 10) / 10;
}

function visibleBeatsFor(h: number, cover = bottomCover): { from: number; to: number } {
  const s = useEditor.getState();
  const scroll = engine.playing && viewport.follow !== null ? viewport.follow : s.view.scrollBeat;
  const low = cover ? coverBeats(s.view.pxPerBeat, cover) : 0;
  return { from: Math.max(0, scroll + low), to: Math.max(0, scroll + (h - GEO.head - GEO.bottom) / s.view.pxPerBeat) };
}

/** 譜面の枠（いま出している ChartCanvas）。大きさを今の値で測るため */
let chartWrap: HTMLDivElement | null = null;

/** 譜面の枠の今の高さ（大きさが変わった知らせを待たずに測る） */
function liveChartH(): number {
  const h = chartWrap ? Math.floor(chartWrap.getBoundingClientRect().height) : 0;
  return h > 0 ? h : viewport.h;
}

/** BGA 列の左端（譜面の左端から）。原曲の列の右に置く */
const BGA_GAP = 6;
function coreWidth(): number {
  return audioColsShown() ? fullW() : BASE_W;
}
function bgaW(): number {
  return useBga.getState().wide ? 92 : 46;
}
/** 幅が足りないときは、原曲の波形の列の右側に重ねて出す */
function bgaX(): number {
  const room = viewport.w - GEO.miniW - 16 - bgaW();
  return Math.max(BASE_W + BGA_GAP, Math.min(coreWidth() + BGA_GAP, room));
}

function baseWidth(): number {
  return bgaVisible() ? Math.max(coreWidth(), bgaX() + bgaW()) : coreWidth();
}

function chartWidth(): number {
  const v = useVel.getState();
  return baseWidth() + (v.mode ? GEO.velGap + v.lanes.length * GEO.velW : 0);
}

/** ベロシティのレーン i の左端（譜面の左端から） */
function velLaneX(i: number): number {
  return baseWidth() + GEO.velGap + i * GEO.velW;
}

const VEL_PAD = 6;
const velBarW = () => GEO.velW - VEL_PAD - 24;

function velFromX(rx: number, i: number): number {
  return Math.max(1, Math.min(100, Math.round(((rx - velLaneX(i) - VEL_PAD) / velBarW()) * 100)));
}

// ---- 指の操作の部品（タブレット版） ------------------------------------------------------

/** 譜面のレーンの位置（入力パッドのレーンの並びを、譜面のレーンの真下にそろえる） */
interface ChartLanes {
  /** 1つ目のレーンの左端（画面の x） */
  left: number;
  laneW: number;
}

const useChartLanesStore = create<{ lanes: ChartLanes | null }>(() => ({ lanes: null }));

/** 譜面のレーンの位置（タブレット版の譜面を出しているときだけ） */
export function useChartLanes(): ChartLanes | null {
  return useChartLanesStore((s) => s.lanes);
}

function publishLanes(left: number, laneW: number) {
  const cur = useChartLanesStore.getState().lanes;
  if (cur && Math.abs(cur.left - left) < 0.5 && cur.laneW === laneW) return;
  useChartLanesStore.setState({ lanes: { left, laneW } });
}

/** 譜面を拡大・縮小する（見えている所の真ん中を中心に。タブレット版の拡大・縮小のボタン） */
export function zoomChart(factor: number) {
  const s = useEditor.getState();
  const mid = (viewport.h - GEO.head - GEO.bottom) / 2;
  const scroll = engine.playing && viewport.follow !== null ? viewport.follow : s.view.scrollBeat;
  zoom(factor, scroll + mid / s.view.pxPerBeat, mid);
}

/** 譜面の中身（チップ・レーン・BPM・BGM・BGA・原曲の列）。「ペンで書く」の指はここではスクロールとピンチだけ */
function isChartBody(h: Hit): boolean {
  return h.kind === 'chip' || h.kind === 'lane' || h.kind === 'sp' || h.kind === 'bpm' || h.kind === 'bgm' || h.kind === 'bga' || h.kind === 'audio';
}

/** 再生中に触ったら追従をやめる（今の表示のまま。▶ の追従ボタンで戻る） */
function followOff(l: Local) {
  const s = useEditor.getState();
  if (!engine.playing || !s.view.follow) return;
  const scroll = l.followScroll ?? s.view.scrollBeat;
  l.followScroll = null;
  setView({ scrollBeat: scroll, follow: false });
}

/** 指の動き（px。下へ動かすと譜面も下へ＝先の小節が見える）だけスクロールする */
function scrollByPx(l: Local, dy: number): boolean {
  const s = useEditor.getState();
  const base = l.followScroll ?? s.view.scrollBeat;
  l.followScroll = null;
  const next = Math.max(-2, base + dy / s.view.pxPerBeat);
  setView({ scrollBeat: next, follow: false });
  return next > -2;
}

function scrollStep(l: Local, t: TouchG, y: number, now: number) {
  const dy = y - t.lastY;
  const dt = Math.max(1, now - t.lastT);
  t.vy = t.vy * 0.5 + (dy / dt) * 0.5;
  t.lastY = y;
  t.lastT = now;
  if (dy) scrollByPx(l, dy);
}

/** 弾いて離した：慣性で流す（指を置くと止まる） */
function startFling(l: Local, t: TouchG, now: number) {
  if (now - t.lastT > 90 || Math.abs(t.vy) < 0.25) return;
  l.fling = { v: Math.max(-6, Math.min(6, t.vy)), t: performance.now() };
}

function stopFling(l: Local) {
  l.fling = null;
}

function stepFling(l: Local, now: number) {
  const f = l.fling;
  if (!f) return;
  const dt = Math.min(48, now - f.t);
  f.t = now;
  if (dt <= 0) return;
  const more = scrollByPx(l, f.v * dt);
  f.v *= Math.pow(0.95, dt / 16);
  if (!more || Math.abs(f.v) < 0.02) l.fling = null;
}

/** 2本指以上：今の指の位置から、スクロールとピンチをやり直す（指が増えた・減ったとき） */
function anchorMulti(l: Local, t: TouchG) {
  const pts = [...t.pts.values()];
  const s = useEditor.getState();
  const g = geom(l, currentScroll(l), s.view.pxPerBeat);
  const cy = pts.reduce((a, p) => a + p.y, 0) / pts.length;
  t.lastY = cy;
  t.lastT = performance.now();
  t.vy = 0;
  t.pinchBeat = g.yToBeat(cy);
  t.d0 = pts.length >= 2 ? Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y) : 0;
  t.px0 = s.view.pxPerBeat;
}

/**
 * 2本指を動かした：指の間の真ん中の拍が指に付いてくる（スクロール）。指の間が 24px 以上変わったら、
 * 時間の向きだけ拡大・縮小する（指の間を中心に）
 */
function multiMove(l: Local, t: TouchG, now: number) {
  const pts = [...t.pts.values()];
  const s = useEditor.getState();
  const cy = pts.reduce((a, p) => a + p.y, 0) / pts.length;
  let px = s.view.pxPerBeat;
  if (pts.length >= 2 && t.d0 > 0) {
    const d = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
    if (!t.zooming && Math.abs(d - t.d0) > 24) {
      t.zooming = true;
      t.d0 = d;
      t.px0 = px;
    }
    if (t.zooming) px = Math.max(10, Math.min(480, t.px0 * (d / t.d0)));
  }
  const dt = Math.max(1, now - t.lastT);
  t.vy = t.vy * 0.5 + ((cy - t.lastY) / dt) * 0.5;
  t.lastY = cy;
  t.lastT = now;
  const base = l.h - GEO.bottom;
  l.followScroll = null;
  setView({ pxPerBeat: px, scrollBeat: Math.max(-2, t.pinchBeat - (base - cy) / px), follow: false });
  l.dirty = true;
}

/** 長押しをやめる（輪を消す） */
function cancelPress(l: Local, t: TouchG) {
  window.clearTimeout(t.timer);
  t.timer = 0;
  if (l.ring) {
    l.ring = null;
    l.dirty = true;
  }
}

/** 同じチップを続けて叩いた（ダブルタップ）。設定でオフなら false */
function isDoubleTap(l: Local, now: number, x: number, y: number, id: number): boolean {
  const lt = l.lastTap;
  if (!lt || lt.id !== id || now - lt.t > DBL_TAP_MS || Math.hypot(x - lt.x, y - lt.y) > DBL_TAP_PX) return false;
  l.lastTap = null;
  return useDevice.getState().dblTapDelete;
}

/** 2本指タップで元に戻す・3本指タップでやり直す（何をしたかを出す） */
/** 2本指・3本指のタップの知らせ（続けてタップしたら前のを消して1つだけにする） */
let undoToast = 0;
function touchUndo(isRedo: boolean) {
  const s = useEditor.getState();
  const h = isRedo ? s.future[s.future.length - 1] : s.past[s.past.length - 1];
  if (undoToast) dismissToast(undoToast);
  if (!h) {
    undoToast = toast(isRedo ? tr('やり直せる操作はありません', 'Nothing to redo') : tr('元に戻せる操作はありません', 'Nothing to undo'), 'info', 1800);
    return;
  }
  if (isRedo) redo();
  else undo();
  undoToast = toast(isRedo ? tr(`やり直し：${h.label}`, `Redo: ${h.label}`) : tr(`元に戻す：${h.label}`, `Undo: ${h.label}`), 'info', 1800);
}

/**
 * 指・ペンで置く（選ばない）。グリッドの間が狭くて置きにくいとき（指 22px・ペン 10px 未満）は、置かずに「拡大して」と出す。
 * flam を省くと、フラムのモードならフラムで置く
 */
function placeByTouch(lane: number, alt: boolean, pos: Pos, o: { pen?: boolean; check?: boolean; flam?: boolean }): boolean {
  const s = useEditor.getState();
  if (o.check !== false) {
    const st = gridStep(s.view.div);
    const gap = (st.n / st.d) * s.view.pxPerBeat;
    const need = o.pen ? 10 : 22;
    if (gap < need - 0.01) {
      toast(
        tr(`1/${s.view.div} のグリッドは間が狭くて置きにくいので、拡大してから置いてください`, `The 1/${s.view.div} grid is too tight to tap accurately. Zoom in, then place.`),
        'info',
        4500,
        { label: tr('拡大する', 'Zoom in'), run: () => zoomChart(need / gap) },
      );
      return false;
    }
  }
  if (s.selection.length) useEditor.setState({ selection: [] });
  if (o.flam ?? wantFlam(false)) placeFlam(lane, alt, pos, { select: false });
  else placeChips([{ lane, alt, pos }], { select: false, preview: s.previewOnPlace });
  return true;
}

/** 指・ペンで特殊ノーツを置く（グリッドが狭すぎるときは placeByTouch と同じく拡大を勧める） */
function placeSpByTouch(sp: string, pos: Pos, o: { pen?: boolean }): boolean {
  const s = useEditor.getState();
  const st = gridStep(s.view.div);
  const gap = (st.n / st.d) * s.view.pxPerBeat;
  const need = o.pen ? 10 : 22;
  if (gap < need - 0.01) {
    toast(
      tr(`1/${s.view.div} のグリッドは間が狭くて置きにくいので、拡大してから置いてください`, `The 1/${s.view.div} grid is too tight to tap accurately. Zoom in, then place.`),
      'info',
      4500,
      { label: tr('拡大する', 'Zoom in'), run: () => zoomChart(need / gap) },
    );
    return false;
  }
  if (s.selection.length) useEditor.setState({ selection: [] });
  return placeSpecial(sp, pos, { preview: s.previewOnPlace }) !== null;
}

// タブレット版：レーンの何もない所の長押しメニューに「置く」（HHオープン・左バスドラムも）と「フラムで置く」
// タブレット：長押しのメニューの先頭に「〇〇を置く」（Shift で置く物も。フラムはフラムの項目が足す）
addLaneMenuItems((at): CtxItem[] => {
  if (!useDevice.getState().tablet) return [];
  const def = DRUM_LANES[at.lane];
  const items: CtxItem[] = [{ label: tr(`${def.mainName}を置く`, `Place ${def.mainName}`), run: () => void placeByTouch(at.lane, false, at.pos, { check: false, flam: false }) }];
  if (def.alt !== undefined && def.altName) {
    const alt = def.altName;
    items.push({ label: tr(`${alt}を置く`, `Place ${alt}`), run: () => void placeByTouch(at.lane, true, at.pos, { check: false, flam: false }) });
  }
  return items;
}, true);

export function ChartCanvas() {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const L = useRef<Local>({
    w: 0,
    h: 0,
    dpr: 1,
    dirty: true,
    drag: null,
    hover: null,
    followScroll: null,
    mini: null,
    spec: null,
    pointer: null,
    down0: null,
    down1: null,
    mod: false,
    left: 0,
    touch: null,
    penPress: null,
    penTool: null,
    ring: null,
    fling: null,
    lastTap: null,
    lastType: 'mouse',
  });
  const [popover, setPopover] = useState<{ m: number; x: number; y: number } | null>(null);
  const [help, setHelp] = useState<{ x: number; y: number } | null>(null);
  const [tip, setTipState] = useState<Tip | null>(null);
  /** スマホの吹き出し（置く所を指の上に出す） */
  const [aim, setAim] = useState<AimInfo | null>(null);
  const tipRef = useRef<{ key: string | null; timer: number; next: Tip | null }>({ key: null, timer: 0, next: null });
  /** 説明を出す。警告はすぐ、操作のヒントは少し止まってから。同じ説明なら位置と中身だけ変える */
  const showTip = (t: Tip | null) => {
    const r = tipRef.current;
    r.next = t;
    if ((t?.key ?? null) === r.key) {
      if (t) setTipState((cur) => (cur && cur.key === t.key ? t : cur));
      return;
    }
    r.key = t?.key ?? null;
    window.clearTimeout(r.timer);
    if (!t) {
      setTipState(null);
      return;
    }
    if (t.level === 'hint' && !t.now) {
      setTipState(null);
      r.timer = window.setTimeout(() => setTipState(r.next), 650);
    } else {
      setTipState(t);
    }
  };
  const inputMode = useAssist((s) => s.inputMode);
  const playing = useEditor((s) => s.playing);
  const div = useEditor((s) => s.view.div);
  const phone = useDevice((s) => s.phone);
  /** 譜面の枠の大きさが変わった回数（TAB補完の札の位置を直すため） */
  const [sized, setSized] = useState(0);
  /** TAB補完の点線の、画面の上での位置 */
  const ghostAnchor = (from: number, len: number): GhostAnchor => {
    const l = L.current;
    const s = useEditor.getState();
    const g = geom(l, currentScroll(l), s.view.pxPerBeat);
    const tm = tempoOf(s.doc);
    return {
      left: g.ox + GEO.laneX,
      top: g.beatToY(tm.measureStart(from + len)),
      bottom: g.beatToY(tm.measureStart(from)),
      minY: GEO.head,
      maxY: l.h - GEO.bottom,
      w: l.w,
      h: l.h,
    };
  };

  useEffect(() => {
    const wrap = wrapRef.current!;
    const canvas = canvasRef.current!;
    const ctx = canvas.getContext('2d')!;
    const l = L.current;

    const resize = () => {
      const r = wrap.getBoundingClientRect();
      l.dpr = window.devicePixelRatio || 1;
      l.w = Math.max(1, Math.floor(r.width));
      l.h = Math.max(1, Math.floor(r.height));
      canvas.width = Math.floor(l.w * l.dpr);
      canvas.height = Math.floor(l.h * l.dpr);
      canvas.style.width = `${l.w}px`;
      canvas.style.height = `${l.h}px`;
      viewport.h = l.h;
      viewport.w = l.w;
      l.left = r.left;
      l.mini = null;
      l.dirty = true;
      setSized((n) => n + 1);
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(wrap);
    chartWrap = wrap;
    sectionOpener = (m) => {
      const s = useEditor.getState();
      const g = geom(l, currentScroll(l), s.view.pxPerBeat);
      const y = g.beatToY(tempoOf(s.doc).measureStart(m));
      setPopover({ m, x: g.ox + GEO.bpmX + 4, y: Math.max(GEO.head + 4, Math.min(l.h - 190, y - 10)) });
    };
    const unsubs = [
      useEditor.subscribe(() => {
        l.dirty = true;
      }),
      useAssist.subscribe(() => {
        l.dirty = true;
      }),
      useSidecar.subscribe(() => {
        l.dirty = true;
      }),
      useInputSettings.subscribe(() => {
        l.dirty = true;
        l.mini = null;
      }),
      useFind.subscribe(() => {
        l.dirty = true;
      }),
      useBga.subscribe(() => {
        l.dirty = true;
      }),
      useCheck.subscribe(() => {
        l.dirty = true;
      }),
      useThumbs.subscribe(() => {
        l.dirty = true;
      }),
      usePhrase.subscribe(() => {
        l.dirty = true;
      }),
      useComplete.subscribe(() => {
        l.dirty = true;
      }),
      useMeasureGen.subscribe(() => {
        l.dirty = true;
      }),
      useDrums.subscribe(() => {
        l.dirty = true;
      }),
      useOffset.subscribe(() => {
        l.dirty = true;
      }),
      useFlam.subscribe(() => {
        if (l.hover?.pos) l.hover = { ...l.hover, flam: wantFlam(l.mod) };
        l.dirty = true;
      }),
      // 特殊ノーツの見せ方（列に分ける・重ねる）
      useSpecialView.subscribe(() => {
        l.dirty = true;
        l.mini = null;
      }),
      // 言語を切り替えたら、譜面に描いた文字も描き直す
      subscribeLang(() => {
        l.dirty = true;
        l.mini = null;
      }),
    ];
    // Ctrl（Mac は ⌘）を押す・離すだけでも、置く位置のプレビューを1打とフラムで切り替える
    const onModKey = (e: KeyboardEvent) => {
      const mod = flamModHeld(e);
      if (mod === l.mod) return;
      l.mod = mod;
      if (l.hover?.pos) {
        l.hover = { ...l.hover, flam: wantFlam(mod) };
        l.dirty = true;
      }
    };
    window.addEventListener('keydown', onModKey);
    window.addEventListener('keyup', onModKey);
    unsubs.push(() => {
      window.removeEventListener('keydown', onModKey);
      window.removeEventListener('keyup', onModKey);
    });

    const unsubVel = useVel.subscribe(() => {
      l.dirty = true;
      l.mini = null;
    });
    unsubs.push(unsubVel);
    unsubs.push(
      useFx.subscribe(() => {
        l.dirty = true;
      }),
    );

    let raf = 0;
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      const playing = engine.playing;
      if (!playing && l.followScroll !== null) {
        // 止めても表示は止めた所のまま（再生位置は ▶ に戻るが、聴いていた所をすぐ直せるように）
        setView({ scrollBeat: l.followScroll });
        l.followScroll = null;
      }
      autoScrollWhileDragging(l, now);
      stepFling(l, now);
      if (l.ring) l.dirty = true;
      if (!l.dirty && !playing) return;
      l.dirty = false;
      draw(ctx, l);
    };
    raf = requestAnimationFrame(loop);

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      // 右クリックのメニューは、譜面が動くと指していた所とずれるので閉じる
      closeCtxMenu();
      const s = useEditor.getState();
      const g = geom(l, s.view.scrollBeat, s.view.pxPerBeat);
      if (e.altKey) {
        // Alt+ホイール：選んだチップのベロシティ（Shift で1ずつ）。ベロシティのレーンの上なら、そのチップ
        const h = hitTest(l, g, e.offsetX, e.offsetY);
        const step = e.shiftKey ? 1 : 5;
        const dir = (e.deltaY || e.deltaX) < 0 ? 1 : -1;
        if (h?.kind === 'velChip' && !s.selection.includes(h.view.c.id)) {
          useEditor.setState({ selection: [h.view.c.id] });
        }
        nudgeSelection(dir * step);
        return;
      }
      if (e.ctrlKey || e.metaKey) {
        const beat = g.yToBeat(e.offsetY);
        zoom(Math.exp(-e.deltaY * 0.0022), beat, l.h - GEO.bottom - e.offsetY);
        dragFollowsView(l);
        return;
      }
      const dy = e.deltaMode === 1 ? e.deltaY * 32 : e.deltaMode === 2 ? e.deltaY * l.h : e.deltaY;
      const base = engine.playing && l.followScroll !== null ? l.followScroll : s.view.scrollBeat;
      l.followScroll = null;
      setView({ scrollBeat: Math.max(-2, base - dy / s.view.pxPerBeat), follow: false });
      // ドラッグ中なら、マウスの下に来た譜面の位置でドラッグを続ける（範囲選択の押した角は譜面に付いてくる）
      dragFollowsView(l);
    };
    canvas.addEventListener('wheel', onWheel, { passive: false });
    // 入力パッドのステップで ▶ が見えなくなったらスクロールする
    setPadViewport(visibleBeats);
    unsubs.push(
      useDevice.subscribe((cur, prev) => {
        // 列の幅が変わるもの（縦横・右の列を畳むか）も描き直す
        if (cur.tablet !== prev.tablet || cur.pen !== prev.pen || cur.portrait !== prev.portrait || cur.foldCols !== prev.foldCols) l.dirty = true;
      }),
    );
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      if (chartWrap === wrap) chartWrap = null;
      unsubs.forEach((u) => u());
      canvas.removeEventListener('wheel', onWheel);
      sectionOpener = null;
      setPadViewport(null);
      useChartLanesStore.setState({ lanes: null });
      window.clearTimeout(l.touch?.timer ?? 0);
      window.clearTimeout(l.penPress?.timer ?? 0);
      l.touch = null;
      l.penPress = null;
      l.fling = null;
    };
  }, []);

  const local = () => L.current;

  /** マウス（と「ペンで書く」のペン）で押した */
  const mouseDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const l = local();
    const s = useEditor.getState();
    const x = e.nativeEvent.offsetX;
    const y = e.nativeEvent.offsetY;
    const g = geom(l, currentScroll(l), s.view.pxPerBeat);
    const h = hitTest(l, g, x, y);
    setPopover(null);
    setHelp(null);
    showTip(null);
    if (e.button === 0) {
      l.down0 = l.down1;
      l.down1 = null;
    }
    // 右クリックのメニューを閉じるための押下は、譜面に効かせない（うっかりチップを置かないように）
    const dismissed = dismissedBy(e.timeStamp) || closeCtxMenu();
    if (dismissed && e.button === 0) return;
    if (!h) return;
    // 見出しのボタン
    if (h.kind === 'header' && e.button === 0 && headerButton(g, x, y)) return;
    // タブレット版の小節番号のボタン：小節のメニュー（✨ 生成が先頭）
    if (h.kind === 'measureBtn' && e.button === 0) {
      openCtxMenu({ kind: 'measure', m: h.m }, e.clientX, e.clientY, e.pointerType !== 'mouse');
      return;
    }
    if (h.kind === 'section') {
      setPopover({ m: h.m, x: g.ox + GEO.bpmX + 4, y: Math.max(GEO.head + 4, y - 10) });
      return;
    }
    // ✨：小節の生成（Shift で範囲を広げる）。右クリックは小節のメニュー（下の右ボタンの所）
    if (h.kind === 'genBtn' && e.button === 0) {
      openMeasureGen(h.m, { extend: e.shiftKey });
      return;
    }
    // 生成の案：点線をクリックで外す・戻す、消えるチップ（赤い ×）をクリックで残す
    {
      const gv = e.button === 0 && !e.ctrlKey && !e.metaKey ? genView() : null;
      const t = gv ? genTargetAt(g, h, x, y, gv) : null;
      if (t?.kind === 'note') {
        toggleGenNote(t.id);
        return;
      }
      if (t?.kind === 'keep') {
        toggleGenKeep(t.chipId);
        return;
      }
    }
    if (e.button !== 0 && e.button !== 2) return;
    (e.target as HTMLCanvasElement).setPointerCapture(e.pointerId);
    l.pointer = { x, y };
    armAutoScroll(x, y);
    if (e.button === 2) {
      // 右ボタン：動かさずに離したら、右クリックした物のメニュー（チップ・何もない所・小節番号・ループの帯・END）。
      // チップの上から押したままなぞると、なぞったチップを消す（以前の右ドラッグ）
      const beat = h.kind === 'miniLoop' || h.kind === 'mini' ? miniGeom(l).beatAt(y) : Math.max(0, g.yToBeat(y));
      l.drag = { type: 'rpress', x0: x, y0: y, cx: e.clientX, cy: e.clientY, hit: h, beat, shift: e.shiftKey };
      return;
    }
    if (h.kind === 'fx') {
      startFxDrag(l, g, h, x, y);
      return;
    }
    if (h.kind === 'vel' || h.kind === 'velChip') {
      if (e.button !== 0) return;
      const tool = useVel.getState().tool;
      if (tool === 'pencil') {
        const group = `vel-pencil-${Date.now()}`;
        l.drag = { type: 'velPencil', idx: h.idx, group, lastBeat: g.yToBeat(y) };
        pencilApply(l, g, h.idx, y, y, x, group);
        return;
      }
      if (tool === 'line') {
        const val = velFromX(x - g.ox, h.idx);
        l.drag = { type: 'velLine', idx: h.idx, b0: g.yToBeat(y), v0: val, y1: y, v1: val };
        return;
      }
      if (h.kind === 'velChip') {
        const id = h.view.c.id;
        const already = s.selection.includes(id);
        if (e.ctrlKey || e.metaKey) useEditor.setState({ selection: already ? s.selection.filter((i) => i !== id) : [...s.selection, id] });
        else if (e.shiftKey) useEditor.setState({ selection: already ? s.selection : [...s.selection, id] });
        else useEditor.setState({ selection: [id] });
        return;
      }
      const additive = e.ctrlKey || e.metaKey || e.shiftKey;
      l.drag = { type: 'rubber', rx0: x - g.ox, b0: g.yToBeat(y), x1: x, y1: y, additive, base: additive ? s.selection : [] };
      return;
    }
    if (h.kind === 'end') {
      // 曲の終わり（END）の札：ドラッグで動かす（Undo 1回で戻せるように、ドラッグ中の変更はまとめる）
      if (e.button !== 0) return;
      const eb = endBeatOf(s.doc);
      l.drag = { type: 'end', group: `song-end-${Date.now()}`, grab: eb === null ? 0 : g.yToBeat(y) - eb };
      return;
    }
    if (h.kind === 'mini') {
      l.drag = { type: 'mini' };
      scrollFromMini(l, y);
      return;
    }
    if (h.kind === 'loop' || h.kind === 'miniLoop') {
      const at = loopBandAt(l, g, h.kind, y);
      l.drag = { type: 'loop', ld: beginLoopDrag(at.beat, at.tol, at.tab), y0: y, where: h.kind === 'loop' ? 'chart' : 'mini' };
      return;
    }
    if (h.kind === 'audio' && !useAssist.getState().data && (useAssist.getState().status === 'nosource' || useAssist.getState().status === 'none')) {
      // 原曲がまだ無い：波形の列をクリックで読み込む
      pickBgmFile();
      return;
    }
    if (h.kind === 'gutter' || h.kind === 'header' || h.kind === 'audio') {
      const tempo = tempoOf(s.doc);
      const beat = Math.max(0, g.yToBeat(y));
      const p = snapToGrid(tempo, beat, s.view.div);
      const b = tempo.beatOf(p.m, p.f);
      if (e.shiftKey && h.kind === 'gutter') {
        // Shift+ドラッグでもループの範囲を作れる（以前の操作）
        l.drag = { type: 'loop', ld: { mode: 'new', origin: b, a0: b, b0: b, moved: false }, y0: y, where: 'chart' };
        return;
      }
      l.drag = { type: 'cursor' };
      setCursorBeat(b);
      return;
    }
    if (h.kind === 'chip') {
      const id = h.view.c.id;
      l.down1 = id;
      // 「ペンで書く」の選ぶ道具：タップで足す・外す（Ctrl+クリックと同じ）
      const toggle = e.ctrlKey || e.metaKey || l.penTool === 'select';
      const additive = toggle || e.shiftKey;
      const already = s.selection.includes(id);
      if (toggle) {
        useEditor.setState({ selection: already ? s.selection.filter((i) => i !== id) : [...s.selection, id] });
        if (already) return;
      } else if (!already) {
        useEditor.setState({ selection: additive ? [...s.selection, id] : [id] });
      }
      // 動かすと動かした先の音を鳴らす（マウスを動かしている間）。音の出力は押した操作の中で用意しておく（Safari。docs/safari.md）
      if (s.previewOnPlace && h.view.col >= 0) engine.ensure();
      const tempo = tempoOf(s.doc);
      l.drag = {
        type: 'move',
        anchor: h.view,
        anchorBeat: tempo.beatOfFrac(h.view.c.m, h.view.c.f),
        grab: g.yToBeat(y) - h.view.beat,
        x0: x,
        dBeat: null,
        dLane: 0,
        moved: false,
        clickedSelected: already && !additive,
        heard: null,
      };
      return;
    }
    if (h.kind === 'lane' || h.kind === 'sp' || h.kind === 'bgm' || h.kind === 'bpm' || h.kind === 'bga') {
      const beat = Math.max(0, g.yToBeat(y));
      const pos = snapToGrid(tempoOf(s.doc), beat, s.view.div);
      l.drag = {
        type: 'pending',
        x0: x,
        y0: y,
        // 範囲選択になったときの押した角（スクロールしても譜面のこの位置から）
        b0: g.yToBeat(y),
        lane: h.kind === 'lane' ? h.lane : -1,
        alt: e.shiftKey,
        pos,
        weak: e.altKey,
        bga: h.kind === 'bga',
        flam: h.kind === 'lane' && wantFlam(flamModHeld(e)),
        sp: h.kind === 'sp' ? h.sp : undefined,
      };
    }
  };

  const mouseMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const l = local();
    const s = useEditor.getState();
    const x = e.nativeEvent.offsetX;
    const y = e.nativeEvent.offsetY;
    l.pointer = { x, y };
    const g = geom(l, currentScroll(l), s.view.pxPerBeat);
    const d = l.drag;
    l.dirty = true;
    if (d) pointerMovedFromPress(x, y);
    if (!d) {
      const h = hitTest(l, g, x, y);
      if (h && h.kind === 'lane') {
        const pos = snapToGrid(tempoOf(s.doc), Math.max(0, g.yToBeat(y)), s.view.div);
        l.mod = flamModHeld(e);
        l.hover = { x, y, lane: h.lane, pos, alt: e.shiftKey, flam: wantFlam(l.mod) };
      } else if (h && h.kind === 'sp') {
        const pos = snapToGrid(tempoOf(s.doc), Math.max(0, g.yToBeat(y)), s.view.div);
        l.hover = { x, y, lane: -1, pos, alt: false, sp: h.sp };
      } else if (h && (h.kind === 'gutter' || h.kind === 'audio')) {
        const tempo = tempoOf(s.doc);
        const p = snapToGrid(tempo, Math.max(0, g.yToBeat(y)), s.view.div);
        l.hover = { x, y, lane: -1, pos: null, alt: false, start: tempo.beatOf(p.m, p.f) };
      } else if (h && h.kind === 'genBtn') {
        l.hover = { x, y, lane: -1, pos: null, alt: false, gen: h.m };
      } else {
        l.hover = h && h.kind !== 'mini' && h.kind !== 'miniLoop' && h.kind !== 'vel' && h.kind !== 'velChip' ? { x, y, lane: -1, pos: null, alt: false } : null;
      }
      showTip(tipFor(l, g, h, x, y));
      const tool = useVel.getState().tool;
      const gv = genView();
      const onGen = gv ? genTargetAt(g, h, x, y, gv) : null;
      if (onGen && l.hover) l.hover = { ...l.hover, pos: null };
      if (h?.kind === 'fx') l.hover = null;
      const cur = onGen || h?.kind === 'genBtn'
        ? 'pointer'
        : h?.kind === 'fx'
          ? h.point !== null
            ? 'grab'
            : 'crosshair'
        : h?.kind === 'vel' || h?.kind === 'velChip'
          ? tool === 'pencil' || tool === 'line'
            ? 'crosshair'
            : h.kind === 'velChip'
              ? 'pointer'
              : 'default'
          : h?.kind === 'chip'
          ? 'grab'
          : h?.kind === 'end'
          ? 'ns-resize'
          : h?.kind === 'section'
            ? 'pointer'
            : h?.kind === 'loop' || h?.kind === 'miniLoop'
              ? loopCursor(l, g, h.kind, y)
              : h?.kind === 'gutter' || h?.kind === 'audio'
                ? 'pointer'
                : h?.kind === 'mini'
                  ? 'ns-resize'
                  : h?.kind === 'header' && (x - g.ox >= GEO.hitsX || spHeaderAt(g, x) !== null)
                    ? 'pointer'
                    : 'default';
      canvasRef.current!.style.cursor = cur;
      return;
    }
    if (d.type === 'fxPoint') {
      moveFxDrag(d, g, x, y, e.shiftKey);
      canvasRef.current!.style.cursor = 'grabbing';
      return;
    }
    if (d.type === 'pending') {
      if (Math.hypot(x - d.x0, y - d.y0) > 4) {
        const additive = e.ctrlKey || e.metaKey || e.shiftKey;
        // 押した所から（その間にスクロールしていても、押した譜面の位置から）
        l.drag = { type: 'rubber', rx0: d.x0 - g.ox, b0: d.b0, x1: x, y1: y, additive, base: additive ? s.selection : [] };
      }
      return;
    }
    if (d.type === 'rubber') {
      d.x1 = x;
      d.y1 = y;
      return;
    }
    if (d.type === 'velPencil') {
      pencilApply(l, g, d.idx, g.beatToY(d.lastBeat), y, x, d.group);
      d.lastBeat = g.yToBeat(y);
      return;
    }
    if (d.type === 'velLine') {
      d.y1 = y;
      d.v1 = velFromX(x - g.ox, d.idx);
      return;
    }
    if (d.type === 'rpress') {
      if (Math.hypot(x - d.x0, y - d.y0) <= 5) return;
      // 動かした：チップ・レーンの上から押していれば、なぞったチップを消す。それ以外はメニューを出さずに終わる
      const k = d.hit.kind;
      if (k === 'chip' || k === 'lane' || k === 'sp' || k === 'bgm' || k === 'bpm' || k === 'bga') {
        const ids = new Set<number>();
        if (d.hit.kind === 'chip') ids.add(d.hit.view.c.id);
        const h = hitTest(l, g, x, y);
        if (h?.kind === 'chip') ids.add(h.view.c.id);
        l.drag = { type: 'erase', ids };
        canvasRef.current!.style.cursor = 'crosshair';
      } else {
        l.drag = null;
      }
      return;
    }
    if (d.type === 'erase') {
      const h = hitTest(l, g, x, y);
      if (h?.kind === 'chip') d.ids.add(h.view.c.id);
      return;
    }
    if (d.type === 'cursor') {
      const tempo = tempoOf(s.doc);
      const p = snapToGrid(tempo, Math.max(0, g.yToBeat(y)), s.view.div);
      setCursorBeat(tempo.beatOf(p.m, p.f));
      return;
    }
    if (d.type === 'loop') {
      const beat = d.where === 'chart' ? Math.max(0, g.yToBeat(y)) : miniGeom(l).beatAt(y);
      dragLoop(d.ld, beat, LOOP_DIV, Math.abs(y - d.y0) > 3);
      return;
    }
    if (d.type === 'mini') {
      scrollFromMini(l, y);
      return;
    }
    if (d.type === 'end') {
      dragSongEnd(Math.max(0, g.yToBeat(y) - d.grab), d.group);
      showTip(endTip(x, y, true));
      return;
    }
    if (d.type === 'move') {
      moveTo(d, g, x, y);
      hearMove(d);
      canvasRef.current!.style.cursor = 'grabbing';
    }
  };

  const mouseUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const l = local();
    const d = l.drag;
    l.drag = null;
    l.dirty = true;
    if (!d) return;
    const s = useEditor.getState();
    if (d.type === 'fxPoint') {
      endFxDrag(d);
      return;
    }
    if (d.type === 'pending') {
      // 「ペンで書く」：選ぶ道具なら何もない所のタップで選択を外す、置く道具なら置く（選ばない）
      if (l.penTool === 'select') {
        if (s.selection.length) useEditor.setState({ selection: [] });
        return;
      }
      if (l.penTool === 'place' && d.sp !== undefined) {
        placeSpByTouch(d.sp, d.pos, { pen: true });
        return;
      }
      if (l.penTool === 'place' && d.lane >= 0) {
        placeByTouch(d.lane, d.alt, d.pos, { pen: true, flam: d.flam });
        return;
      }
      if (d.sp !== undefined) placeSpecial(d.sp, d.pos, { vel: d.weak ? weakVel() : undefined, select: true, preview: s.previewOnPlace });
      // シンバルのレーンの Shift＋クリックは、チョーク（握って止める所）を置く・消す
      else if (d.lane >= 0 && d.alt && canChoke(d.lane)) toggleChoke(d.lane, d.pos);
      else if (d.lane >= 0 && d.flam) placeFlam(d.lane, d.alt, d.pos, { vel: d.weak ? weakVel() : undefined });
      else if (d.lane >= 0) placeChip(d.lane, d.alt, d.pos, d.weak ? weakVel() : undefined);
      else if (d.bga) placeBga(d.pos);
      else useEditor.setState({ selection: [] });
      return;
    }
    if (d.type === 'velPencil') return;
    if (d.type === 'velLine') {
      const g = geom(l, currentScroll(l), s.view.pxPerBeat);
      const lane = useVel.getState().lanes[d.idx];
      const bA = d.b0;
      const bB = g.yToBeat(d.y1);
      const lo = Math.min(bA, bB);
      const hi = Math.max(bA, bB);
      const span = hi - lo;
      const views = viewsInRange(chipViews(s.doc), lo - 1e-6, hi + 1e-6).filter((v) => v.col === lane && v.kind === 'normal');
      if (views.length === 0) return;
      const at = new Map(views.map((v) => [v.c.id, v.beat]));
      applyVel(
        tr(`直線でベロシティを変える（${d.v0}→${d.v1}）`, `Change velocity along a line (${d.v0}→${d.v1})`),
        [...at.keys()],
        (_cur, c) => {
          if (span < 1e-6) return d.v1;
          const t = ((at.get(c.id) ?? lo) - bA) / (bB - bA);
          return d.v0 + (d.v1 - d.v0) * Math.max(0, Math.min(1, t));
        },
      );
      return;
    }
    if (d.type === 'rubber') {
      const g = geom(l, currentScroll(l), s.view.pxPerBeat);
      useEditor.setState({ selection: rubberSelection(l, g, d) });
      return;
    }
    if (d.type === 'erase') {
      deleteChips([...d.ids]);
      canvasRef.current!.style.cursor = 'default';
      return;
    }
    if (d.type === 'rpress') {
      openMenuFor(d);
      return;
    }
    if (d.type === 'cursor') {
      if (engine.playing) void playFrom(s.cursorBeat);
      return;
    }
    if (d.type === 'loop') {
      endLoopDrag(d.ld);
      return;
    }
    if (d.type === 'end') {
      showTip(null);
      return;
    }
    if (d.type === 'move') {
      if (d.moved && d.dBeat) {
        moveSelection(d.dBeat, d.dLane);
      } else if (d.clickedSelected && !(e.ctrlKey || e.metaKey)) {
        useEditor.setState({ selection: [d.anchor.c.id] });
      }
      canvasRef.current!.style.cursor = 'grab';
    }
  };

  /** 右ボタンを動かさずに離した（指・ペンなら長押し）：右クリックした物のメニューを出す */
  const openMenuFor = (d: Extract<Drag, { type: 'rpress' }>, touch = false) => {
    const s = useEditor.getState();
    const h = d.hit;
    const tempo = tempoOf(s.doc);
    const open = (t: Parameters<typeof openCtxMenu>[0]) => openCtxMenu(t, d.cx, d.cy, touch);
    switch (h.kind) {
      case 'fx':
        if (h.curveId && h.point !== null) selectPoint(h.curveId, h.point);
        open({ kind: 'fx', curveId: h.curveId ?? useFx.getState().curveId, point: h.point });
        return;
      case 'chip':
      case 'velChip': {
        // 選んでいるチップなら選んでいるもの全部、そうでなければそのチップだけを選んで
        const id = h.view.c.id;
        const ids = s.selection.includes(id) ? [...s.selection] : [id];
        if (!s.selection.includes(id)) useEditor.setState({ selection: ids });
        open({ kind: 'chips', ids, anchor: id });
        return;
      }
      case 'lane':
      case 'sp':
      case 'bgm':
      case 'bpm':
      case 'bga':
      case 'audio': {
        const pos = snapToGrid(tempo, d.beat, s.view.div);
        open({
          kind: 'space',
          pos,
          beat: tempo.beatOf(pos.m, pos.f),
          col: h.kind,
          lane: h.kind === 'lane' ? h.lane : undefined,
          alt: h.kind === 'lane' && d.shift,
          sp: h.kind === 'sp' ? h.sp : undefined,
        });
        return;
      }
      case 'gutter':
        open({ kind: 'measure', m: tempo.locate(d.beat).m });
        return;
      case 'genBtn':
      case 'measureBtn':
        open({ kind: 'measure', m: h.m });
        return;
      case 'loop':
      case 'miniLoop':
        open({ kind: 'loop', beat: d.beat });
        return;
      case 'end':
        showTip(null);
        open({ kind: 'end' });
        return;
    }
  };

  const onDoubleClick = async (e: React.MouseEvent<HTMLCanvasElement>) => {
    const l = local();
    // タブレット版の指・ペンはダブルタップを自前で見る（置いたばかりのチップを消さないように）
    if (useDevice.getState().tablet && l.lastType !== 'mouse') return;
    const s = useEditor.getState();
    const x = e.nativeEvent.offsetX;
    const y = e.nativeEvent.offsetY;
    const g = geom(l, currentScroll(l), s.view.pxPerBeat);
    const h = hitTest(l, g, x, y);
    if (h?.kind === 'chip') {
      // チップのダブルクリック：消す（BPM 変化は値を変える）。1回目のクリックで置いたばかりのチップは消さない
      const id = h.view.c.id;
      if (e.ctrlKey || e.metaKey || e.shiftKey || l.down0 !== id || l.down1 !== id) return;
      const gv = genView();
      if (gv && genTargetAt(g, h, x, y, gv)) return;
      const c = h.view.c;
      if (c.ch === CH.BPM || c.ch === CH.BPM_EX) {
        await editBpmAt({ m: c.m, f: c.f });
        return;
      }
      deleteChips([id]);
      l.down0 = l.down1 = null;
      return;
    }
    if (h?.kind === 'end') {
      // END の札のダブルクリック：決めた終わりをやめて、原曲の鳴り終わりに合わせる
      showTip(null);
      resetSongEnd();
      return;
    }
    if (h?.kind === 'gutter') {
      // 小節番号のダブルクリック：その小節からセクションを始める（カーソルと同じく吸着した位置の小節）
      const { m } = snapToGrid(tempoOf(s.doc), Math.max(0, g.yToBeat(y)), s.view.div);
      setPopover({ m, x: g.ox + GEO.bpmX + 4, y: Math.max(GEO.head + 4, y - 10) });
      return;
    }
    if (h?.kind === 'audio') {
      // 波形のダブルクリック：そこから再生
      const tempo = tempoOf(s.doc);
      const p = snapToGrid(tempo, Math.max(0, g.yToBeat(y)), s.view.div);
      void playFrom(tempo.beatOf(p.m, p.f));
      return;
    }
    if (h?.kind !== 'bpm') return;
    await editBpmAt(snapToGrid(tempoOf(s.doc), Math.max(0, g.yToBeat(y)), s.view.div));
  };

  /** 見出しのボタン（原曲の打点の説明・波形とスペクトルの切り替え・帯域だけ聴く）。押したら true */
  const headerButton = (g: Geom, x: number, y: number): boolean => {
    // 特殊ノーツの列の見出し：種類の設定（行き先・音・キー・MIDI）
    const spi = spHeaderAt(g, x);
    if (spi !== null) {
      const r = canvasRef.current!.getBoundingClientRect();
      openKindSettings(spKinds[spi].id, r.left + g.ox + GEO.spX + spi * GEO.spW, r.top + GEO.head + 4);
      return true;
    }
    const a = useAssist.getState();
    if (!audioColsShown()) return false;
    const rx = x - g.ox;
    if (rx >= GEO.hitsX && rx < GEO.hitsX + GEO.hitsW) {
      setHelp({ x: g.ox + GEO.hitsX, y: GEO.head + 4 });
      return true;
    }
    if (rx >= GEO.waveX && rx < GEO.waveX + waveColW()) {
      // エフェクトの編集のあいだは、スペクトルのまま（見出しは目盛り）
      if (useFx.getState().open) return true;
      // スペクトルの帯域の見出し：その帯域だけ聴く（もう一度で全体）
      const z = a.waveMode === 'spec' && y >= SPEC_ZONE_Y ? specZoneAt(rx - GEO.waveX) : null;
      if (z) {
        setBandFilter(a.bandFilter === z.listen ? 'all' : z.listen);
        return true;
      }
      setWaveMode(a.waveMode === 'wave' ? 'spec' : 'wave');
      return true;
    }
    return false;
  };

  // ---- 指・ペンの操作（タブレット版） ---------------------------------------------------
  // マウスはこれまでどおり。指は「タップで置く・長押しでメニュー・2本指でスクロールとピンチ・2本指タップで元に戻す」。
  // 「ペンで書く」のペンはマウスと同じ扱い（道具で置く・選ぶを分け、長押しでメニュー）

  const onPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const l = local();
    l.lastType = e.pointerType;
    if (e.pointerType === 'mouse' || !useDevice.getState().tablet) {
      l.penTool = null;
      mouseDown(e);
      return;
    }
    if (e.pointerType === 'pen' && !l.touch) {
      if (penUsed()) {
        toast(
          tr('ペンで書くモードにしました。ペンで置く・選ぶ、指はスクロールとピンチだけです', 'Pen mode is on: the pen places and selects, fingers only scroll and pinch'),
          'info',
          6000,
          {
            label: tr('やめる', 'Turn off'),
            run: () => {
              // またペンを使っても勝手にオンにしない（設定の「タッチ操作」でオンに戻せる）
              setTouchPrefs({ penAuto: false });
              setPenMode(false);
            },
          },
        );
      }
      if (useDevice.getState().pen) {
        penDown(e);
        return;
      }
    }
    touchDown(e);
  };

  const onPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const l = local();
    if (l.touch?.pts.has(e.pointerId)) {
      touchMove(e);
      return;
    }
    if (e.pointerType === 'touch' && useDevice.getState().tablet) return;
    const pp = l.penPress;
    if (pp && pp.id === e.pointerId) {
      if (!pp.moved && Math.hypot(e.nativeEvent.offsetX - pp.x0, e.nativeEvent.offsetY - pp.y0) > 6) {
        pp.moved = true;
        window.clearTimeout(pp.timer);
        l.ring = null;
      }
      if (pp.menu) return;
    }
    mouseMove(e);
  };

  const onPointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const l = local();
    if (l.touch?.pts.has(e.pointerId)) {
      touchUp(e, false);
      return;
    }
    if (e.pointerType === 'touch' && useDevice.getState().tablet) return;
    const pp = l.penPress;
    if (pp && pp.id === e.pointerId) {
      window.clearTimeout(pp.timer);
      l.penPress = null;
      l.ring = null;
      if (!pp.menu) mouseUp(e);
      l.penTool = null;
      if (!pp.moved && !pp.menu) penTapped(pp, e.timeStamp);
      return;
    }
    mouseUp(e);
  };

  const onPointerCancel = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const l = local();
    if (l.touch?.pts.has(e.pointerId)) {
      touchUp(e, true);
      return;
    }
    if (l.penPress?.id === e.pointerId) {
      window.clearTimeout(l.penPress.timer);
      l.penPress = null;
      l.penTool = null;
      l.ring = null;
    }
    l.drag = null;
    l.dirty = true;
  };

  /** 「ペンで書く」のペンで押した：マウスと同じ（道具で置く・選ぶを分ける）。動かさずに長押しでメニュー */
  const penDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const l = local();
    stopFling(l);
    followOff(l);
    const x = e.nativeEvent.offsetX;
    const y = e.nativeEvent.offsetY;
    const s = useEditor.getState();
    const g = geom(l, currentScroll(l), s.view.pxPerBeat);
    const h = hitTest(l, g, x, y);
    l.penTool = useDevice.getState().tool;
    const ms = useDevice.getState().longPressMs;
    const pp: PenPress = {
      id: e.pointerId,
      x0: x,
      y0: y,
      cx: e.clientX,
      cy: e.clientY,
      moved: false,
      hit: h,
      beat: h && (h.kind === 'miniLoop' || h.kind === 'mini') ? miniGeom(l).beatAt(y) : Math.max(0, g.yToBeat(y)),
      timer: 0,
      menu: false,
    };
    l.penPress = pp;
    mouseDown(e);
    if (h && h.kind !== 'header' && h.kind !== 'section' && h.kind !== 'mini' && h.kind !== 'gutter' && h.kind !== 'vel' && h.kind !== 'velChip') {
      l.ring = { x, y, t0: performance.now(), ms };
      pp.timer = window.setTimeout(() => {
        if (l.penPress !== pp || pp.moved) return;
        pp.menu = true;
        l.ring = null;
        l.drag = null;
        l.hover = null;
        openMenuFor({ type: 'rpress', x0: pp.x0, y0: pp.y0, cx: pp.cx, cy: pp.cy, hit: h, beat: pp.beat, shift: false }, true);
      }, ms);
    }
  };

  /** ペンで動かさずに離した：同じチップを続けて叩いたら消す */
  const penTapped = (pp: PenPress, now: number) => {
    const l = local();
    const h = pp.hit;
    if (h?.kind === 'chip') {
      if (isDoubleTap(l, now, pp.x0, pp.y0, h.view.c.id)) {
        void deleteByTap(h.view);
        return;
      }
      l.lastTap = { t: now, x: pp.x0, y: pp.y0, id: h.view.c.id };
      return;
    }
    l.lastTap = { t: now, x: pp.x0, y: pp.y0, id: null };
  };

  const touchDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const l = local();
    const x = e.nativeEvent.offsetX;
    const y = e.nativeEvent.offsetY;
    e.currentTarget.setPointerCapture(e.pointerId);
    const stopper = l.fling !== null;
    stopFling(l);
    const pt: TouchPt = { x, y, x0: x, y0: y, cx: e.clientX, cy: e.clientY };
    const cur = l.touch;
    if (cur) {
      // 2本目・3本目の指：スクロールとピンチ（1本指でしていたことはやめる）
      cur.pts.set(e.pointerId, pt);
      cur.max = Math.max(cur.max, cur.pts.size);
      if (cur.mode !== 'multi') cur.tapOk = cur.mode === 'wait' && e.timeStamp - cur.t0 < 250;
      cancelPress(l, cur);
      window.clearTimeout(cur.aimTimer);
      if (cur.mode === 'menu') closeCtxMenu();
      if (cur.mode === 'drag' || cur.mode === 'mouse' || cur.mode === 'aim') l.drag = null;
      if (cur.mode === 'aim') setAim(null);
      cur.mode = 'multi';
      l.hover = null;
      l.pressM = undefined;
      anchorMulti(l, cur);
      return;
    }
    setPopover(null);
    setHelp(null);
    showTip(null);
    followOff(l);
    // メニューを閉じるための押下は、譜面に効かせない（うっかりチップを置かないように）
    const dismissed = dismissedBy(e.timeStamp) || closeCtxMenu();
    const s = useEditor.getState();
    const dev = useDevice.getState();
    const g = geom(l, currentScroll(l), s.view.pxPerBeat);
    const h = hitTest(l, g, x, y);
    const t: TouchG = {
      pts: new Map([[e.pointerId, pt]]),
      max: 1,
      mode: dismissed ? 'done' : 'wait',
      bubble: false,
      aimTimer: 0,
      t0: e.timeStamp,
      hit: h,
      b0: g.yToBeat(y),
      menuBeat: h && (h.kind === 'miniLoop' || h.kind === 'mini') ? miniGeom(l).beatAt(y) : Math.max(0, g.yToBeat(y)),
      fingerOnly: dev.pen,
      timer: 0,
      moved: false,
      tapOk: false,
      lastY: y,
      lastT: e.timeStamp,
      vy: 0,
      d0: 0,
      px0: s.view.pxPerBeat,
      pinchBeat: 0,
      zooming: false,
      stopper,
    };
    l.touch = t;
    l.pointer = { x, y };
    if (dismissed || !h) return;
    const body = isChartBody(h);
    switch (h.kind) {
      case 'gutter': {
        // ▶ をここへ（なぞれば付いてくる）
        const tempo = tempoOf(s.doc);
        const p = snapToGrid(tempo, Math.max(0, t.b0), s.view.div);
        setCursorBeat(tempo.beatOf(p.m, p.f));
        l.drag = { type: 'cursor' };
        t.mode = 'drag';
        return;
      }
      case 'mini':
        l.drag = { type: 'mini' };
        scrollFromMini(l, y);
        t.mode = 'drag';
        return;
      case 'loop':
      case 'miniLoop': {
        // A・B のつまみはすぐ動かす。帯のほかの所は、なぞればスクロール・長押しでループのメニュー
        const at = loopBandAt(l, g, h.kind, y);
        const grab = loopGrab(at.beat, at.tol, at.tab);
        if (grab === 'a' || grab === 'b' || grab === 'mark') {
          l.drag = { type: 'loop', ld: beginLoopDrag(at.beat, at.tol, at.tab), y0: y, where: h.kind === 'loop' ? 'chart' : 'mini' };
          armAutoScroll(x, y);
          t.mode = 'drag';
          return;
        }
        break;
      }
      case 'vel':
      case 'velChip':
        // ベロシティのレーンはマウスと同じ（鉛筆・直線・選ぶ）
        mouseDown(e);
        t.mode = 'mouse';
        return;
      case 'fx':
        if (h.point !== null && !t.fingerOnly) {
          // エフェクトの点：すぐ掴む（なぞれば動かす）。動かさずに長押しで点のメニュー（消す・形）
          startFxDrag(l, g, h, x, y);
          t.mode = 'mouse';
          l.ring = { x, y, t0: performance.now(), ms: dev.longPressMs };
          t.timer = window.setTimeout(() => {
            const d = l.drag;
            l.ring = null;
            l.dirty = true;
            if (l.touch !== t || !d || d.type !== 'fxPoint' || d.moved) return;
            l.drag = null;
            cancelLive();
            t.mode = 'menu';
            openMenuFor({ type: 'rpress', x0: x, y0: y, cx: pt.cx, cy: pt.cy, hit: h, beat: t.menuBeat, shift: false }, true);
          }, dev.longPressMs);
          return;
        }
        // 何もない所：タップで点を足す・なぞればスクロール・長押しでメニュー（カーブを足す）
        break;
      case 'measureBtn':
        l.pressM = h.m;
        l.dirty = true;
        break;
      case 'lane':
        if (!t.fingerOnly && dev.tool === 'place') {
          if (phoneGeo && dev.placeMode === 'bubble') {
            // スマホ：少し置いたら吹き出しを出す（その前になぞればスクロール）
            t.bubble = !stopper;
            if (t.bubble) t.aimTimer = window.setTimeout(() => startAim(t), AIM_MS);
            break;
          }
          // 置く位置を先に見せる
          const pos = snapToGrid(tempoOf(s.doc), Math.max(0, t.b0), s.view.div);
          l.hover = { x, y, lane: h.lane, pos, alt: false, flam: wantFlam(false) };
          l.dirty = true;
        }
        break;
      case 'sp':
        if (!t.fingerOnly && dev.tool === 'place') {
          // 置く位置を先に見せる（特殊ノーツの列は吹き出しを使わない）
          const pos = snapToGrid(tempoOf(s.doc), Math.max(0, t.b0), s.view.div);
          l.hover = { x, y, lane: -1, pos, alt: false, sp: h.sp };
          l.dirty = true;
        }
        break;
      case 'chip':
        // スマホ：チップから少し置いて動かしたら、吹き出しで置く所を狙う（動かさなければ長押しでメニュー）
        if (phoneGeo && dev.placeMode === 'bubble' && !t.fingerOnly && dev.tool === 'place' && h.view.col >= 0) t.bubble = !stopper;
        break;
    }
    // 長押しでメニュー（指の周りの輪が閉じたら出す）。スマホの吹き出しのときの何もない所は、少し長く待ってから輪を出す
    if ((body && t.fingerOnly) || h.kind === 'header' || h.kind === 'section') return;
    const extra = t.bubble && h.kind === 'lane' ? AIM_HOLD_EXTRA : 0;
    l.ring = { x, y, t0: performance.now() + extra, ms: dev.longPressMs };
    t.timer = window.setTimeout(() => longPress(t), dev.longPressMs + extra);
  };

  /** スマホ：指の位置で、置く所（レーンとグリッドに吸着）と吹き出しの中身を決め直す */
  const aimAt = (x: number, y: number) => {
    const l = local();
    const s = useEditor.getState();
    const g = geom(l, currentScroll(l), s.view.pxPerBeat);
    const tempo = tempoOf(s.doc);
    const t = aimTarget(l, g, x, y);
    const pos = snapToGrid(tempo, Math.max(0, g.yToBeat(y)), s.view.div);
    l.hover = t.kind === 'place' ? { x, y, lane: t.lane, pos, alt: false, flam: wantFlam(false) } : null;
    l.dirty = true;
    const lane = t.kind === 'chip' ? t.view.col : t.lane;
    const at = t.kind === 'chip' ? t.view.beat : tempo.beatOf(pos.m, pos.f);
    const next: AimInfo = {
      x,
      y,
      lane,
      alt: t.kind === 'chip' ? t.view.alt : false,
      pos: formatPosition(tempo, at),
      grid: gridLabel(s.view.div),
      mode: t.kind,
      w: l.w,
      head: GEO.head,
    };
    setAim((cur) =>
      cur && cur.x === next.x && cur.y === next.y && cur.lane === next.lane && cur.pos === next.pos && cur.mode === next.mode && cur.alt === next.alt && cur.grid === next.grid ? cur : next,
    );
  };

  /** スマホ：吹き出しを出して狙い始める（動かさずに置いていたとき・少し置いてから動かしたとき） */
  const startAim = (t: TouchG) => {
    const l = local();
    if (l.touch !== t || t.mode !== 'wait' || t.pts.size !== 1) return;
    const p = [...t.pts.values()][0];
    t.mode = 'aim';
    l.drag = { type: 'aim' };
    l.pressM = undefined;
    armAutoScroll(p.x0, p.y0);
    aimFollower = aimAt;
    aimAt(p.x, p.y);
  };

  /** スマホ：狙っていた指を離した。譜面の外ならやめる、チップの上なら選んで鳴らす、ほかは置く */
  const finishAim = (t: TouchG, p: TouchPt, now: number) => {
    const l = local();
    l.drag = null;
    const s = useEditor.getState();
    const g = geom(l, currentScroll(l), s.view.pxPerBeat);
    const at = aimTarget(l, g, p.x, p.y);
    if (at.kind === 'out') return;
    if (at.kind === 'chip') {
      touchTap({ ...t, hit: { kind: 'chip', view: at.view }, b0: at.view.beat, stopper: false }, { ...p, x0: p.x, y0: p.y }, now);
      return;
    }
    l.lastTap = { t: now, x: p.x, y: p.y, id: null };
    placeByTouch(at.lane, false, snapToGrid(tempoOf(s.doc), Math.max(0, g.yToBeat(p.y)), s.view.div), {});
  };

  /** 長押し：押した物のメニューを出す（指を離さずに動かせば、チップは動かす・何もない所は範囲選択・END はドラッグ） */
  const longPress = (t: TouchG) => {
    const l = local();
    l.ring = null;
    l.dirty = true;
    if (l.touch !== t || (t.mode !== 'wait' && t.mode !== 'aim') || t.pts.size !== 1 || !t.hit) return;
    const p = [...t.pts.values()][0];
    // スマホ：吹き出しで狙っていても、動かさずに長く押していればメニュー
    if (t.mode === 'aim') {
      l.drag = null;
      setAim(null);
    }
    window.clearTimeout(t.aimTimer);
    t.mode = 'menu';
    l.hover = null;
    l.pressM = undefined;
    openMenuFor({ type: 'rpress', x0: p.x0, y0: p.y0, cx: p.cx, cy: p.cy, hit: t.hit, beat: t.menuBeat, shift: false }, true);
  };

  const touchMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const l = local();
    const t = l.touch!;
    const p = t.pts.get(e.pointerId)!;
    const x = e.nativeEvent.offsetX;
    const y = e.nativeEvent.offsetY;
    p.x = x;
    p.y = y;
    p.cx = e.clientX;
    p.cy = e.clientY;
    const far = Math.hypot(x - p.x0, y - p.y0) > TOUCH_SLOP;
    if (far) t.moved = true;
    if (t.mode !== 'multi') l.pointer = { x, y };
    switch (t.mode) {
      case 'wait': {
        if (!far) return;
        cancelPress(l, t);
        window.clearTimeout(t.aimTimer);
        l.hover = null;
        l.pressM = undefined;
        // スマホの吹き出し：触れてすぐ（0.12 秒以内）なぞったらスクロール、少し置いてから動かしたら置く所を狙う
        if (t.bubble && e.timeStamp - t.t0 >= AIM_MS) {
          startAim(t);
          pointerMovedFromPress(x, y);
          aimAt(x, y);
          return;
        }
        const h = t.hit;
        const dev = useDevice.getState();
        // 選ぶ道具（「置く」でも設定で範囲選択にしていれば）：なぞって範囲を選ぶ
        if (h && (h.kind === 'lane' || h.kind === 'sp' || h.kind === 'chip') && !t.fingerOnly && (dev.tool === 'select' || dev.oneFinger === 'select')) {
          const s = useEditor.getState();
          const g = geom(l, currentScroll(l), s.view.pxPerBeat);
          l.drag = { type: 'rubber', rx0: p.x0 - g.ox, b0: t.b0, x1: x, y1: y, additive: false, base: [] };
          armAutoScroll(p.x0, p.y0);
          t.mode = 'drag';
          l.dirty = true;
          return;
        }
        t.mode = 'scroll';
        t.lastY = p.y0;
        t.lastT = e.timeStamp;
        t.vy = 0;
        scrollStep(l, t, y, e.timeStamp);
        return;
      }
      case 'scroll':
        scrollStep(l, t, y, e.timeStamp);
        return;
      case 'aim':
        // 動かしたら長押しのメニューは出さない
        if (far) cancelPress(l, t);
        pointerMovedFromPress(x, y);
        aimAt(x, y);
        return;
      case 'menu':
        // スマホは指で引きずらない（動かすのは選択バーの矢印）。メニューはそのまま
        if (!far || phoneGeo) return;
        closeCtxMenu();
        startHoldDrag(t, p, x, y);
        return;
      case 'drag':
      case 'mouse':
        // エフェクトの点を動かしたら長押しのメニューは出さない
        if (far && t.timer) cancelPress(l, t);
        mouseMove(e);
        return;
      case 'multi':
        multiMove(l, t, e.timeStamp);
        return;
    }
  };

  /** 長押しのまま動かした：チップなら動かす、何もない所なら範囲選択、END ならドラッグ */
  const startHoldDrag = (t: TouchG, p: TouchPt, x: number, y: number) => {
    const l = local();
    const h = t.hit;
    const s = useEditor.getState();
    const g = geom(l, currentScroll(l), s.view.pxPerBeat);
    armAutoScroll(p.x0, p.y0);
    if (h?.kind === 'chip') {
      const id = h.view.c.id;
      if (!s.selection.includes(id)) useEditor.setState({ selection: [id] });
      const tempo = tempoOf(s.doc);
      const d: Extract<Drag, { type: 'move' }> = {
        type: 'move',
        anchor: h.view,
        anchorBeat: tempo.beatOfFrac(h.view.c.m, h.view.c.f),
        grab: t.b0 - h.view.beat,
        x0: p.x0,
        dBeat: null,
        dLane: 0,
        moved: false,
        clickedSelected: false,
        heard: null,
      };
      l.drag = d;
      moveTo(d, g, x, y);
      hearMove(d);
      t.mode = 'drag';
      l.dirty = true;
      return;
    }
    if (h && (h.kind === 'lane' || h.kind === 'sp' || h.kind === 'bpm' || h.kind === 'bgm' || h.kind === 'bga')) {
      l.drag = { type: 'rubber', rx0: p.x0 - g.ox, b0: t.b0, x1: x, y1: y, additive: false, base: [] };
      t.mode = 'drag';
      l.dirty = true;
      return;
    }
    if (h?.kind === 'end') {
      const eb = endBeatOf(s.doc);
      l.drag = { type: 'end', group: `song-end-${Date.now()}`, grab: eb === null ? 0 : t.b0 - eb };
      t.mode = 'drag';
      return;
    }
    t.mode = 'done';
  };

  const touchUp = (e: React.PointerEvent<HTMLCanvasElement>, cancel: boolean) => {
    const l = local();
    const t = l.touch!;
    const p = t.pts.get(e.pointerId);
    t.pts.delete(e.pointerId);
    if (t.pts.size > 0) {
      // 指が減った：残りの指でスクロール・ピンチを続ける
      if (t.mode === 'multi') anchorMulti(l, t);
      return;
    }
    l.touch = null;
    cancelPress(l, t);
    window.clearTimeout(t.aimTimer);
    l.hover = null;
    l.pressM = undefined;
    l.dirty = true;
    if (t.mode === 'aim') {
      setAim(null);
      aimFollower = null;
    }
    if (cancel) {
      if (t.mode === 'drag' || t.mode === 'mouse' || t.mode === 'aim') l.drag = null;
      return;
    }
    const now = e.timeStamp;
    switch (t.mode) {
      case 'wait':
        if (p && !t.stopper) touchTap(t, p, now);
        return;
      case 'aim':
        if (p) finishAim(t, p, now);
        else l.drag = null;
        return;
      case 'scroll':
        startFling(l, t, now);
        return;
      case 'drag':
      case 'mouse':
        mouseUp(e);
        return;
      case 'multi':
        if (t.tapOk && !t.moved && now - t.t0 < 450 && useDevice.getState().tapUndo) {
          touchUndo(t.max >= 3);
          return;
        }
        if (!t.zooming) startFling(l, t, now);
        return;
    }
  };

  /** 指で動かさずに離した */
  const touchTap = (t: TouchG, p: TouchPt, now: number) => {
    const l = local();
    const h = t.hit;
    if (!h) {
      l.lastTap = null;
      return;
    }
    // 「ペンで書く」の指は、譜面の中では何もしない（手のひらで置かない）
    if (t.fingerOnly && isChartBody(h)) return;
    const x = p.x0;
    const y = p.y0;
    const s = useEditor.getState();
    const dev = useDevice.getState();
    const g = geom(l, currentScroll(l), s.view.pxPerBeat);
    // 生成の案：点線を外す・戻す、消えるチップを残す
    const gv = genView();
    const gt = gv ? genTargetAt(g, h, x, y, gv) : null;
    if (gt?.kind === 'note') {
      toggleGenNote(gt.id);
      return;
    }
    if (gt?.kind === 'keep') {
      toggleGenKeep(gt.chipId);
      return;
    }
    const pos = () => snapToGrid(tempoOf(s.doc), Math.max(0, t.b0), s.view.div);
    switch (h.kind) {
      case 'chip': {
        const id = h.view.c.id;
        if (isDoubleTap(l, now, x, y, id)) {
          void deleteByTap(h.view);
          return;
        }
        l.lastTap = { t: now, x, y, id };
        if (dev.tool === 'select') {
          // 選ぶ道具：タップで足す（もう一度で外す）
          const already = s.selection.includes(id);
          useEditor.setState({ selection: already ? s.selection.filter((i) => i !== id) : [...s.selection, id] });
        } else {
          useEditor.setState({ selection: [id] });
          // スマホ：置かずに選んだことが分かるように鳴らす（「チップを置いた・動かしたときに音を鳴らす」を切っていれば鳴らさない）
          if (phoneGeo && h.view.col >= 0 && s.previewOnPlace) previewWav(h.view.c.v);
        }
        return;
      }
      case 'lane':
        l.lastTap = { t: now, x, y, id: null };
        if (dev.tool === 'select') {
          if (s.selection.length) useEditor.setState({ selection: [] });
          return;
        }
        placeByTouch(h.lane, false, pos(), {});
        return;
      case 'sp':
        l.lastTap = { t: now, x, y, id: null };
        if (dev.tool === 'select') {
          if (s.selection.length) useEditor.setState({ selection: [] });
          return;
        }
        placeSpByTouch(h.sp, pos(), {});
        return;
      case 'bpm':
        if (dev.tool === 'place') void editBpmAt(pos());
        else if (s.selection.length) useEditor.setState({ selection: [] });
        return;
      case 'bga':
        if (dev.tool === 'place') placeBga(pos());
        else if (s.selection.length) useEditor.setState({ selection: [] });
        return;
      case 'bgm':
        if (s.selection.length) useEditor.setState({ selection: [] });
        return;
      case 'audio': {
        const a = useAssist.getState();
        if (!a.data && (a.status === 'nosource' || a.status === 'none')) {
          // 原曲がまだ無い：波形の列を押すと読み込む
          pickBgmFile();
          return;
        }
        const tempo = tempoOf(s.doc);
        const pp = pos();
        setCursorBeat(tempo.beatOf(pp.m, pp.f));
        if (engine.playing) void playFrom(useEditor.getState().cursorBeat);
        return;
      }
      case 'header':
        headerButton(g, x, y);
        return;
      case 'fx':
        // エフェクトの列の何もない所：選んでいるカーブ（無ければハイカット）に点を足す
        if (h.point === null && !t.fingerOnly) {
          startFxDrag(l, g, h, x, y);
          l.drag = null;
        }
        return;
      case 'section':
        setPopover({ m: h.m, x: g.ox + GEO.bpmX + 4, y: Math.max(GEO.head + 4, y - 10) });
        return;
      case 'measureBtn':
        openCtxMenu({ kind: 'measure', m: h.m }, p.cx, p.cy, true);
        return;
      case 'end':
        showTip(null);
        openCtxMenu({ kind: 'end' }, p.cx, p.cy, true);
        return;
    }
  };

  /** ダブルタップで消す（BPM 変化は値を変える）。消したら「元に戻す」を出す */
  const deleteByTap = async (v: ChipView) => {
    const c = v.c;
    if (c.ch === CH.BPM || c.ch === CH.BPM_EX) {
      await editBpmAt({ m: c.m, f: c.f });
      return;
    }
    deleteChips([c.id]);
    toast(tr('チップを消しました', 'Deleted the chip'), 'info', 3500, { label: tr('元に戻す', 'Undo'), run: undo });
  };


  return (
    <div ref={wrapRef} className="chart-wrap">
      <canvas
        ref={canvasRef}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerCancel}
        onPointerLeave={() => {
          L.current.hover = null;
          L.current.dirty = true;
          showTip(null);
        }}
        onDoubleClick={onDoubleClick}
        onContextMenu={(e) => e.preventDefault()}
        aria-label={tr('譜面', 'Chart')}
      />
      {inputMode === 'rec' && (
        <div className={`rec-badge ${playing ? 'on' : ''}`}>
          <span className="rec-dot" />
          {playing ? tr('録音中', 'Recording') : tr('録音の待機中（再生すると記録）', 'Armed (recording starts when you play)')} ·{' '}
          {tr(`1/${div}に吸着 · ループ毎に重ね録り`, `snaps to 1/${div} · overdubs on each loop`)}
        </div>
      )}
      {inputMode === 'key' && <div className="rec-badge key">{tr('キー入力: カーソル位置に置く（↑↓で移動）', 'Keys: place at the cursor (↑↓ to move)')}</div>}
      {/* スマホは譜面に重ねず、譜面の下の端の帯・譜面の下のパネルに出す（ui/phone/PhoneCands） */}
      {!phone && <CompleteBadge anchor={ghostAnchor} sized={sized} />}
      {!phone && <GenBadge anchor={ghostAnchor} sized={sized} />}
      {popover && <SectionPopover m={popover.m} x={popover.x} y={popover.y} onClose={() => setPopover(null)} />}
      {tip && !popover && <ChartTip tip={tip} />}
      {aim && <PlaceBubble aim={aim} />}
      <IssueBadge />
      {help && <OnsetHelp x={help.x} y={help.y} onClose={() => setHelp(null)} />}
    </div>
  );
}

/** 「原曲の打点」の見出しの ⓘ：何を出しているかの説明 */
function OnsetHelp({ x, y, onClose }: { x: number; y: number; onClose: () => void }) {
  const dr = useDrums();
  const model = dr.enabled && dr.status === 'ready';
  // 指で使う画面（タブレット）：パネルの名前と押し方の言い方を変え、ボタンを指で押せる大きさにする
  const touchUi = useDevice((s) => s.tablet);
  return (
    <div className="popover" style={{ left: x - 200, top: y, width: 300 }} onPointerDown={(e) => e.stopPropagation()}>
      <div className="row" style={{ marginBottom: 6 }}>
        <b>{model ? tr('原曲の打点（ドラムの採譜）', 'Hits in the original (drum transcription)') : tr('原曲の打点（低・中・高）', 'Hits in the original (low, mid, high)')}</b>
        <span className="grow" />
        <button className="ib" style={touchUi ? { width: 40, height: 40, margin: '-8px -8px -8px 0' } : { width: 24, height: 24 }} onClick={onClose} aria-label={tr('閉じる', 'Close')}>
          ✕
        </button>
      </div>
      {model ? (
        <>
          <OffsetSection onClose={onClose} />
          <p className="lbl" style={{ margin: '0 0 6px', lineHeight: 1.7, color: 'var(--text2)' }}>
            {tr(
              'ドラムの採譜モデルが原曲から聞き取った打点です。横棒が打点（幅は確からしさ）、薄い帯は「その音が鳴っていそうな度合い」です。',
              'Hits that the drum transcription model heard in the original. Each bar is a hit (its width shows confidence); the faint band shows how likely that sound is playing.',
            )}
          </p>
          <div className="lbl" style={{ lineHeight: 1.8 }}>
            {DRUM_CLASSES.map((k) => (
              <div key={k}>
                <b className="mono" style={{ color: DRUM_COL[k] }}>
                  {k}
                </b>
                <span style={{ marginLeft: 8 }}>{isJa() ? CLASS_LABEL[k] : CLASS_LABEL_EN[k]}</span>
              </div>
            ))}
          </div>
          <p className="lbl" style={{ margin: '6px 0 0', lineHeight: 1.7 }}>
            {onsetAccuracy()}
            {touchUi
              ? tr('耳コピのパネルの「打点の感度」で増やしたり減らしたりできます。', ' You can get more or fewer hits with "Sensitivity" in the Assist panel.')
              : tr('右のパネルの「打点の感度」で増やしたり減らしたりできます。', ' You can get more or fewer hits with "Hit sensitivity" in the right panel.')}
          </p>
          <p className="lbl" style={{ margin: '6px 0 0', lineHeight: 1.6, fontSize: 10.5 }}>
            {tr('モデル: ', 'Model: ')}
            {isJa() ? ADTOF.credit : ADTOF.creditEn} · {ADTOF.license}
            {tr('（非商用）。音はこのブラウザの中だけで解析します。', ' (non-commercial). Audio is analyzed only inside this browser.')}
          </p>
        </>
      ) : (
        <>
          <p className="lbl" style={{ margin: '0 0 6px', lineHeight: 1.7, color: 'var(--text2)' }}>
            {tr(
              '原曲を3つの音域に分けて、音が鳴り始めた強さを横棒で出します。太いほど強い打点です。',
              'Splits the original into three ranges and shows how strongly each sound starts as a bar. Thicker bars are stronger hits.',
            )}
          </p>
          <div className="lbl" style={{ lineHeight: 1.8 }}>
            <div>
              <b style={{ color: C.low }}>{tr('低', 'Low')}</b> {tr('だいたいキック（BD）', 'mostly kick (BD)')}
            </div>
            <div>
              <b style={{ color: C.mid }}>{tr('中', 'Mid')}</b> {tr('だいたいスネア・タム', 'mostly snare and toms')}
            </div>
            <div>
              <b style={{ color: C.high }}>{tr('高', 'High')}</b> {tr('だいたいハイハット・シンバル', 'mostly hi-hat and cymbals')}
            </div>
          </div>
          <p className="lbl" style={{ margin: '6px 0 0', lineHeight: 1.7 }}>
            {dr.enabled
              ? dr.status === 'loading' || dr.status === 'error'
                ? tr(
                    `${drumStatusText(dr)}。採譜が終わると、ドラムの5種（BD・SD・タム・HH・シンバル）の打点に切り替わります。`,
                    `${drumStatusText(dr)}. When transcription finishes, this switches to hits for 5 drum types (BD, SD, toms, HH, cymbals).`,
                  )
                : dr.waiting
                  ? tr(
                      'ドラムの採譜モデルで聞き取ると、ドラムの5種（BD・SD・タム・HH・シンバル）の打点に切り替わります（こちらより正確）。',
                      'Detecting with the drum transcription model switches this to hits for 5 drum types (BD, SD, toms, HH, cymbals), which is more accurate.',
                    )
                  : tr('原曲が読み込まれると、ドラムの採譜モデルで5種の打点に切り替わります。', 'Once the original loads, the drum transcription model switches this to hits for 5 drum types.')
              : touchUi
                ? tr(
                    'ドラムの採譜モデルは耳コピのパネルで切ってあります。入れると、ドラムの5種の打点に切り替わります（こちらより正確）。',
                    'The drum transcription model is turned off in the Assist panel. Turn it on to see hits for 5 drum types (more accurate than this).',
                  )
                : tr(
                    'ドラムの採譜モデルは右のパネルで切ってあります。入れると、ドラムの5種の打点に切り替わります（こちらより正確）。',
                    'The drum transcription model is turned off in the right panel. Turn it on to see hits for 5 drum types (more accurate than this).',
                  )}
          </p>
          {dr.enabled && dr.waiting && (
            // iPad：自動では始めないので、ここからも始められる
            <button
              className={touchUi ? 't-btn' : 'btn small'}
              style={{ marginTop: 6 }}
              onClick={() => {
                startDrums();
                onClose();
              }}
            >
              {tr('打点を聞き取る', 'Detect hits')}
            </button>
          )}
          <p className="lbl" style={{ margin: '6px 0 0', lineHeight: 1.7 }}>
            {touchUi
              ? tr(
                  '波形だけでは埋もれて見えない音を探す目印です。波形の列の見出し（⇄）をタップするとスペクトログラムに切り替わります。',
                  'Use these to find sounds that are buried in the waveform. Tap the heading of the wave column (⇄) to switch to a spectrogram.',
                )
              : tr(
                  '波形だけでは埋もれて見えない音を探す目印です。「原曲の波形」の見出しをクリックするとスペクトログラムに切り替わります。',
                  'Use these to find sounds that are buried in the waveform. Click the "Original wave" heading to switch to a spectrogram.',
                )}
          </p>
        </>
      )}
    </div>
  );
}

/** ずれの見立ての1行（見出しのヒント・説明の段） */
function offsetSummary(r: OffsetReport): string {
  const n = r.pairs.length;
  if (r.verdict === 'start') {
    const ms = Math.abs(Math.round(r.offset * 1000));
    return tr(
      `原曲の打点が、譜面のチップより ${ms}ms ${r.offset > 0 ? '後ろ' : '前'}にあります（${n} 打で測定。頭 ${fmtMs(r.head)}・終わり ${fmtMs(r.tail)}）。曲のどこでも同じだけずれているので、開始位置のずれです。`,
      `Hits in the original are ${ms}ms ${r.offset > 0 ? 'later' : 'earlier'} than the chart's chips (measured over ${n} ${pl(n, 'hit')}; start ${fmtMs(r.head)}, end ${fmtMs(r.tail)}). The gap is the same throughout the song, so the start position is off.`,
    );
  }
  if (r.verdict === 'bpm' && r.bpmFit) {
    return tr(
      `原曲の打点が、曲の後ろほど${r.tail > r.head ? '遅れて' : '早まって'}いきます（頭 ${fmtMs(r.head)} → 終わり ${fmtMs(r.tail)}、${n} 打で測定）。BPM が少し違います（${r.bpmFit.from} → ${r.bpmFit.bpm}）。`,
      `Hits in the original drift ${r.tail > r.head ? 'later' : 'earlier'} toward the end of the song (start ${fmtMs(r.head)} → end ${fmtMs(r.tail)}, measured over ${n} ${pl(n, 'hit')}). The BPM is slightly off (${r.bpmFit.from} → ${r.bpmFit.bpm}).`,
    );
  }
  if (r.verdict === 'uneven') {
    return tr(
      `場所によってずれ方が違います（${fmtMs(r.lo)}〜${fmtMs(r.hi)}、${n} 打で測定）。テンポが揺れている曲かもしれません。テンポ合わせで、ずれている所の小節の頭を合わせてください。`,
      `The gap varies across the song (${fmtMs(r.lo)} to ${fmtMs(r.hi)}, measured over ${n} ${pl(n, 'hit')}). The tempo may drift. Use Tempo sync to line up the start of the measures that are off.`,
    );
  }
  if (r.verdict === 'ok')
    return tr(`譜面のチップと原曲の打点は合っています（${fmtMs(r.offset)}、${n} 打で測定）。`, `The chart's chips line up with the hits in the original (${fmtMs(r.offset)}, measured over ${n} ${pl(n, 'hit')}).`);
  if (r.chips < 16) return tr('チップがまだ少ないため、ずれは測れません。チップを置いていくと測ります。', "There aren't enough chips yet to measure the offset. It's measured as you place chips.");
  return tr(
    `譜面のチップ ${r.chips} 個のうち、原曲の打点と組にできたのが ${n} 個だけなので、ずれは測れません（ドラムの入っていない原曲のときなど）。`,
    `Only ${n} of the chart's ${r.chips} chips could be paired with hits in the original, so the offset can't be measured (for example, when the original has no drums).`,
  );
}

/** ステムのずれの説明 */
function stemLagText(lag: number, name: string): string {
  const ms = Math.abs(Math.round(lag * 1000));
  return tr(
    `解析元のステム（${name}）が、原曲より ${ms}ms ${lag > 0 ? '遅れて' : '早まって'}います。分離ソフトが MP3 の頭の無音を足したまま書き出したときなどに起こります。`,
    `The analyzed stem (${name}) is ${ms}ms ${lag > 0 ? 'behind' : 'ahead of'} the original. This happens, for example, when separation software exports an MP3 with the leading silence still added.`,
  );
}

/** 「原曲の打点」の ⓘ の上の段：譜面のチップとのずれと、直すボタン（打点がステムからなら、ステムと原曲のずれも） */
function OffsetSection({ onClose }: { onClose: () => void }) {
  useEditor((s) => s.doc);
  useAssist((s) => s.sensitivity);
  useOffset((s) => s.rev);
  useOffset((s) => s.stemLag);
  const dr = useDrums();
  const r = offsetReport();
  if (!r) return null;
  const fromStem = dr.key?.startsWith('stem:') ?? false;
  const sl = fromStem ? stemLag() : null;
  const slWarn = sl && sl.status === 'done' && sl.lag !== null && Math.abs(sl.lag) >= STEM_LAG_LIMIT ? sl.lag : null;
  const warn = r.verdict === 'start' || r.verdict === 'bpm' || r.verdict === 'uneven';
  const bgm = bgmSource(useEditor.getState().doc);
  const canOrig = fromStem && !sl && !!bgm && !!engine.buffer(bgm.wav);
  const box = (on: boolean): CSSProperties => ({
    margin: '0 0 8px',
    padding: '8px 10px',
    borderRadius: 8,
    background: on ? 'var(--amber-bg)' : 'var(--raise)',
    border: on ? '1px solid var(--amber-line)' : '1px solid transparent',
  });
  return (
    <>
      {sl && (
        <div style={box(slWarn !== null)}>
          <div className="row" style={{ marginBottom: 4 }}>
            <b style={{ fontSize: 12 }}>{tr('ステムと原曲のずれ', 'Stem vs. original')}</b>
            <span className="grow" />
            {sl.status === 'done' && sl.lag !== null && slWarn === null && <span className="pill ok">{tr('合っています', 'In sync')}</span>}
            {slWarn !== null && <span className="pill warn">{fmtMs(slWarn)}</span>}
          </div>
          <p className="lbl" style={{ margin: 0, lineHeight: 1.7, color: 'var(--text2)' }}>
            {sl.status === 'running'
              ? tr(`解析元のステム（${sl.name}）と原曲の音を重ねて、ずれを測っています…`, `Comparing the analyzed stem (${sl.name}) with the original to measure the offset…`)
              : sl.lag === null
                ? tr(
                    `解析元のステム（${sl.name}）と原曲は、重なる音が少なく、ずれを測れませんでした（原曲にその楽器が入っていないときなど）。`,
                    `The analyzed stem (${sl.name}) and the original share too little sound to measure the offset (for example, when the original doesn't contain that instrument).`,
                  )
                : slWarn !== null
                  ? stemLagText(slWarn, sl.name)
                  : tr(`解析元のステム（${sl.name}）は原曲と合っています（${fmtMs(sl.lag)}）。`, `The analyzed stem (${sl.name}) is in sync with the original (${fmtMs(sl.lag)}).`)}
          </p>
          {slWarn !== null && (
            <div className="row" style={{ marginTop: 6 }}>
              <button
                className="btn small primary"
                onClick={() => fixStemLag()}
                title={tr('ステムの「頭のずれ」を変えて原曲に合わせます（ステムとミックスの画面でも変えられます）', 'Changes the stem\'s "Start offset" to match the original (you can also change it on the Stems & mix page)')}
              >
                {tr(`ステムの頭のずれを ${fmtMs(-slWarn)} 直す`, `Shift the stem by ${fmtMs(-slWarn)}`)}
              </button>
            </div>
          )}
        </div>
      )}
      <div style={box(warn && slWarn === null)}>
        <div className="row" style={{ marginBottom: 4 }}>
          <b style={{ fontSize: 12 }}>{tr('譜面とのずれ', 'Chart offset')}</b>
          <span className="grow" />
          {slWarn === null && r.verdict === 'ok' && <span className="pill ok">{tr('合っています', 'In sync')}</span>}
          {slWarn === null && warn && <span className="pill warn">{r.verdict === 'bpm' ? 'BPM' : fmtMs(r.offset)}</span>}
        </div>
        <p className="lbl" style={{ margin: 0, lineHeight: 1.7, color: 'var(--text2)' }}>
          {slWarn !== null && r.verdict !== 'few'
            ? tr(
                `ステムの打点はチップより ${fmtMs(r.offset)} ずれていますが、そのうち ${fmtMs(slWarn)} はステムのずれです。原曲と比べた譜面のずれは ${fmtMs(r.offset - slWarn)} です。ステムを直すと採譜し直して、もう一度測ります。`,
                `The stem's hits are ${fmtMs(r.offset)} off from the chips, but ${fmtMs(slWarn)} of that is the stem's own offset. Against the original, the chart is ${fmtMs(r.offset - slWarn)} off. Fixing the stem re-runs transcription and measures again.`,
              )
            : offsetSummary(r)}
        </p>
        {slWarn === null && warn && (
          <div className="row" style={{ marginTop: 6, gap: 6, flexWrap: 'wrap' }}>
            {r.verdict === 'start' && (
              <button
                className="btn small primary"
                onClick={() => fixStart()}
                title={tr(
                  '原曲（BGM のチップ）を動かして、譜面のグリッドを原曲に合わせます。テンポ合わせの「開始位置」を動かすのと同じです',
                  'Moves the original (the BGM chip) so the chart grid lines up with it. Same as moving "Start position" in Tempo sync',
                )}
              >
                {tr(`開始位置を ${fmtMs(r.offset)} 直す`, `Shift the start by ${fmtMs(r.offset)}`)}
              </button>
            )}
            {r.verdict === 'bpm' && r.bpmFit && (
              <button
                className="btn small primary"
                onClick={() => fixBpm()}
                title={tr('BPM を直し、原曲（BGM のチップ）の位置も合わせます。チップは同じ拍の位置のままです', 'Fixes the BPM and repositions the original (the BGM chip). Chips stay on the same beats')}
              >
                {tr(`BPM を ${r.bpmFit.bpm} にして合わせる`, `Set BPM to ${r.bpmFit.bpm}`)}
              </button>
            )}
            {r.verdict === 'uneven' && (
              <button
                className="btn small"
                onClick={() => {
                  onClose();
                  openPage('tempo');
                }}
              >
                {tr('テンポ合わせを開く', 'Open Tempo sync')}
              </button>
            )}
            {r.verdict === 'uneven' && Math.abs(r.offset) >= 0.012 && (
              <button className="link-btn" onClick={() => fixStart()} title={tr('曲全体のずれの中央値の分だけ、開始位置を動かします', 'Moves the start position by the median offset across the song')}>
                {tr(`平均の ${fmtMs(r.offset)} だけ直す`, `Shift by the average (${fmtMs(r.offset)})`)}
              </button>
            )}
          </div>
        )}
        {canOrig && (
          <p className="lbl" style={{ margin: '6px 0 0', lineHeight: 1.6, fontSize: 10.5 }}>
            {tr(`ステム（${dr.name}）の打点で測っています。`, `Measured with hits from the stem (${dr.name}). `)}
            <button
              className="link-btn"
              style={{ fontSize: 10.5 }}
              onClick={() => {
                onClose();
                chooseAnalysisStem(null);
              }}
              title={tr('解析元（◉）を原曲にして、原曲から採譜し直します', 'Sets the analysis source (◉) to the original and transcribes it again')}
            >
              {tr('原曲で測る', 'Measure with the original')}
            </button>
          </p>
        )}
      </div>
    </>
  );
}

/** 採譜の5種の英語の名前（日本語は精度テストのページと同じ CLASS_LABEL） */
const CLASS_LABEL_EN: Record<DrumClass, string> = { BD: 'Bass drum', SD: 'Snare', TT: 'Toms', HH: 'Hi-hat', CY: 'Cymbals and ride' };

/** 精度テスト（docs/bench.md）で測った当たり具合 */
const onsetAccuracy = () =>
  tr(
    '精度テストでは、本物のドラムの録音入りの曲で、拾った打点の約7割が譜面と同じ位置にあり、譜面の打点の約3分の2を拾えました（BD・SD はよく当たり、タム・シンバルは取りこぼしや取り違えが多め。ハイハットはペダルの小さな音を拾えないことがあります）。',
    'In our accuracy test on songs with real recorded drums, about 70% of the detected hits matched the chart, and about two thirds of the chart\'s hits were found (BD and SD are reliable; toms and cymbals are more often missed or mixed up, and quiet hi-hat pedal hits can be missed).',
  );

/** TAB補完の点線（範囲の枠と、点線のチップ。原曲でその音が聞こえないチップはオレンジの枠） */
function drawGhost(ctx: CanvasRenderingContext2D, g: Geom, gh: Ghost, tm: TempoMap, rims: ReadonlySet<number>) {
  const left = g.ox + GEO.laneX;
  const w = GEO.laneW * DRUM_LANES.length;
  const yb = g.beatToY(tm.measureStart(gh.from));
  const yt = g.beatToY(tm.measureStart(gh.from + gh.measures.length));
  ctx.fillStyle = 'rgba(76,194,255,.05)';
  ctx.fillRect(left, yt, w, yb - yt);
  ctx.strokeStyle = 'rgba(76,194,255,.5)';
  ctx.setLineDash([4, 3]);
  ctx.lineWidth = 1;
  ctx.strokeRect(left + 0.5, yt + 0.5, w - 1, yb - yt - 1);
  ctx.setLineDash([]);
  gh.measures.forEach((notes, i) => {
    const m = gh.from + i;
    for (const n of notes) {
      const info = drumChannel(n.ch);
      if (!info) continue;
      const beat = tm.beatOf(m, n.f);
      if (beat < g.minBeat - 0.5 || beat > g.maxBeat + 0.5) continue;
      const y = g.beatToY(beat);
      const cx = g.ox + laneCX(info.lane);
      // スネアのリム（写した元の音がリム、または AI の候補のリム）
      const alt = info.alt || (info.base === CH.SD && (n.rim === true || rims.has(n.v)));
      const color = chipColor(info.lane, alt);
      roundRect(ctx, cx - GEO.chipHW, y - GEO.chipH / 2, GEO.chipHW * 2, GEO.chipH, 3);
      ctx.fillStyle = color + (info.kind === 'normal' ? '38' : '12');
      ctx.fill();
      ctx.setLineDash(info.kind === 'normal' ? [3, 2] : [1, 2]);
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.setLineDash([]);
      if (alt) {
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(cx, y, 2.3, 0, Math.PI * 2);
        ctx.fill();
      }
      if (gh.doubt.has(doubtKey(m, n))) {
        // 原曲でこの音が聞こえない（外れのことが多い）
        roundRect(ctx, cx - GEO.chipHW - 3, y - GEO.chipH / 2 - 3, GEO.chipHW * 2 + 6, GEO.chipH + 6, 5);
        ctx.strokeStyle = '#FF9F43';
        ctx.lineWidth = 1.8;
        ctx.stroke();
      }
    }
  });
}

/** 4つの角の星（✨ の形） */
function sparkPath(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(cx, cy - r);
  ctx.quadraticCurveTo(cx + r * 0.18, cy - r * 0.18, cx + r, cy);
  ctx.quadraticCurveTo(cx + r * 0.18, cy + r * 0.18, cx, cy + r);
  ctx.quadraticCurveTo(cx - r * 0.18, cy + r * 0.18, cx - r, cy);
  ctx.quadraticCurveTo(cx - r * 0.18, cy - r * 0.18, cx, cy - r);
  ctx.closePath();
}

/** 小節線ごとの ✨（押すとその線から上の小節を生成）。詰まって見えるほど縮めたときは、指している所だけ */
function drawGenButtons(ctx: CanvasRenderingContext2D, g: Geom, tempo: TempoMap, firstM: number, lastM: number, H: number, hoverM: number | undefined) {
  const gs = useMeasureGen.getState();
  const cx = g.ox + GEN_CX;
  for (let m = firstM; m <= lastM + 1 && m < 3600; m++) {
    const y = g.beatToY(tempo.measureStart(m));
    if (y < GEO.head + 7 || y > H - 2) continue;
    const active = gs.open && m >= gs.from && m <= gs.to;
    const hover = hoverM === m;
    const tall = y - g.beatToY(tempo.measureStart(m + 1)) >= 22;
    if (!tall && !hover && !active) continue;
    roundRect(ctx, cx - 7.5, y - 7.5, 15, 15, 4);
    ctx.fillStyle = active ? '#FFC768' : hover ? 'rgba(255,199,104,.22)' : '#121820';
    ctx.fill();
    ctx.strokeStyle = active || hover ? '#FFC768' : 'rgba(255,199,104,.32)';
    ctx.lineWidth = 1;
    ctx.stroke();
    sparkPath(ctx, cx, y, 4.6);
    ctx.fillStyle = active ? '#1A1305' : hover ? '#FFD891' : 'rgba(255,199,104,.6)';
    ctx.fill();
  }
}

/**
 * タブレット版の小節番号のボタン（小節線のすぐ上、✦ と番号。押すと小節のメニューで、✨ 生成が先頭）。
 * 押している間と、生成している小節は枠を出す
 */
function drawMeasureButtons(ctx: CanvasRenderingContext2D, g: Geom, tempo: TempoMap, firstM: number, lastM: number, H: number, cursorM: number, pressM: number | undefined) {
  const gs = useMeasureGen.getState();
  const x = g.ox + GUT_X + 1;
  const w = GEO.bpmX - GUT_X - 3;
  const cx = x + w / 2;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let m = firstM; m <= lastM + 1 && m < 3600; m++) {
    if (!measureBtnShown(g, tempo, m)) continue;
    const y = g.beatToY(tempo.measureStart(m));
    if (y < GEO.head + 20 || y - MEASURE_BTN_H > H) continue;
    const active = gs.open && m >= gs.from && m <= gs.to;
    const pressed = pressM === m;
    if (phoneGeo) {
      // スマホ：小節線のすぐ上に番号だけ（押すと下からのシートで、✨ 生成が先頭）。押している間は番号を青く
      const label = toMeasure(m);
      ctx.font = '600 11px "JetBrains Mono", ui-monospace, monospace';
      const tw = ctx.measureText(label).width + 6;
      const ty = y - 11;
      if (pressed || active) {
        roundRect(ctx, g.ox + GEO.bpmX / 2 - tw / 2, ty - 8, tw, 16, 4);
        ctx.fillStyle = pressed ? '#8AD8FF' : 'rgba(255,199,104,.22)';
        ctx.fill();
      }
      ctx.fillStyle = pressed ? '#06121B' : active ? '#FFC768' : m === cursorM ? '#E7EBF1' : '#A3ADBB';
      ctx.fillText(label, g.ox + GEO.bpmX / 2, ty + 0.5);
      // 小節線の小節の列の中の印
      ctx.fillStyle = C.measure;
      ctx.fillRect(g.ox + GEO.bpmX - 10, Math.round(y) - 1, 10, 2);
      continue;
    }
    if (pressed || active) {
      roundRect(ctx, x, y - MEASURE_BTN_H + 2, w, MEASURE_BTN_H - 5, 8);
      ctx.fillStyle = pressed ? 'rgba(76,194,255,.2)' : 'rgba(255,199,104,.14)';
      ctx.fill();
      ctx.strokeStyle = pressed ? 'rgba(76,194,255,.65)' : 'rgba(255,199,104,.55)';
      ctx.lineWidth = 1;
      ctx.stroke();
    }
    sparkPath(ctx, cx, y - 31, 4.4);
    ctx.fillStyle = active ? '#FFC768' : 'rgba(255,199,104,.8)';
    ctx.fill();
    ctx.font = '600 13px "JetBrains Mono", ui-monospace, monospace';
    ctx.fillStyle = m === cursorM ? '#E7EBF1' : C.text;
    ctx.fillText(toMeasure(m), cx, y - 14);
  }
}

/** 長押しの輪（指の周り。閉じたらメニュー）。すぐ離すタップでは出さない */
function drawPressRing(ctx: CanvasRenderingContext2D, ring: NonNullable<Local['ring']>) {
  const el = performance.now() - ring.t0;
  if (el < 90) return;
  const k = Math.min(1, el / ring.ms);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(ring.x, ring.y, 30, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(231,235,241,.22)';
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(ring.x, ring.y, 30, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * k);
  ctx.strokeStyle = C.accent;
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.lineCap = 'butt';
}

/** 生成する範囲の枠（案がまだ無いときも） */
function drawGenRange(ctx: CanvasRenderingContext2D, g: Geom, tm: TempoMap) {
  const gs = useMeasureGen.getState();
  const left = g.ox + GEO.laneX;
  const w = GEO.laneW * DRUM_LANES.length;
  const yb = g.beatToY(tm.measureStart(gs.from));
  const yt = g.beatToY(tm.measureStart(gs.to + 1));
  ctx.fillStyle = 'rgba(255,199,104,.045)';
  ctx.fillRect(left, yt, w, yb - yt);
  ctx.strokeStyle = 'rgba(255,199,104,.6)';
  ctx.setLineDash([5, 3]);
  ctx.lineWidth = 1.2;
  ctx.strokeRect(left + 0.5, yt + 0.5, w - 1, yb - yt - 1);
  ctx.setLineDash([]);
}

/**
 * 小節の生成の案：足すチップは点線（原曲で聞こえない BD・SD・TT はオレンジの枠）、外したチップは薄い点線、
 * 消えるチップには赤い ×、置き換えでも残すチップには緑の枠
 */
function drawGenPreview(ctx: CanvasRenderingContext2D, g: Geom, gv: GenView, tm: TempoMap, views: readonly ChipView[], rims: ReadonlySet<number>) {
  drawGenRange(ctx, g, tm);
  const at = (n: ProposedNote) => {
    const info = drumChannel(n.ch);
    if (!info) return null;
    const beat = tm.beatOf(n.m, n.f);
    if (beat < g.minBeat - 0.5 || beat > g.maxBeat + 0.5) return null;
    const alt = info.alt || noteRim(n, rims);
    return { info, alt, y: g.beatToY(beat), cx: g.ox + laneCX(info.lane), color: chipColor(info.lane, alt) };
  };
  // 外したチップ（クリックで戻せる）
  for (const sk of gv.plan.skipped) {
    if (sk.why !== 'rejected') continue;
    const p = at(sk.note);
    if (!p) continue;
    roundRect(ctx, p.cx - GEO.chipHW, p.y - GEO.chipH / 2, GEO.chipHW * 2, GEO.chipH, 3);
    ctx.globalAlpha = 0.4;
    ctx.setLineDash([2, 3]);
    ctx.strokeStyle = p.color;
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.globalAlpha = 1;
  }
  // 足すチップ
  for (const n of gv.plan.add) {
    const p = at(n);
    if (!p) continue;
    roundRect(ctx, p.cx - GEO.chipHW, p.y - GEO.chipH / 2, GEO.chipHW * 2, GEO.chipH, 3);
    ctx.fillStyle = p.color + '44';
    ctx.fill();
    ctx.setLineDash([3, 2]);
    ctx.strokeStyle = p.color;
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.setLineDash([]);
    if (p.alt) {
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.cx, p.y, 2.4, 0, Math.PI * 2);
      ctx.fill();
    }
    if (gv.doubt.has(doubtKey(n.m, n))) {
      roundRect(ctx, p.cx - 20, p.y - 8, 40, 16, 5);
      ctx.strokeStyle = '#FF9F43';
      ctx.lineWidth = 1.8;
      ctx.stroke();
    }
  }
  // 消えるチップと、残すチップ
  if (gv.plan.remove.length === 0 && gv.kept.size === 0) return;
  const rm = new Set(gv.plan.remove);
  for (const v of views) {
    if (v.col < 0 || (!rm.has(v.c.id) && !gv.kept.has(v.c.id))) continue;
    if (v.beat < g.minBeat - 0.5 || v.beat > g.maxBeat + 0.5) continue;
    const y = g.beatToY(v.beat);
    const cx = g.ox + laneCX(v.col);
    if (rm.has(v.c.id)) {
      ctx.strokeStyle = '#FF5A61';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(cx - 5, y - 4.5);
      ctx.lineTo(cx + 5, y + 4.5);
      ctx.moveTo(cx + 5, y - 4.5);
      ctx.lineTo(cx - 5, y + 4.5);
      ctx.stroke();
    } else {
      roundRect(ctx, cx - 19, y - 7, 38, 14, 4);
      ctx.strokeStyle = '#5BD69A';
      ctx.lineWidth = 1.4;
      ctx.stroke();
    }
  }
}

// ---- 座標 ---------------------------------------------------------------------

interface Geom {
  ox: number;
  px: number;
  scroll: number;
  beatToY: (b: number) => number;
  yToBeat: (y: number) => number;
  minBeat: number;
  maxBeat: number;
}

function currentScroll(l: Local): number {
  return l.followScroll ?? useEditor.getState().view.scrollBeat;
}

/** 再生位置を追いかけるとき、再生位置の線を置く高さ（譜面の下から、見えている高さの割合） */
const FOLLOW_AT = 0.22;

function geom(l: Local, scroll: number, px: number): Geom {
  const ox = Math.max(phoneGeo ? 0 : tabletGeo ? 2 : 8, Math.floor((l.w - GEO.miniW - chartWidth()) / 2));
  const base = l.h - GEO.bottom;
  return {
    ox,
    px,
    scroll,
    beatToY: (b) => base - (b - scroll) * px,
    yToBeat: (y) => scroll + (base - y) / px,
    minBeat: scroll - GEO.bottom / px,
    maxBeat: scroll + (base - GEO.head) / px,
  };
}

type Hit =
  | { kind: 'chip'; view: ChipView }
  | { kind: 'lane'; lane: number }
  | { kind: 'gutter' }
  | { kind: 'genBtn'; m: number }
  | { kind: 'section'; m: number }
  | { kind: 'bpm' }
  | { kind: 'bgm' }
  | { kind: 'bga' }
  | { kind: 'audio' }
  | { kind: 'header' }
  | { kind: 'loop' }
  | { kind: 'mini' }
  | { kind: 'miniLoop' }
  | { kind: 'vel'; idx: number; lane: number }
  | { kind: 'velChip'; idx: number; lane: number; view: ChipView }
  /** 曲の終わり（END）の札 */
  | { kind: 'end' }
  /** タブレット版：小節番号のボタン（押すと小節のメニュー） */
  | { kind: 'measureBtn'; m: number }
  /** 特殊ノーツの列の何もない所（種類の id） */
  | { kind: 'sp'; sp: string }
  /** エフェクトの列（エフェクトの編集のとき）。点の上なら curveId と point（時刻の順の番号） */
  | { kind: 'fx'; curveId: string | null; point: number | null };

function colAt(g: Geom, x: number): number | 'gutter' | 'gen' | 'audio' | 'loop' | null {
  const rx = x - g.ox;
  if (rx < 0) return null;
  if (rx < GEO.loopW) return 'loop';
  if (rx < GUT_X) return 'gen';
  if (rx < GEO.bpmX) return 'gutter';
  if (rx < GEO.laneX) return COL_BPM;
  if (rx < GEO.laneX + GEO.laneW * 10) return laneAt(Math.floor((rx - GEO.laneX) / GEO.laneW)) ?? null;
  if (spKinds.length && rx >= GEO.spX && rx < GEO.spX + GEO.spW * spKinds.length) return spCol(Math.floor((rx - GEO.spX) / GEO.spW));
  if (rx >= GEO.bgmX - 2 && rx < GEO.bgmX + GEO.bgmW) return COL_BGM;
  if (bgaVisible() && rx >= bgaX() && rx < bgaX() + bgaW()) return COL_BGA;
  if (audioColsShown() && rx >= GEO.hitsX && rx < fullW()) return 'audio';
  return null;
}

/** 特殊ノーツの列の見出しの上なら、その種類の並びの番号 */
function spHeaderAt(g: Geom, x: number): number | null {
  const rx = x - g.ox;
  if (!spKinds.length || rx < GEO.spX || rx >= GEO.spX + GEO.spW * spKinds.length) return null;
  return Math.floor((rx - GEO.spX) / GEO.spW);
}

/** セクション名の札（小節番号の右）の当たり判定 */
function sectionTagAt(g: Geom, x: number, y: number): number | null {
  const rx = x - g.ox;
  if (rx < GEO.bpmX || rx > GEO.laneX + 90) return null;
  const s = useEditor.getState();
  const tempo = tempoOf(s.doc);
  for (const sec of useSidecar.getState().sections) {
    const ty = g.beatToY(tempo.measureStart(sec.m));
    if (y <= ty - 2 && y >= ty - 18) return sec.m;
  }
  return null;
}

/** ✨ の列で、近い小節線の小節（その線から上の小節）。近くに線が無ければ null */
function genButtonAt(g: Geom, y: number): number | null {
  const tempo = tempoOf(useEditor.getState().doc);
  const { m } = tempo.locate(Math.max(0, g.yToBeat(y)));
  let best: number | null = null;
  let bestD = GEN_HIT + 1;
  for (const mm of [m, m + 1]) {
    if (mm >= 3600) continue;
    const d = Math.abs(g.beatToY(tempo.measureStart(mm)) - y);
    if (d < bestD) {
      best = mm;
      bestD = d;
    }
  }
  return bestD <= GEN_HIT ? best : null;
}

/** タブレット版：小節番号のボタンを出すか（小節が低すぎると重なるので出さない） */
function measureBtnShown(g: Geom, tempo: TempoMap, m: number): boolean {
  return g.beatToY(tempo.measureStart(m)) - g.beatToY(tempo.measureStart(m + 1)) >= MEASURE_BTN_H + 8;
}

/** タブレット版：小節番号のボタン（小節線のすぐ上、48×44）の上なら、その小節 */
function measureBtnAt(g: Geom, y: number): number | null {
  const tempo = tempoOf(useEditor.getState().doc);
  const { m } = tempo.locate(Math.max(0, g.yToBeat(y)));
  for (const mm of [m, m + 1]) {
    if (mm >= 3600) continue;
    const by = g.beatToY(tempo.measureStart(mm));
    if (y <= by + 2 && y >= by - MEASURE_BTN_H - 2 && measureBtnShown(g, tempo, mm)) return mm;
  }
  return null;
}

/** 生成の案の点線・消えるチップの上か（クリックで外す・残す） */
function genTargetAt(g: Geom, h: Hit | null, x: number, y: number, gv: GenView): { kind: 'note'; id: string } | { kind: 'keep'; chipId: number } | null {
  if (!h) return null;
  if (h.kind === 'chip' && (gv.plan.remove.includes(h.view.c.id) || gv.kept.has(h.view.c.id))) return { kind: 'keep', chipId: h.view.c.id };
  if (h.kind !== 'lane' && h.kind !== 'chip') return null;
  const col = colAt(g, x);
  if (typeof col !== 'number' || col < 0) return null;
  const tm = tempoOf(useEditor.getState().doc);
  let best: string | null = null;
  let bestD = 8;
  const consider = (n: { ch: number; m: number; f: Frac }) => {
    const info = drumChannel(n.ch);
    if (!info || info.lane !== col) return;
    const d = Math.abs(g.beatToY(tm.beatOf(n.m, n.f)) - y);
    if (d < bestD) {
      best = noteId(n);
      bestD = d;
    }
  };
  for (const n of gv.plan.add) consider(n);
  for (const sk of gv.plan.skipped) if (sk.why === 'rejected') consider(sk.note);
  return best ? { kind: 'note', id: best } : null;
}

/** スマホ：小節の列の左の A・B の印（ループの端・A だけ・B だけの印）の近く（上下 12px）か */
function phoneLoopHandleAt(g: Geom, y: number): boolean {
  const grab = loopGrab(Math.max(0, g.yToBeat(y)), 12 / g.px, 12 / g.px);
  return grab === 'a' || grab === 'b' || grab === 'mark';
}

/** 曲の終わり（END の線）の拍。分からなければ null */
function endBeatOf(doc: DtxDoc): number | null {
  const m = songEndM(doc);
  return m > 0 ? tempoOf(doc).measureStart(m) : null;
}

/** END の札の高さ（線から下へ下げる） */
const END_TAG_H = 13;

/** 曲の終わり（END）の札の上か（小節番号の列で、線のすぐ上から札の下まで） */
function endHandleAt(g: Geom, x: number, y: number): boolean {
  const rx = x - g.ox;
  if (rx < GUT_X || rx >= GEO.bpmX) return false;
  const eb = endBeatOf(useEditor.getState().doc);
  if (eb === null) return false;
  const ey = g.beatToY(eb);
  return y >= ey - 5 && y <= ey + END_TAG_H + 2;
}

/** スマホの吹き出しで狙っている所：譜面の外（やめる）・チップの上（選ぶ）・レーン（置く。左右の端の外は端のレーン） */
function aimTarget(l: Local, g: Geom, x: number, y: number): { kind: 'out'; lane: number } | { kind: 'chip'; view: ChipView; lane: number } | { kind: 'place'; lane: number } {
  const left = g.ox + GEO.laneX;
  const right = left + GEO.laneW * 10;
  const slot = Math.max(0, Math.min(9, Math.floor((x - left) / GEO.laneW)));
  const lane = laneAt(slot) ?? 0;
  if (y < GEO.head || y > l.h || x < left - GEO.laneW / 2 || x >= right + GEO.laneW / 2) return { kind: 'out', lane };
  const h = hitTest(l, g, Math.max(left, Math.min(right - 1, x)), y);
  if (h?.kind === 'chip' && h.view.col >= 0) return { kind: 'chip', view: h.view, lane: h.view.col };
  return { kind: 'place', lane };
}

function hitTest(l: Local, g: Geom, x: number, y: number): Hit | null {
  if (x >= l.w - GEO.miniW) return x < l.w - GEO.miniW + GEO.miniLoopW && y >= GEO.head ? { kind: 'miniLoop' } : { kind: 'mini' };
  if (y < GEO.head) return { kind: 'header' };
  if (endHandleAt(g, x, y)) return { kind: 'end' };
  // スマホ：ループの帯は無く、小節の列の左に A・B の印だけ。印の近くなら掴める
  if (phoneGeo && x - g.ox >= 0 && x - g.ox < 20 && phoneLoopHandleAt(g, y)) return { kind: 'loop' };
  const vs = useVel.getState();
  if (vs.mode) {
    const rx = x - g.ox;
    for (let i = 0; i < vs.lanes.length; i++) {
      const lx = velLaneX(i);
      if (rx < lx || rx >= lx + GEO.velW) continue;
      const lane = vs.lanes[i];
      const beat = g.yToBeat(y);
      const tol = 6 / g.px;
      let best: ChipView | null = null;
      let bestD = Infinity;
      for (const v of viewsInRange(chipViews(useEditor.getState().doc), beat - tol, beat + tol)) {
        if (v.col !== lane || v.kind !== 'normal') continue;
        const dd = Math.abs(v.beat - beat);
        if (dd < bestD) {
          best = v;
          bestD = dd;
        }
      }
      return best ? { kind: 'velChip', idx: i, lane, view: best } : { kind: 'vel', idx: i, lane };
    }
  }
  const sm = sectionTagAt(g, x, y);
  if (sm !== null) return { kind: 'section', m: sm };
  const fxHit = fxHitAt(g, x, y);
  if (fxHit) return fxHit;
  const col = colAt(g, x);
  if (col === null) return null;
  if (col === 'loop') return { kind: 'loop' };
  if (col === 'gen') {
    const m = genButtonAt(g, y);
    return m === null ? { kind: 'gutter' } : { kind: 'genBtn', m };
  }
  if (col === 'gutter') {
    if (phoneGeo) {
      // スマホ：BPM 変化の札（押すと選ぶ・ダブルタップで値を変える・長押しでメニュー）
      const bpm = phoneBpmTagAt(g, x, y);
      if (bpm) return { kind: 'chip', view: bpm };
    }
    const m = tabletGeo ? measureBtnAt(g, y) : null;
    return m === null ? { kind: 'gutter' } : { kind: 'measureBtn', m };
  }
  if (col === 'audio') return { kind: 'audio' };
  const s = useEditor.getState();
  const beat = g.yToBeat(y);
  // タブレット版は指で押すので、見た目より大きく（上下 ±11px。重なったら近いほう）
  const tol = (tabletGeo ? 11 : 7) / g.px;
  let best: ChipView | null = null;
  let bestD = Infinity;
  for (const v of viewsInRange(chipViews(s.doc), beat - tol, beat + tol)) {
    if (v.col !== col) continue;
    const dd = Math.abs(v.beat - beat);
    if (dd < bestD) {
      best = v;
      bestD = dd;
    }
  }
  if (best) return { kind: 'chip', view: best };
  if (col === COL_BPM) return { kind: 'bpm' };
  if (col === COL_BGM) return { kind: 'bgm' };
  if (col === COL_BGA) return { kind: 'bga' };
  if (isSpCol(col)) {
    const k = spKinds[spIndex(col)];
    return k ? { kind: 'sp', sp: k.id } : null;
  }
  return { kind: 'lane', lane: col };
}

/**
 * 範囲選択の四角（画面の座標）。押した角は譜面の上の位置から出すので、スクロールやズームをしても譜面に付いてくる。
 * マウスの角は譜面の見えている高さまで（端での自動スクロール中も、見えていないチップは選ばない）
 */
function rubberRect(l: Local, g: Geom, d: Extract<Drag, { type: 'rubber' }>): [number, number, number, number] {
  return [g.ox + d.rx0, g.beatToY(d.b0), d.x1, Math.max(GEO.head, Math.min(l.h, d.y1))];
}

/** 範囲選択を離したときに選ぶチップ（Shift・Ctrl で足すときは前の選択も） */
function rubberSelection(l: Local, g: Geom, d: Extract<Drag, { type: 'rubber' }>): number[] {
  const [x0, y0, x1, y1] = rubberRect(l, g, d);
  return [...new Set([...d.base, ...chipsInRect(l, g, x0, y0, x1, y1)])];
}

/** チップを動かすドラッグ：マウスの位置（画面）と今の譜面の表示から、動かす量を決める */
function moveTo(d: Extract<Drag, { type: 'move' }>, g: Geom, x: number, y: number) {
  const s = useEditor.getState();
  const tempo = tempoOf(s.doc);
  const target = snapToGrid(tempo, Math.max(0, g.yToBeat(y) - d.grab), s.view.div);
  d.dBeat = sub(posToBeatFrac(tempo, target), d.anchorBeat);
  // 特殊ノーツは時刻だけ動かす（レーンは行き先のまま）
  d.dLane = d.anchor.col >= 0 && d.anchor.sp === undefined ? Math.round((x - d.x0) / GEO.laneW) : 0;
  if (d.dBeat.n !== 0 || d.dLane !== 0) d.moved = true;
}

/**
 * チップを動かすドラッグの音：動き出したときと、別のレーンに入ったときに、動かした先で鳴る音を鳴らす
 * （別のレーンならそのレーンの音。間違えて触って動かしても気づける）。同じレーンの中で時刻だけ動かしている間は鳴らさない
 */
function hearMove(d: Extract<Drag, { type: 'move' }>) {
  if (!d.moved || d.heard === d.dLane) return;
  d.heard = d.dLane;
  previewChipMove(d.anchor.c.id, d.dLane);
}

/**
 * ドラッグ中に、マウスは止まったまま譜面だけが動いた（ホイール・ズーム・端での自動スクロール）：
 * マウスの下に来た譜面の位置で、ドラッグを合わせ直す。範囲選択と直線は描くときにマウスから出すので要らない。
 * クリックとして扱う所（まだ動かしていないチップ・ループの帯）は、ここでは動かさない
 */
function dragFollowsView(l: Local) {
  const d = l.drag;
  const p = l.pointer;
  if (!d || !p) return;
  const s = useEditor.getState();
  const g = geom(l, currentScroll(l), s.view.pxPerBeat);
  const beat = g.yToBeat(p.y);
  switch (d.type) {
    case 'move':
      if (d.moved) moveTo(d, g, p.x, p.y);
      break;
    case 'loop':
      if (d.where === 'chart' && d.ld.moved) dragLoop(d.ld, Math.max(0, beat), LOOP_DIV, true);
      break;
    case 'erase': {
      const h = hitTest(l, g, p.x, p.y);
      if (h?.kind === 'chip') d.ids.add(h.view.c.id);
      break;
    }
    case 'end':
      dragSongEnd(Math.max(0, beat - d.grab), d.group);
      break;
    case 'cursor': {
      const tempo = tempoOf(s.doc);
      const pos = snapToGrid(tempo, Math.max(0, beat), s.view.div);
      setCursorBeat(tempo.beatOf(pos.m, pos.f));
      break;
    }
    case 'velPencil':
      pencilApply(l, g, d.idx, g.beatToY(d.lastBeat), p.y, p.x, d.group);
      d.lastBeat = beat;
      break;
    case 'aim':
      aimFollower?.(p.x, p.y);
      break;
  }
  l.dirty = true;
}

function chipsInRect(l: Local, g: Geom, x0: number, y0: number, x1: number, y1: number): number[] {
  const s = useEditor.getState();
  const xa = Math.min(x0, x1);
  const xb = Math.max(x0, x1);
  const b0 = g.yToBeat(Math.max(y0, y1));
  const b1 = g.yToBeat(Math.min(y0, y1));
  const out: number[] = [];
  const vs = useVel.getState();
  for (const v of viewsInRange(chipViews(s.doc), b0, b1)) {
    const cx = g.ox + colCenter(v.col);
    if (cx >= xa && cx <= xb) {
      out.push(v.c.id);
      continue;
    }
    if (vs.mode && v.kind === 'normal') {
      const i = vs.lanes.indexOf(v.col);
      if (i < 0) continue;
      const vx0 = g.ox + velLaneX(i);
      if (vx0 + GEO.velW >= xa && vx0 <= xb) out.push(v.c.id);
    }
  }
  void l;
  return out;
}

/** 鉛筆：なぞった縦の範囲にあるチップを、なぞった位置のベロシティにする */
function pencilApply(l: Local, g: Geom, idx: number, yA: number, yB: number, x: number, group: string) {
  const s = useEditor.getState();
  const lane = useVel.getState().lanes[idx];
  const tol = 5 / g.px;
  const lo = g.yToBeat(Math.max(yA, yB)) - tol;
  const hi = g.yToBeat(Math.min(yA, yB)) + tol;
  const ids = viewsInRange(chipViews(s.doc), lo, hi)
    .filter((v) => v.col === lane && v.kind === 'normal')
    .map((v) => v.c.id);
  if (ids.length === 0) return;
  const val = velFromX(x - g.ox, idx);
  applyVel(tr('鉛筆でベロシティを変える', 'Draw velocity with the pencil'), ids, () => val, { group, similar: false });
  void l;
}

/** レーンの中心の x（譜面の左端から。レーンの並びの設定に従う） */
function laneCX(lane: number): number {
  return GEO.laneX + slotOf(lane) * GEO.laneW + GEO.laneW / 2;
}

function colCenter(col: number): number {
  if (col >= 0) return laneCX(col);
  if (isSpCol(col)) return GEO.spX + spIndex(col) * GEO.spW + GEO.spW / 2;
  if (col === COL_BPM) return GEO.bpmX + GEO.bpmW / 2;
  if (col === COL_BGA) return bgaX() + bgaW() / 2;
  return GEO.bgmX + GEO.bgmW / 2;
}

function miniEnd(): number {
  const s = useEditor.getState();
  let end = Math.max(docStats(s.doc).lastBeat + 16, 64);
  // 譜面が空でも、曲の終わり（END）と原曲の鳴り終わりまでは見せる
  const span = songSpan(s.doc);
  if (span > 0) end = Math.max(end, tempoOf(s.doc).secToBeat(span) + 4);
  return end;
}

/** 全体図の縦の位置と拍 */
function miniGeom(l: Local) {
  const top = GEO.head + 6;
  const bottom = l.h - 6;
  const end = miniEnd();
  return {
    top,
    bottom,
    end,
    yOf: (b: number) => bottom - (b / end) * (bottom - top),
    beatAt: (y: number) => Math.max(0, ((bottom - y) / (bottom - top)) * end),
  };
}

function scrollFromMini(l: Local, y: number) {
  const s = useEditor.getState();
  const beat = miniGeom(l).beatAt(y);
  const viewBeats = (l.h - GEO.head - GEO.bottom) / s.view.pxPerBeat;
  l.followScroll = null;
  setView({ scrollBeat: Math.max(-2, beat - viewBeats / 2), follow: false });
}

/** 左端の帯・全体図の帯で、その高さの拍と、掴める近さ（線から・線の外に出ている印の長さ） */
function loopBandAt(l: Local, g: Geom, kind: 'loop' | 'miniLoop', y: number): { beat: number; tol: number; tab: number } {
  if (kind === 'loop') return tabletGeo ? { beat: Math.max(0, g.yToBeat(y)), tol: 10 / g.px, tab: 24 / g.px } : { beat: Math.max(0, g.yToBeat(y)), tol: 7 / g.px, tab: 14 / g.px };
  const mg = miniGeom(l);
  const per = mg.end / (mg.bottom - mg.top);
  return { beat: mg.beatAt(y), tol: 6 * per, tab: 11 * per };
}

/** ループの帯の上のマウスの形（A・B の印は上下に動かせる） */
function loopCursor(l: Local, g: Geom, kind: 'loop' | 'miniLoop', y: number): string {
  const at = loopBandAt(l, g, kind, y);
  const mode = loopGrab(at.beat, at.tol, at.tab);
  return mode === 'move' ? 'grab' : mode === 'new' ? 'crosshair' : 'ns-resize';
}

/** マウスの下の説明（無理な配置の警告・ループの帯・再生を始める位置） */
function tipFor(l: Local, g: Geom, h: Hit | null, x: number, y: number): Tip | null {
  if (!h || l.drag) return null;
  const s = useEditor.getState();
  const issuesOn = useCheck.getState().showIssues;
  const at = (key: string, level: Tip['level'], title: string, lines: string[]): Tip => ({ key, x, y, level, title, lines });
  if (issuesOn && (h.kind === 'chip' || h.kind === 'gutter')) {
    let hits: Issue[] = [];
    if (h.kind === 'chip') {
      hits = issuesOf(s.doc).filter((is) => is.ids.includes(h.view.c.id));
    } else if (x - g.ox >= GUT_X && x - g.ox < GUT_X + 24) {
      hits = issuesOf(s.doc).filter((is) => Math.abs(g.beatToY(is.beat) - y) <= 8);
    }
    if (hits.length) {
      const level = hits.some((is) => is.level === 'error') ? 'error' : 'warn';
      return at(
        `issue:${hits.map((is) => `${is.kind}${is.ids[0]}`).join(',')}`,
        level,
        level === 'error' ? tr('叩けない配置', 'Unplayable pattern') : tr('難しい配置', 'Hard pattern'),
        [
          ...hits.map((is) => tr(`${toMeasure(is.m)}小節: ${is.message}`, `Measure ${toMeasure(is.m)}: ${is.message}`)),
          tr('一覧は右の「確かめる」。印は「譜面に印」で消せます', 'See the list under "Check" on the right. Turn off "Mark on chart" to hide the marks'),
        ],
      );
    }
  }
  if (h.kind === 'loop' || h.kind === 'miniLoop') {
    const { loop, loopMark: mk } = useAssist.getState();
    if (!loop && mk) {
      const [me, other, key] = mk.side === 'a' ? ['A', 'B', 'O'] : ['B', 'A', 'I'];
      return at(`loop:${mk.side}`, 'hint', tr(`ループの帯（${me} だけ）`, `Loop strip (${me} only)`), [
        tr(`${other}（${key} キー・上のバーの ${other}）を決めるとループします`, `Set ${other} (${key} key, or ${other} in the top bar) to start looping`),
        tr(`${me} の印をドラッグ: 動かす / 右クリック: メニュー（印を消す・ここを ${other} に）`, `Drag the ${me} marker: move / Right-click: menu (remove marker, set ${other} here)`),
        tr('ドラッグ: 新しい範囲 / クリック: その小節をループ', 'Drag: new range / Click: loop that measure'),
      ]);
    }
    return at(loop ? 'loop' : 'loop:none', 'hint', tr('ループの帯', 'Loop strip'), loop
      ? [
          tr('ドラッグ: 新しい範囲 / A・B の印をドラッグ: 端を動かす', 'Drag: new range / Drag the A or B marker: move that end'),
          tr('範囲の中をドラッグ: 範囲ごと動かす / クリック: オン・オフ', 'Drag inside the range: move the whole range / Click: on/off'),
          tr('右クリック: メニュー（ループを消す・ここを A・B に）', 'Right-click: menu (remove loop, set A or B here)'),
        ]
      : [
          tr('ドラッグしてループ（A–B）の範囲を作ります', 'Drag to make a loop (A–B) range'),
          tr('クリックだけならその小節をループ', 'A single click loops that measure'),
          tr('I・O キー（上のバーの A・B）で始まりと終わりを1つずつ決めても作れます', 'You can also set the start and end one at a time with the I and O keys (A and B in the top bar)'),
          tr('右クリック: メニュー（ここを A・B に）', 'Right-click: menu (set A or B here)'),
        ]);
  }
  if (h.kind === 'end') return endTip(x, y, false);
  // 特殊ノーツ（クラップなど）の列：見出し・何もない所
  {
    const spi = h.kind === 'header' ? spHeaderAt(g, x) : null;
    const sk = spi !== null ? spKinds[spi] : h.kind === 'sp' ? spKinds.find((k) => k.id === h.sp) : undefined;
    if (sk) {
      const dest = sk.dest === 'auto' ? tr('ゲームでは自動で鳴らします（叩かない）', 'Plays automatically in the game (not hit)') : tr(`ゲームでは${destName(sk.dest)}のチップ（行き先）`, `A ${destName(sk.dest)} chip in the game (destination)`);
      return h.kind === 'header'
        ? at(`sphead:${sk.id}:${sk.dest}`, 'hint', tr(`${sk.name}の列`, `${sk.name} column`), [
            dest,
            tr('クリック: 種類の設定（行き先・音・キー）', 'Click: kind settings (destination, sound, key)'),
          ])
        : at(`sp:${sk.id}:${sk.dest}`, 'hint', tr(`${sk.name}の列`, `${sk.name} column`), [
            dest,
            tabletGeo ? tr(`タップ: ${sk.name}を置く`, `Tap: place ${sk.name}`) : tr(`クリック: ${sk.name}を置く${sk.key ? `（キー ${keyLabel(sk.key)}）` : ''}`, `Click: place ${sk.name}${sk.key ? ` (key ${keyLabel(sk.key)})` : ''}`),
            tr('右クリック: メニュー（自動で鳴らして置く・設定）', 'Right-click: menu (place as auto-play, settings)'),
          ]);
    }
  }
  if (h.kind === 'gutter') {
    return at('gutter', 'hint', tr('小節番号の列', 'Measure numbers'), [
      tr('クリック・ドラッグ: 再生を始める位置（▶）を置く', 'Click or drag: set where playback starts (▶)'),
      tr('ダブルクリック: セクション名を付ける', 'Double-click: name the section'),
      tr('右クリック: 小節のメニュー（生成・ループ・挿入・削除）', 'Right-click: measure menu (generate, loop, insert, delete)'),
    ]);
  }
  if (h.kind === 'genBtn') {
    const gs = useMeasureGen.getState();
    const mine = gs.open && h.m >= gs.from && h.m <= gs.to;
    return at(`gen:${h.m}:${mine}`, 'hint', tr(`小節 ${toMeasure(h.m)} をAIで生成`, `Generate measure ${toMeasure(h.m)}`), [
      mine && gs.from === gs.to
        ? tr('クリック: 生成をやめる', 'Click: stop generating')
        : tr('クリック: この小節の案を作る（AI・採譜・写す）', 'Click: make ideas for this measure (AI, transcription, copy)'),
      gs.open && !mine
        ? tr(
            `Shift+クリック: 生成の範囲をここまで広げる（${toMeasure(Math.min(gs.from, h.m))}〜${toMeasure(Math.max(gs.to, h.m))}、4小節まで）`,
            `Shift+click: extend the range to here (${toMeasure(Math.min(gs.from, h.m))}–${toMeasure(Math.max(gs.to, h.m))}, up to 4 measures)`,
          )
        : tr('Shift+クリック: 生成の範囲を広げる（4小節まで）', 'Shift+click: extend the range (up to 4 measures)'),
      tr('入れるまで譜面は変わりません。Alt+G で ▶ の小節', "The chart doesn't change until you apply. Alt+G for the measure at ▶"),
      tr('右クリック: 小節のメニュー', 'Right-click: measure menu'),
    ]);
  }
  {
    const gv = genView();
    const t = gv ? genTargetAt(g, h, x, y, gv) : null;
    if (t?.kind === 'note') {
      const off = gv!.rejected.has(t.id);
      return at(`gennote:${t.id}:${off}`, 'hint', off ? tr('外した案のチップ', 'Excluded idea chip') : tr('足すチップ（案）', 'Chip to add (idea)'), [
        off ? tr('クリック: 戻す', 'Click: bring it back') : tr('クリック: このチップは入れない', "Click: don't add this chip"),
      ]);
    }
    if (t?.kind === 'keep') {
      const kept = gv!.kept.has(t.chipId);
      return at(`genkeep:${t.chipId}:${kept}`, 'hint', kept ? tr('残すチップ', 'Chip to keep') : tr('消えるチップ（置き換え）', 'Chip to remove (replace)'), [
        kept ? tr('クリック: 案どおり消す', 'Click: remove it as suggested') : tr('クリック: このチップは残す', 'Click: keep this chip'),
      ]);
    }
  }
  const a = useAssist.getState();
  const rx = x - g.ox;
  if (h.kind === 'header' && audioColsShown() && rx >= GEO.hitsX && rx < GEO.hitsX + GEO.hitsW) {
    const sl = stemLagWarn();
    if (sl) return at(`stemlag:${sl.key}`, 'warn', tr('ステムと原曲のずれ', 'Stem vs. original offset'), [stemLagText(sl.lag!, sl.name), tr('クリック: 直し方', 'Click: how to fix')]);
    const r = offsetReport();
    if (r && r.verdict !== 'ok' && r.verdict !== 'few') {
      return at(`offset:${r.verdict}`, 'warn', tr('譜面と原曲の打点のずれ', 'Chart vs. original hits offset'), [offsetSummary(r), tr('クリック: 直し方', 'Click: how to fix')]);
    }
  }
  const inWave = audioColsShown() && rx >= GEO.waveX && rx < GEO.waveX + waveColW();
  if (h.kind === 'header' && inWave) {
    const z = a.waveMode === 'spec' && y >= SPEC_ZONE_Y ? specZoneAt(rx - GEO.waveX) : null;
    if (z) {
      return at(`zone:${z.key}:${a.bandFilter}`, 'hint', tr(`${z.label}の帯域`, `${z.label} band`), [
        z.tip,
        a.bandFilter === z.listen
          ? tr('クリック: 原曲を全体で聴くに戻す', 'Click: go back to hearing the whole original')
          : tr(`クリック: 原曲をこの帯域だけで聴く（${listenLabel(z.listen)}）`, `Click: hear only this band of the original (${listenLabel(z.listen)})`),
      ]);
    }
    return at(`wavehead:${a.waveMode}`, 'hint', a.waveMode === 'spec' ? tr('スペクトル', 'Spectrum') : tr('原曲の波形', 'Original waveform'), [
      a.waveMode === 'spec' ? tr('クリック: 波形に切り替え', 'Click: switch to the waveform') : tr('クリック: スペクトル（ドラムの帯域ごとの色分け）に切り替え', 'Click: switch to the spectrum (colored by drum band)'),
      ...(a.waveMode === 'spec' ? [tr('下の段の見出しをクリック: その帯域だけ聴く', 'Click a label in the lower row: hear only that band')] : []),
    ]);
  }
  if (h.kind === 'audio' && inWave && a.waveMode === 'spec' && rx < GEO.waveX + specVisW()) {
    const z = zoneOfFreq(specFreqAt(rx - GEO.waveX));
    return at(`spec:${z.key}`, 'hint', tr(`スペクトル・${z.label}の帯域`, `Spectrum: ${z.label} band`), [
      tr('光った帯の下の端が、叩いた瞬間', 'The bottom edge of a bright band is the moment of the hit'),
      tr('紫: キック　橙: 胴鳴り　黄: スネア　水色: HH・シンバル', 'Purple: kick · Orange: drum body · Yellow: snare · Light blue: HH and cymbals'),
      tr('クリック: 再生を始める位置（▶）を置く', 'Click: set where playback starts (▶)'),
      tr('ダブルクリック: そこから再生', 'Double-click: play from there'),
    ]);
  }
  if (h.kind === 'audio')
    return at('audio', 'hint', tr('原曲の打点・波形', 'Original hits and waveform'), [
      tr('クリック: 再生を始める位置（▶）を置く', 'Click: set where playback starts (▶)'),
      tr('ダブルクリック: そこから再生', 'Double-click: play from there'),
      tr('右クリック: メニュー（グリッド・ループなど）', 'Right-click: menu (grid, loop, and more)'),
    ]);
  return null;
}

/** BPM 変化を置く・値を変える（BPM の列のダブルクリック） */
async function editBpmAt(pos: Pos) {
  const doc = useEditor.getState().doc;
  const tempo = tempoOf(doc);
  const cur = tempo.bpmAt(tempo.beatOf(pos.m, pos.f));
  const had = doc.chips.some((c) => (c.ch === CH.BPM || c.ch === CH.BPM_EX) && c.m === pos.m && c.f.n * pos.f.d === pos.f.n * c.f.d);
  const v = await promptDialog({
    title: had ? tr(`小節 ${toMeasure(pos.m)} の BPM 変化を変える`, `Change the BPM change in measure ${toMeasure(pos.m)}`) : tr(`小節 ${toMeasure(pos.m)} にBPM変化を置く`, `Add a BPM change in measure ${toMeasure(pos.m)}`),
    body: tr('この位置からのBPMを入力してください（#BPMzz と ch08 で書き出します）。', 'Enter the BPM from this point on (saved as #BPMzz and ch08).'),
    value: String(Math.round(cur * 100) / 100),
    ok: had ? tr('変える', 'Change') : tr('置く', 'Add'),
  });
  const bpm = v ? Number(v) : NaN;
  if (Number.isFinite(bpm) && bpm > 0) placeSongBpm(pos, bpm);
}

const endHow = (why: 'set' | 'audio' | 'video' | 'chips'): string =>
  ({ set: '', audio: tr('原曲の鳴り終わり', 'where the original ends'), video: tr('参照映像の終わり', 'end of the reference video'), chips: tr('最後のチップのすぐ後', 'right after the last chip') })[why];

/** 曲の終わり（END）の説明。dragging: ドラッグ中（待たずに出し、動かした先を見せる） */
function endTip(x: number, y: number, dragging: boolean): Tip {
  const doc = useEditor.getState().doc;
  const tempo = tempoOf(doc);
  const m = songEndM(doc);
  const sec = tempo.beatToSec(tempo.measureStart(m));
  const why = songEndReason(doc);
  const how = endHow(why);
  const head = tr(`小節 ${toMeasure(m)} の頭 · ${formatTime(sec, false)}${how ? `（${how}）` : ''}`, `Start of measure ${toMeasure(m)} · ${formatTime(sec, false)}${how ? ` (${how})` : ''}`);
  const toAudio = autoEndMeasure(doc) !== null;
  const back = toAudio ? endHow('audio') : endHow('chips');
  const lines = dragging
    ? [
        head,
        m <= minSongEnd(doc)
          ? tr('最後のチップより前にはできません', "It can't go before the last chip")
          : toAudio
            ? tr(`${back}の所に来ると、原曲に合わせる（原曲を差し替えても付いていく）`, 'At the end of the original it snaps to it (and follows if you replace the original)')
            : tr(`${back}の所に来ると、そこで止まります`, 'It stops right after the last chip'),
      ]
    : [
        head,
        tr('DTXMania もここで演奏を終えます（最後の小節線）。DTX にも書き出します', 'DTXMania also ends the song here (the last bar line). This is saved to the DTX too'),
        tr(`ドラッグ: 動かす（小節の頭に吸着） / ダブルクリック: ${back}に合わせる`, `Drag: move (snaps to measure starts) / Double-click: set it ${back}`),
        tr('右クリック: メニュー（最後のチップのすぐ後・▶ の所に）', 'Right-click: menu (right after the last chip, or at ▶)'),
      ];
  return { key: dragging ? 'end:drag' : `end:${m}:${why}`, x, y, level: 'hint', title: tr('曲の終わり（END）', 'Song end (END)'), lines, now: dragging };
}

function ChartTip({ tip }: { tip: Tip }) {
  const left = Math.min(tip.x + 16, viewport.w - 300);
  const top = Math.min(tip.y + 16, viewport.h - 30 - tip.lines.length * 18);
  return (
    <div className={`chart-tip ${tip.level}`} style={{ left: Math.max(4, left), top: Math.max(GEO.head + 2, top) }}>
      <b>
        {tip.level !== 'hint' && <span className="tip-mark">!</span>}
        {tip.title}
      </b>
      {tip.lines.map((t, i) => (
        <div key={i} className={i === tip.lines.length - 1 && tip.level !== 'hint' ? 'tip-foot' : undefined}>
          {t}
        </div>
      ))}
    </div>
  );
}

/** 無理な配置があるとき、譜面の右上に件数を出す（クリックで次の場所へ） */
function IssueBadge() {
  const doc = useEditor((s) => s.doc);
  const show = useCheck((s) => s.showIssues);
  if (!show) return null;
  const issues = issuesOf(doc);
  if (!issues.length) return null;
  const errors = issues.filter((i) => i.level === 'error').length;
  const warns = issues.length - errors;
  return (
    <button
      className={`issue-float ${errors ? 'error' : 'warn'}`}
      style={{ right: GEO.miniW + 10, top: GEO.head + 8 }}
      onClick={() => gotoNextIssue()}
      title={tr(
        '無理な配置（同時に叩けない・速すぎる連打など）。クリックで次の場所へ移ってチップを選びます。印にマウスを乗せると中身が出ます。一覧は右の「確かめる」',
        'Impossible patterns (hits that can\'t be played together, rolls that are too fast, and so on). Click to jump to the next one and select its chips. Hover a mark for details. The full list is under "Check" on the right',
      )}
    >
      <span className="tip-mark">!</span>
      {errors > 0 && <span>{tr(`叩けない ${errors}`, `Unplayable ${errors}`)}</span>}
      {warns > 0 && <span>{tr(`難しい ${warns}`, `Hard ${warns}`)}</span>}
      <span className="lbl">{tr('次へ ›', 'Next ›')}</span>
    </button>
  );
}

/**
 * 端での自動スクロール。at: 前にスクロールした時刻（画面の更新の速さによらず同じ速さにする）。
 * 押した所から 4px 以上動かしてから始める（端の近くでクリックしただけで譜面が流れないように）
 */
const autoScroll = { at: 0, x0: 0, y0: 0, armed: false };

function armAutoScroll(x: number, y: number) {
  autoScroll.x0 = x;
  autoScroll.y0 = y;
  autoScroll.armed = false;
}

function pointerMovedFromPress(x: number, y: number) {
  if (!autoScroll.armed && Math.hypot(x - autoScroll.x0, y - autoScroll.y0) > 4) autoScroll.armed = true;
}

/** ドラッグで譜面の上端・下端に寄せたら、その向きへスクロールする（端から遠いほど速い） */
function autoScrollWhileDragging(l: Local, now: number) {
  const d = l.drag;
  const on =
    d &&
    l.pointer &&
    autoScroll.armed &&
    (d.type === 'move' ||
      d.type === 'rubber' ||
      d.type === 'erase' ||
      d.type === 'end' ||
      d.type === 'velLine' ||
      d.type === 'velPencil' ||
      d.type === 'aim' ||
      (d.type === 'loop' && d.where === 'chart'));
  let v = 0;
  if (on) {
    const { y } = l.pointer!;
    if (y < GEO.head + 24) v = (GEO.head + 24 - y) / 6;
    else if (y > l.h - 16) v = -(y - (l.h - 16)) / 6;
  }
  if (v === 0) {
    autoScroll.at = 0;
    return;
  }
  // 60fps のときの1コマ分を 1 として、前のコマからの時間で掛ける（120Hz の画面で倍速にならないように）
  const frames = autoScroll.at ? Math.min(3, (now - autoScroll.at) / (1000 / 60)) : 1;
  autoScroll.at = now;
  const s = useEditor.getState();
  setView({ scrollBeat: Math.max(-2, s.view.scrollBeat + (v / s.view.pxPerBeat) * 4 * frames) });
  // マウスを止めていても、動かしているチップ・END・ループの端・範囲選択がスクロールに付いてくる
  dragFollowsView(l);
}

// ---- 描画 ---------------------------------------------------------------------

const shadeCache = new Map<string, string>();

/** 弱いチップほど暗くする（背景の色に寄せる） */
/**
 * シンバルのチョーク（握って止める所）の印。DTXManiaST の既定の「線でつなぎ、挟む形」と同じで、止める所に両はしから
 * 挟む三角を置き、止めるシンバルのチップから線を伸ばす（文字は使わない）
 */
function drawChokes(ctx: CanvasRenderingContext2D, g: Geom, chokes: readonly ChokeView[]) {
  for (const v of chokes) {
    const from = v.from ?? v.beat;
    if (v.beat < g.minBeat - 0.5 || from > g.maxBeat + 0.5) continue;
    const color = chipColor(v.lane, false);
    const cx = g.ox + laneCX(v.lane);
    const y = g.beatToY(v.beat);
    if (v.from !== null) {
      const top = Math.min(y, g.beatToY(v.from)) + GEO.chipH / 2;
      const bottom = Math.max(y, g.beatToY(v.from)) - GEO.chipH / 2;
      if (bottom > top) {
        ctx.globalAlpha = 0.85;
        ctx.fillStyle = color;
        ctx.fillRect(cx - 1.5, top, 3, bottom - top);
        ctx.globalAlpha = 1;
      }
    }
    drawChokeMark(ctx, cx, y, color, 1);
  }
}

/** チョークの印 1 つ（DTXManiaST と同じ、両はしから内へ向いた三角と、間を結ぶ細い線） */
function drawChokeMark(ctx: CanvasRenderingContext2D, cx: number, y: number, color: string, alpha: number) {
  ctx.globalAlpha = alpha;
  const hw = GEO.chipHW;
  const hh = GEO.chipH / 2 + 1;
  const tw = Math.max(5, Math.min(hw * 0.45, hh * 1.6));
  ctx.beginPath();
  for (const side of [-1, 1]) {
    const edge = cx + side * hw;
    ctx.moveTo(edge, y - hh);
    ctx.lineTo(edge - side * tw, y);
    ctx.lineTo(edge, y + hh);
    ctx.closePath();
  }
  ctx.fillStyle = color;
  ctx.fill();
  ctx.strokeStyle = 'rgba(11,14,19,.9)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillRect(cx - hw + tw, y - 1, (hw - tw) * 2, 2);
  ctx.globalAlpha = 1;
}

function shade(color: string, vel: number): string {
  if (vel >= 100) return color;
  const key = `${color}|${vel}`;
  let out = shadeCache.get(key);
  if (out) return out;
  const t = 0.3 + 0.7 * (vel / 100);
  const r = parseInt(color.slice(1, 3), 16);
  const gg = parseInt(color.slice(3, 5), 16);
  const b = parseInt(color.slice(5, 7), 16);
  const mix = (c: number, bg: number) => Math.round(bg + (c - bg) * t);
  out = `rgb(${mix(r, 11)},${mix(gg, 14)},${mix(b, 19)})`;
  shadeCache.set(key, out);
  return out;
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

function draw(ctx: CanvasRenderingContext2D, l: Local) {
  if (applyGeo(l.w)) l.mini = null;
  const s = useEditor.getState();
  const a = useAssist.getState();
  const side = useSidecar.getState();
  const doc = s.doc;
  const tempo = tempoOf(doc);
  const views = chipViews(doc);
  const px = s.view.pxPerBeat;
  const div = s.view.div;
  let scroll = s.view.scrollBeat;
  let playBeat: number | null = null;
  const sec = engine.heardSec();
  if (sec !== null) {
    playBeat = tempo.secToBeat(sec);
    if (s.view.follow) {
      scroll = playBeat - ((l.h - GEO.head - GEO.bottom) * FOLLOW_AT) / px;
      l.followScroll = scroll;
    }
  }
  viewport.follow = l.followScroll;
  const g = geom(l, scroll, px);
  const { ox } = g;
  const W = l.w;
  const H = l.h;
  const cw = chartWidth();

  ctx.setTransform(l.dpr, 0, 0, l.dpr, 0, 0);
  ctx.fillStyle = C.bg;
  ctx.fillRect(0, 0, W, H);

  // 列の背景
  ctx.fillStyle = '#0A0D11';
  ctx.fillRect(ox, GEO.head, GEO.loopW, H);
  ctx.fillStyle = C.col;
  ctx.fillRect(ox + GEO.loopW, GEO.head, GEO.bpmX - GEO.loopW, H);
  ctx.fillStyle = '#0D1116';
  ctx.fillRect(ox + GEO.bpmX, GEO.head, GEO.bpmW, H);
  for (let i = 0; i < 10; i++) {
    ctx.fillStyle = i % 2 === 0 ? C.laneA : C.laneB;
    ctx.fillRect(ox + GEO.laneX + i * GEO.laneW, GEO.head, GEO.laneW, H);
  }
  ctx.fillStyle = '#0D1116';
  ctx.fillRect(ox + GEO.bgmX, GEO.head, GEO.bgmW, H);
  // 特殊ノーツの列（種類ごと。少し明るい帯と縁で、ドラムのレーンと分ける）
  if (spKinds.length) {
    const bx = ox + GEO.spX;
    const bw = GEO.spW * spKinds.length;
    ctx.fillStyle = '#121620';
    ctx.fillRect(bx, GEO.head, bw, H);
    ctx.fillStyle = C.sep;
    for (let i = 1; i < spKinds.length; i++) ctx.fillRect(bx + i * GEO.spW - 0.5, GEO.head, 1, H);
    ctx.fillStyle = '#3A4554';
    ctx.fillRect(bx - 0.5, GEO.head, 1, H);
    ctx.fillRect(bx + bw - 0.5, GEO.head, 1, H);
  }
  ctx.fillStyle = C.sep;
  for (let i = 0; i <= 10; i++) ctx.fillRect(ox + GEO.laneX + i * GEO.laneW - 0.5, GEO.head, 1, H);
  ctx.fillRect(ox + GEO.bpmX - 0.5, GEO.head, 1, H);
  ctx.fillRect(ox + GEO.loopW - 0.5, GEO.head, 1, H);
  ctx.fillRect(ox + GEO.bgmX - 0.5, GEO.head, 1, H);
  ctx.fillRect(ox + GEO.bgmX + GEO.bgmW - 0.5, GEO.head, 1, H);

  // ループの範囲（列の背景だけ。印と線は最後に描く）
  if (a.loop && a.loop.b > a.loop.a) {
    const y0 = g.beatToY(a.loop.b);
    const y1 = g.beatToY(a.loop.a);
    ctx.fillStyle = a.loop.on ? 'rgba(255,199,104,.06)' : 'rgba(255,199,104,.025)';
    ctx.fillRect(ox + GEO.bpmX, y0, GEO.bgmX + GEO.bgmW - GEO.bpmX, y1 - y0);
  }

  // グリッド
  const firstM = tempo.locate(Math.max(0, g.minBeat)).m;
  const lastM = tempo.locate(Math.max(0, g.maxBeat)).m;
  const x0 = ox + GEO.bpmX;
  const x1 = ox + GEO.bgmX + GEO.bgmW;
  ctx.font = '10px "JetBrains Mono", ui-monospace, monospace';
  ctx.textBaseline = 'middle';
  const cursorM = tempo.locate(Math.max(0, s.cursorBeat)).m;
  const same = new Set(sameMeasures(doc, cursorM));
  const pinned = new Set(a.similarPin?.targets ?? []);
  for (let m = firstM; m <= lastM + 1 && m < 3600; m++) {
    const start = tempo.measureStart(m);
    const beats = tempo.measureBeats(m);
    const stepBeats = 4 / div;
    const stepPx = stepBeats * px;
    if (stepPx >= 5) {
      const steps = Math.ceil(beats / stepBeats - 1e-9);
      for (let k = 1; k < steps; k++) {
        const b = start + k * stepBeats;
        const onBeat = Math.abs(k * stepBeats - Math.round(k * stepBeats)) < 1e-9;
        const y = Math.round(g.beatToY(b)) + 0.5;
        if (y < GEO.head || y > H) continue;
        ctx.fillStyle = onBeat ? C.beat : C.grid;
        ctx.fillRect(x0, y, x1 - x0, 1);
      }
    } else if (px >= 6) {
      for (let k = 1; k < beats - 1e-9; k++) {
        const y = Math.round(g.beatToY(start + k)) + 0.5;
        if (y < GEO.head || y > H) continue;
        ctx.fillStyle = C.beat;
        ctx.fillRect(x0, y, x1 - x0, 1);
      }
    }
    const y = Math.round(g.beatToY(start));
    const yEnd = Math.round(g.beatToY(start + beats));
    // 似た小節（カーソルの小節と同じパターン）
    if (same.has(m) || pinned.has(m)) {
      ctx.fillStyle = pinned.has(m) ? 'rgba(255,199,104,.85)' : 'rgba(76,194,255,.7)';
      ctx.fillRect(ox + GUT_X + 4, yEnd + 2, 3, y - yEnd - 4);
    }
    if (y >= GEO.head - 2 && y <= H + 2) {
      ctx.fillStyle = C.measure;
      ctx.fillRect(x0, y - 1, x1 - x0, 2);
      ctx.fillStyle = m === cursorM ? '#C9D1DC' : C.text;
      ctx.textAlign = 'right';
      if (tabletGeo) {
        if (y - 8 > GEO.head && !measureBtnShown(g, tempo, m)) ctx.fillText(toMeasure(m), ox + GEO.bpmX - 4, y - 8);
      } else if (y - 8 > GEO.head) ctx.fillText(toMeasure(m), ox + GEO.bpmX - 4, y - 8);
    }
    // 小節長の変更
    const bl = doc.barLengths[m];
    if (bl !== undefined && y >= GEO.head && y <= H + 2) {
      ctx.fillStyle = C.amber;
      ctx.textAlign = 'left';
      ctx.fillText(meterLabel(bl), ox + GEO.bpmX + 4, y - 18);
    }
  }

  // 小節の生成の ✨（小節線ごと）。タブレット版は小節番号のボタン（✦ と番号。押すと小節のメニュー）
  if (tabletGeo) drawMeasureButtons(ctx, g, tempo, firstM, lastM, H, cursorM, l.pressM);
  else drawGenButtons(ctx, g, tempo, firstM, lastM, H, l.hover?.gen);

  // セクション（左端の色の帯と、始まりの札）
  if (side.sections.length) {
    const top = Math.max(0, g.minBeat);
    for (let i = 0; i < side.sections.length; i++) {
      const sc = side.sections[i];
      const b0 = tempo.measureStart(sc.m);
      const b1 = i + 1 < side.sections.length ? tempo.measureStart(side.sections[i + 1].m) : Infinity;
      if (b1 < top || b0 > g.maxBeat + 1) continue;
      const color = sectionColor(sc.name, side.sectionColors);
      const ya = g.beatToY(Math.min(b1, g.maxBeat + 2));
      const yb = g.beatToY(b0);
      ctx.globalAlpha = 0.75;
      ctx.fillStyle = color;
      ctx.fillRect(ox + GEO.bpmX - 5, Math.max(GEO.head, ya), 3, yb - Math.max(GEO.head, ya));
      ctx.globalAlpha = 1;
      if (yb > GEO.head + 16 && yb < H + 4) {
        ctx.font = '700 10px system-ui, sans-serif';
        const tw = ctx.measureText(sc.name).width + 12;
        roundRect(ctx, ox + GEO.bpmX + 4, yb - 17, tw, 14, 7);
        ctx.fillStyle = color + '40';
        ctx.fill();
        ctx.strokeStyle = color;
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.fillStyle = '#FFFFFF';
        ctx.textAlign = 'left';
        ctx.fillText(sc.name, ox + GEO.bpmX + 10, yb - 10);
        ctx.font = '10px "JetBrains Mono", ui-monospace, monospace';
      }
    }
  }

  // BPM（曲頭の #BPM と変化）。スマホは BPM の列が無いので、変化のチップを小節の列の札にする（drawChip）
  ctx.textAlign = 'left';
  ctx.font = '10px "JetBrains Mono", ui-monospace, monospace';
  for (const ev of phoneGeo ? [] : tempo.events) {
    const y = g.beatToY(ev.beat);
    if (y < GEO.head - 10 || y > H + 10) continue;
    ctx.fillStyle = C.amber;
    ctx.fillRect(ox + GEO.bpmX + 2, Math.round(y) - 1, GEO.bpmW - 4, 2);
    ctx.fillText(chipBpmLabel(ev.bpm), ox + GEO.bpmX + 4, y - 8);
  }

  // 原曲の打点と波形
  if (audioColsShown()) drawAudioCols(ctx, l, g, tempo, a, H);
  // エフェクトのカーブ（スペクトルの上）
  if (audioColsShown() && useFx.getState().open && !phoneGeo) drawFxCol(ctx, l, g, tempo, H);
  // BGA・動画の列
  if (bgaVisible()) {
    const bx = ox + bgaX();
    const bw = bgaW();
    ctx.fillStyle = '#0D1116';
    ctx.fillRect(bx, GEO.head, bw, H);
    ctx.fillStyle = C.sep;
    ctx.fillRect(bx - 0.5, GEO.head, 1, H);
    ctx.fillRect(bx + bw - 0.5, GEO.head, 1, H);
    for (let m = firstM; m <= lastM + 1 && m < 3600; m++) {
      const y = Math.round(g.beatToY(tempo.measureStart(m)));
      if (y < GEO.head || y > H) continue;
      ctx.fillStyle = C.measure;
      ctx.fillRect(bx, y - 1, bw, 2);
    }
  }

  const d = l.drag;
  // 範囲選択の間は、離したら選ばれるチップを選んだ色で見せる（押した角が画面の外に出ていても分かるように）
  const sel = new Set(d?.type === 'rubber' ? rubberSelection(l, g, d) : s.selection);
  const erasing = d?.type === 'erase' ? d.ids : null;
  const moving = d?.type === 'move' && d.moved && d.dBeat ? d : null;
  const visible = viewsInRange(views, g.minBeat - 0.5, g.maxBeat + 0.5);

  const velMode = useVel.getState().mode;
  const issueOn = useCheck.getState().showIssues;
  const issueIds = new Map<number, 'error' | 'warn'>();
  if (issueOn) {
    for (const is of issuesOf(doc)) {
      if (is.beat > g.maxBeat + 1 || is.beat < g.minBeat - 4) continue;
      for (const id of is.ids) if (issueIds.get(id) !== 'error') issueIds.set(id, is.level);
    }
  }
  const fs = useFind.getState();
  const found = fs.open && fs.results.length ? new Set(fs.results) : null;
  const current = fs.open && fs.index >= 0 ? fs.results[fs.index] : null;
  // フラム（同じレーンのすばやい2打）：先に鳴る1打目は細く描き、2打目には境目の線を引く
  const flams = flamRoles(doc);
  const spLay = specialLayout(doc);
  // エフェクト：かけた音のチップは右端に色の帯、エフェクトの編集ではかかる値も出す
  const fxS = useFx.getState().open ? fxSide() : null;
  const fxCurves = fxS ? sideBeats(fxS, tempo) : null;
  const drawChip = (v: ChipView, beat: number, col: number, alpha: number, selected: boolean) => {
    const y = g.beatToY(beat);
    if (v.sp !== undefined) {
      // 特殊ノーツ：種類の色に白い縁と丸い角。自動で鳴らすチップは白抜き（点線の縁）
      const k = spLay.kinds[spLay.col.get(v.sp) ?? -1];
      const color = k?.color ?? '#D7DCE3';
      const cx = ox + colCenter(col);
      const small = col === COL_BGM;
      if (small && GEO.bgmW === 0) return;
      const hw = small ? 11 : GEO.chipHW;
      const ch = small ? 8 : GEO.chipH;
      ctx.globalAlpha = alpha;
      roundRect(ctx, cx - hw, y - ch / 2, hw * 2, ch, ch / 2);
      if (v.auto) {
        ctx.fillStyle = color + '1F';
        ctx.fill();
        ctx.setLineDash([3, 2]);
        ctx.strokeStyle = color;
        ctx.lineWidth = 1.6;
        ctx.stroke();
        ctx.setLineDash([]);
      } else {
        ctx.fillStyle = shade(color, wavVel(doc, v.c.v));
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,.92)';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        // 列に分けているとき、行き先と違うレーンのチップには、そのレーンを小さく出す
        const lane = drumChannel(v.c.ch);
        if (isSpCol(col) && lane && k && k.dest !== v.c.ch && hw >= 12) {
          ctx.fillStyle = 'rgba(11,14,19,.85)';
          ctx.font = '700 8px "JetBrains Mono", ui-monospace, monospace';
          ctx.textAlign = 'center';
          ctx.fillText(DRUM_LANES[lane.lane].key, cx, y + 0.5);
        }
      }
      if (selected || issueIds.has(v.c.id) || found?.has(v.c.id)) {
        roundRect(ctx, cx - hw - 2.5, y - ch / 2 - 2.5, hw * 2 + 5, ch + 5, ch / 2 + 2);
        if (selected) {
          ctx.strokeStyle = '#4CC2FF';
          ctx.lineWidth = 2;
        } else if (issueIds.has(v.c.id)) {
          ctx.setLineDash([3, 2]);
          ctx.strokeStyle = issueIds.get(v.c.id) === 'error' ? '#FF5A61' : '#FFB547';
          ctx.lineWidth = 1.5;
        } else {
          ctx.strokeStyle = C.amber;
          ctx.lineWidth = current === v.c.id ? 2.4 : 1.4;
        }
        ctx.stroke();
        ctx.setLineDash([]);
      }
      ctx.globalAlpha = 1;
      return;
    }
    if (col >= 0) {
      const color = chipColor(col, v.alt);
      const cx = ox + laneCX(col);
      const role = flams.get(v.c.id);
      const hw = role === 'grace' ? GEO.graceHW : GEO.chipHW;
      const ch = GEO.chipH;
      ctx.globalAlpha = alpha;
      roundRect(ctx, cx - hw, y - ch / 2, hw * 2, ch, 3);
      if (v.kind === 'normal') {
        const vel = wavVel(doc, v.c.v);
        ctx.fillStyle = shade(color, vel);
        ctx.fill();
        if (role === 'main') {
          ctx.strokeStyle = 'rgba(11,14,19,.9)';
          ctx.lineWidth = 1;
          ctx.stroke();
        }
        if (vel <= 50) {
          // 弱いチップは縁取り（点線のフレーズ候補とは見分けられるよう実線）
          ctx.strokeStyle = color;
          ctx.lineWidth = 1;
          ctx.stroke();
        }
        if (velMode && px >= 16) {
          ctx.fillStyle = vel > 50 ? 'rgba(11,14,19,.85)' : '#E7EBF1';
          ctx.font = '600 8.5px "JetBrains Mono", ui-monospace, monospace';
          ctx.textAlign = 'center';
          ctx.fillText(String(vel), cx, y + 0.5);
        }
        if (v.alt) {
          // HHオープン・左バスドラムは中に印
          ctx.fillStyle = 'rgba(11,14,19,.75)';
          ctx.beginPath();
          ctx.arc(cx, y, 2.6, 0, Math.PI * 2);
          ctx.fill();
        }
        const fxi = chipFx(doc, v.c);
        if (fxi) {
          specTypes(fxi.spec).forEach((t, i) => {
            ctx.fillStyle = FX_COLORS[t];
            ctx.fillRect(cx + hw - 3.5 - i * 3, y - ch / 2 + 1.5, 2.5, ch - 3);
          });
        }
        if (fxCurves && fxS && px >= 10 && hw >= 12) {
          const lab = chipValueAt(fxCurves, col, beat, fxS.res);
          if (lab) {
            ctx.fillStyle = vel > 50 ? 'rgba(11,14,19,.88)' : '#E7EBF1';
            ctx.font = '600 8.5px "JetBrains Mono", ui-monospace, monospace';
            ctx.textAlign = 'left';
            ctx.fillText(lab.text, cx - hw + 3, y + 0.5);
          }
        }
      } else {
        ctx.fillStyle = v.kind === 'hidden' ? 'rgba(255,255,255,.04)' : 'rgba(255,255,255,.02)';
        ctx.fill();
        ctx.setLineDash(v.kind === 'hidden' ? [3, 2] : [1, 2]);
        ctx.strokeStyle = color;
        ctx.lineWidth = 1.2;
        ctx.stroke();
        ctx.setLineDash([]);
      }
      if (selected) {
        roundRect(ctx, cx - hw - 2, y - ch / 2 - 2, hw * 2 + 4, ch + 4, 4);
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 1.6;
        ctx.stroke();
      } else if (issueIds.has(v.c.id)) {
        // 無理な配置
        roundRect(ctx, cx - hw - 2, y - ch / 2 - 2, hw * 2 + 4, ch + 4, 4);
        ctx.setLineDash([3, 2]);
        ctx.strokeStyle = issueIds.get(v.c.id) === 'error' ? '#FF5A61' : '#FFB547';
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.setLineDash([]);
      }
      if (!selected && found?.has(v.c.id)) {
        // 検索で見つかったチップ
        roundRect(ctx, cx - hw - 2, y - ch / 2 - 2, hw * 2 + 4, ch + 4, 4);
        ctx.strokeStyle = C.amber;
        ctx.lineWidth = current === v.c.id ? 2.4 : 1.4;
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      return;
    }
    if (phoneGeo && col === COL_BPM) {
      drawBpmTag(ctx, ox, y, chipBpmLabel(tempo.bpmAt(beat + 1e-6)), alpha, selected);
      return;
    }
    const cx = ox + colCenter(col);
    ctx.globalAlpha = alpha;
    if (col === COL_BGA) {
      const w = bgaW() - 6;
      const info = bgaChannel(v.c.ch);
      const color = info?.movie ? '#B39DDB' : '#4DD0C0';
      const left = cx - w / 2;
      roundRect(ctx, left, y - 6, w, 12, 3);
      ctx.fillStyle = info?.swap ? color + '55' : color;
      ctx.fill();
      if (info?.swap) {
        ctx.strokeStyle = color;
        ctx.lineWidth = 1;
        ctx.stroke();
      }
      ctx.fillStyle = info?.swap ? '#E7EBF1' : '#0B0E13';
      ctx.font = '600 9px "JetBrains Mono", ui-monospace, monospace';
      ctx.textAlign = 'left';
      ctx.fillText(bgaChipLabel(v.c.ch, v.c.v), left + 4, y + 0.5);
      if (useBga.getState().wide && !info?.movie) {
        const mat = materials(doc).find((m2) => m2.kind === 'bmp' && m2.no === v.c.v);
        const img = mat ? thumb(mat.path) : null;
        if (img) {
          const th = 26;
          const tw = Math.min(46, (img.width / Math.max(1, img.height)) * th);
          ctx.drawImage(img, left + w - tw - 2, y - th - 7, tw, th);
          ctx.strokeStyle = 'rgba(255,255,255,.25)';
          ctx.lineWidth = 1;
          ctx.strokeRect(left + w - tw - 2 + 0.5, y - th - 7 + 0.5, tw - 1, th - 1);
        }
      }
      if (selected) {
        roundRect(ctx, left - 2, y - 8, w + 4, 16, 4);
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 1.4;
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      return;
    }
    if (col === COL_BGM) {
      if (GEO.bgmW === 0) {
        ctx.globalAlpha = 1;
        return;
      }
      roundRect(ctx, cx - 11, y - 4, 22, 8, 2);
      ctx.fillStyle = v.c.ch === 1 ? C.bgm : v.c.ch === CH.FILLIN ? C.amber : v.c.ch === CH.FILLIN_SOUND ? '#F48FB1' : C.se;
      ctx.fill();
    } else {
      ctx.beginPath();
      ctx.moveTo(ox + GEO.bpmX + GEO.bpmW - 9, y - 5);
      ctx.lineTo(ox + GEO.bpmX + GEO.bpmW - 4, y);
      ctx.lineTo(ox + GEO.bpmX + GEO.bpmW - 9, y + 5);
      ctx.lineTo(ox + GEO.bpmX + GEO.bpmW - 14, y);
      ctx.closePath();
      ctx.fillStyle = C.amber;
      ctx.fill();
    }
    if (selected) {
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 1.4;
      ctx.strokeRect(cx - 13, y - 6, 26, 12);
    }
    ctx.globalAlpha = 1;
  };

  // フレーズ候補：範囲の今のチップは薄く、候補は点線で
  const ph = usePhrase.getState();
  const phCand = ph.open ? (ph.cands[ph.index] ?? null) : null;
  // 小節の生成：入れると消えるチップは薄く（× は後で描く）
  const gv = genView(doc);
  const genRemove = gv && gv.plan.remove.length ? new Set(gv.plan.remove) : null;
  // シンバルのチョーク（チップより下に描く。線はチップの下にもぐる）
  drawChokes(ctx, g, chokeViews(doc));
  for (const v of visible) {
    if (erasing?.has(v.c.id)) continue;
    const selected = sel.has(v.c.id);
    const replaced = (phCand && v.col >= 0 && v.kind === 'normal' && v.c.m >= ph.from && v.c.m <= ph.to) || genRemove?.has(v.c.id);
    drawChip(v, v.beat, v.col, replaced ? 0.22 : moving && selected ? 0.25 : 1, selected && !moving);
  }
  if (ph.open) {
    const tm = tempoOf(doc);
    const y0 = g.beatToY(tm.measureStart(ph.from));
    const y1 = g.beatToY(tm.measureStart(ph.to + 1));
    const top = Math.min(y0, y1);
    const bottom = Math.max(y0, y1);
    ctx.fillStyle = 'rgba(160,140,240,.06)';
    ctx.fillRect(ox + GEO.laneX, top, GEO.laneW * DRUM_LANES.length, bottom - top);
    ctx.strokeStyle = 'rgba(160,140,240,.55)';
    ctx.setLineDash([4, 3]);
    ctx.lineWidth = 1;
    ctx.strokeRect(ox + GEO.laneX + 0.5, top + 0.5, GEO.laneW * DRUM_LANES.length - 1, bottom - top - 1);
    ctx.setLineDash([]);
  }
  if (phCand) {
    const tm = tempoOf(doc);
    for (const n of phCand.notes) {
      const info = drumChannel(n.ch);
      if (!info) continue;
      const beat = tm.beatOf(n.m, n.f);
      if (beat < g.minBeat - 0.5 || beat > g.maxBeat + 0.5) continue;
      const y = g.beatToY(beat);
      const cx = ox + laneCX(info.lane);
      const alt = info.alt || n.rim === true;
      const color = chipColor(info.lane, alt);
      roundRect(ctx, cx - GEO.chipHW, y - GEO.chipH / 2, GEO.chipHW * 2, GEO.chipH, 3);
      ctx.fillStyle = color + '40';
      ctx.fill();
      ctx.setLineDash([3, 2]);
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.setLineDash([]);
      if (alt) {
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(cx, y, 2.4, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // TAB補完：打った小節の続きを点線で
  const ghost = visibleGhost();
  if (ghost) drawGhost(ctx, g, ghost, tempoOf(doc), rimWavs(doc));
  // 小節の生成：案の点線と、いまの譜面との違い
  if (gv) drawGenPreview(ctx, g, gv, tempo, visible, rimWavs(doc));
  else if (useMeasureGen.getState().open) drawGenRange(ctx, g, tempo);
  // ✨ を指しているときは、生成する小節を薄く示す
  if (l.hover?.gen !== undefined && !d) {
    const ya = g.beatToY(tempo.measureStart(l.hover.gen + 1));
    const yb = g.beatToY(tempo.measureStart(l.hover.gen));
    ctx.fillStyle = 'rgba(255,199,104,.06)';
    ctx.fillRect(ox + GEO.laneX, ya, GEO.laneW * DRUM_LANES.length, yb - ya);
  }

  // 無理な配置の印（小節番号の列）
  if (issueOn) {
    ctx.font = '700 10px system-ui, sans-serif';
    ctx.textAlign = 'center';
    let lastY = Infinity;
    for (const is of issuesOf(doc)) {
      if (is.beat < g.minBeat - 0.5 || is.beat > g.maxBeat + 0.5) continue;
      const y = g.beatToY(is.beat);
      if (Math.abs(y - lastY) < 12) continue;
      lastY = y;
      const color = is.level === 'error' ? '#FF5A61' : '#FFB547';
      ctx.fillStyle = color;
      ctx.beginPath();
      const tx = ox + GUT_X + 10;
      ctx.moveTo(tx, y - 6);
      ctx.lineTo(tx + 7, y + 5);
      ctx.lineTo(tx - 7, y + 5);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#0B0E13';
      ctx.fillText('!', tx, y + 1.5);
    }
  }

  // 移動中のプレビュー
  if (moving) {
    const dB = moving.dBeat!.n / moving.dBeat!.d;
    for (const v of views) {
      if (!sel.has(v.c.id)) continue;
      const col = v.col >= 0 && v.sp === undefined ? (shiftLane(v.col, moving.dLane) ?? -99) : v.col;
      if (col === -99) continue;
      drawChip(v, v.beat + dB, col, 0.9, true);
    }
  }

  // ベロシティのレーン
  if (velMode) drawVelLanes(ctx, g, H, sel, d);
  else drawVelBubble(ctx, g, sel, H, W);

  // 置く位置のプレビュー（フラムなら2打）。スマホで狙っている間は、そのレーンを薄く光らせる
  const hv = l.hover;
  if (hv && hv.pos && hv.sp !== undefined && !d) {
    // 特殊ノーツの列：置く位置（種類の色の丸いチップ）
    const i = spKinds.findIndex((k) => k.id === hv.sp);
    if (i >= 0) {
      const cx = ox + GEO.spX + i * GEO.spW + GEO.spW / 2;
      const y = g.beatToY(tempo.beatOf(hv.pos.m, hv.pos.f));
      ctx.globalAlpha = 0.4;
      roundRect(ctx, cx - GEO.chipHW, y - GEO.chipH / 2, GEO.chipHW * 2, GEO.chipH, GEO.chipH / 2);
      ctx.fillStyle = spKinds[i].color;
      ctx.fill();
      ctx.globalAlpha = 1;
    }
  } else if (hv && hv.pos && hv.lane >= 0 && (!d || d.type === 'aim')) {
    const color = chipColor(hv.lane, hv.alt);
    const cx = ox + laneCX(hv.lane);
    if (d?.type === 'aim') {
      ctx.globalAlpha = 0.08;
      ctx.fillStyle = color;
      ctx.fillRect(cx - GEO.laneW / 2, GEO.head, GEO.laneW, H - GEO.head);
      ctx.globalAlpha = 1;
    }
    const spot = hv.flam ? flamSpot(tempo, hv.pos, flamOptions()) : null;
    const ghostAt = (p: Pos, alpha: number, edge: boolean, hw = GEO.chipHW) => {
      const y = g.beatToY(tempo.beatOf(p.m, p.f));
      ctx.globalAlpha = alpha;
      roundRect(ctx, cx - hw, y - GEO.chipH / 2, hw * 2, GEO.chipH, 3);
      ctx.fillStyle = color;
      ctx.fill();
      if (edge) {
        // 重なった2打の境目
        ctx.globalAlpha = 0.9;
        ctx.strokeStyle = C.bg;
        ctx.lineWidth = 1;
        ctx.stroke();
      }
      return y;
    };
    if (spot) {
      ghostAt(spot.grace, 0.3, false, GEO.graceHW);
      const y = ghostAt(spot.main, 0.46, true);
      ctx.globalAlpha = 0.85;
      ctx.font = '600 9px system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillStyle = C.amber;
      ctx.fillText(tr(`フラム 1/${spot.div}`, `Flam 1/${spot.div}`), cx + 21, y + 0.5);
    } else if (hv.alt && canChoke(hv.lane)) {
      // Shift を押しているシンバルのレーンは、チョークを置く
      drawChokeMark(ctx, cx, g.beatToY(tempo.beatOf(hv.pos.m, hv.pos.f)), color, 0.55);
    } else {
      ghostAt(hv.pos, 0.38, false);
    }
    ctx.globalAlpha = 1;
  }

  // 範囲選択（押した角は譜面に付いてくる）
  if (d?.type === 'rubber') {
    const [rx0, ry0, rx1, ry1] = rubberRect(l, g, d);
    const xa = Math.min(rx0, rx1);
    const ya = Math.min(ry0, ry1);
    ctx.fillStyle = 'rgba(76,194,255,.08)';
    ctx.fillRect(xa, ya, Math.abs(rx1 - rx0), Math.abs(ry1 - ry0));
    ctx.strokeStyle = 'rgba(76,194,255,.7)';
    ctx.lineWidth = 1;
    ctx.strokeRect(xa + 0.5, ya + 0.5, Math.abs(rx1 - rx0), Math.abs(ry1 - ry0));
  }
  // 曲の終わり（END）。その先は暗く
  const endBeat = endBeatOf(doc);
  if (endBeat !== null) drawSongEnd(ctx, g, H, cw, endBeat, tempo.beatToSec(endBeat), songEndReason(doc), d?.type === 'end');

  // ループ（帯・A と B の印・線）
  drawLoop(ctx, g, H, cw, a);

  // 再生を始める位置（▶）。小節番号の列か波形の上では、クリックしたときの位置を薄く出す
  const hs = hv?.start;
  if (hs !== undefined && !d && Math.abs(hs - s.cursorBeat) > 1e-6) {
    const y = Math.round(g.beatToY(hs)) + 0.5;
    ctx.strokeStyle = 'rgba(76,194,255,.45)';
    ctx.setLineDash([3, 4]);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(ox + GEO.bpmX, y);
    ctx.lineTo(ox + cw, y);
    ctx.stroke();
    ctx.setLineDash([]);
    drawStartTag(ctx, ox, y, 0.45);
  }
  {
    const y = Math.round(g.beatToY(s.cursorBeat)) + 0.5;
    if (y >= GEO.head && y <= H) {
      ctx.strokeStyle = C.accent;
      ctx.globalAlpha = playBeat !== null ? 0.5 : 0.9;
      // スマホは細い点線だと見つけにくいので、実線（デザインのとおり）
      ctx.setLineDash(phoneGeo ? [] : [6, 3]);
      ctx.lineWidth = phoneGeo ? 2 : 1.2;
      ctx.beginPath();
      ctx.moveTo(ox + GEO.bpmX, y);
      ctx.lineTo(ox + cw, y);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.globalAlpha = 1;
      drawStartTag(ctx, ox, y, playBeat !== null ? 0.6 : 1);
    }
  }

  // 再生位置
  if (playBeat !== null) {
    const y = Math.round(g.beatToY(playBeat));
    ctx.fillStyle = a.inputMode === 'rec' ? '#FF5A61' : C.playhead;
    ctx.fillRect(ox + GEO.loopW, y - 1, cw - GEO.loopW, 2);
    ctx.shadowColor = ctx.fillStyle as string;
    ctx.shadowBlur = 8;
    ctx.fillRect(ox + GEO.laneX, y - 1, GEO.laneW * 10, 2);
    ctx.shadowBlur = 0;
  }

  // レーン名
  ctx.fillStyle = '#0E1217';
  ctx.fillRect(0, 0, W, GEO.head);
  ctx.fillStyle = C.sep;
  ctx.fillRect(0, GEO.head - 1, W, 1);
  ctx.font = '600 11px "JetBrains Mono", ui-monospace, monospace';
  ctx.textAlign = 'center';
  ctx.fillStyle = C.text;
  if (phoneGeo) {
    // スマホ：小節の列の見出しと、レーン名（太く）
    ctx.font = '10px system-ui, sans-serif';
    ctx.fillStyle = C.dim;
    ctx.fillText(tr('小節', 'Bar'), ox + GEO.bpmX / 2, GEO.head / 2);
    ctx.font = `700 ${GEO.laneW <= 32 ? 10.5 : 11}px "JetBrains Mono", ui-monospace, monospace`;
  } else {
    ctx.fillText('BPM', ox + GEO.bpmX + GEO.bpmW / 2, GEO.head / 2);
    ctx.font = '700 8px "JetBrains Mono", ui-monospace, monospace';
    ctx.fillStyle = a.loop?.on ? C.loop : '#8D7A55';
    ctx.fillText('A', ox + GEO.loopW / 2, GEO.head / 2 + 6);
    ctx.fillText('B', ox + GEO.loopW / 2, GEO.head / 2 - 5);
    ctx.font = '600 11px "JetBrains Mono", ui-monospace, monospace';
  }
  ctx.fillStyle = C.text;
  const ms = new Set(a.mute);
  const ss = new Set(a.solo);
  DRUM_LANES.forEach((lane, i) => {
    const cx = ox + laneCX(i);
    const silent = ss.size > 0 ? !ss.has(i) : ms.has(i);
    ctx.fillStyle = lane.color;
    ctx.globalAlpha = silent ? 0.3 : 1;
    ctx.fillText(lane.key, cx, GEO.head / 2);
    ctx.globalAlpha = 1;
    if (ss.has(i)) {
      ctx.fillStyle = C.amber;
      ctx.fillRect(cx - 8, GEO.head - 4, 16, 2);
    }
  });
  // 特殊ノーツの列：種類のコード（色）と行き先（→HT）。押すと種類の設定
  spKinds.forEach((k, i) => {
    const cx = ox + GEO.spX + i * GEO.spW + GEO.spW / 2;
    const two = GEO.head >= 28;
    ctx.font = `700 ${GEO.spW < 32 ? 9.5 : 11}px "JetBrains Mono", ui-monospace, monospace`;
    ctx.fillStyle = k.color;
    ctx.fillText(k.code, cx, two ? GEO.head / 2 - 5 : GEO.head / 2);
    if (two) {
      const t = `→${destCode(k.dest)}`;
      const dc = k.dest === 'auto' ? C.se : voiceColor(k.dest);
      ctx.font = '600 8.5px "JetBrains Mono", ui-monospace, monospace';
      const tw = ctx.measureText(t).width;
      roundRect(ctx, cx - tw / 2 - 3, GEO.head / 2 + 1.5, tw + 6, 11, 3);
      ctx.fillStyle = dc + '2E';
      ctx.fill();
      ctx.fillStyle = dc;
      ctx.fillText(t, cx, GEO.head / 2 + 7.5);
    }
  });
  ctx.font = '600 8px "JetBrains Mono", ui-monospace, monospace';
  ctx.fillStyle = C.text;
  if (GEO.bgmW > 0) {
    ctx.fillText('BGM', ox + GEO.bgmX + GEO.bgmW / 2, GEO.head / 2 - 5);
    ctx.fillText('SE', ox + GEO.bgmX + GEO.bgmW / 2, GEO.head / 2 + 5);
  }
  if (bgaVisible()) {
    ctx.font = '600 10px "JetBrains Mono", ui-monospace, monospace';
    ctx.fillStyle = '#4DD0C0';
    ctx.fillText('BGA', ox + bgaX() + bgaW() / 2, GEO.head / 2);
  }
  if (audioColsShown() && phoneGeo) {
    // スマホ：見出しは1段（打点・波形）。打点の5種は色で見分ける
    ctx.font = '10px system-ui, sans-serif';
    ctx.fillStyle = '#A3ADBB';
    ctx.fillText(tr('打点', 'Hits'), ox + GEO.hitsX + GEO.hitsW / 2, GEO.head / 2);
    if (GEO.waveW > 0) ctx.fillText(a.waveMode === 'spec' ? tr('スペクトル', 'Spectrum') : tr('波形', 'Wave'), ox + GEO.waveX + GEO.waveW / 2, GEO.head / 2);
  } else if (audioColsShown()) {
    ctx.font = '9px system-ui, sans-serif';
    ctx.fillStyle = '#A3ADBB';
    // 譜面のチップと原曲の打点がずれていれば、見出しの代わりにずれを出す（クリックで直し方）
    const bgmH = bgmSource(doc);
    const badge = bgmH ? offsetBadge(tempo.beatToSec(g.yToBeat(H)) - bgmH.sec, tempo.beatToSec(g.yToBeat(GEO.head)) - bgmH.sec) : null;
    if (badge) {
      const bx = ox + GEO.hitsX + GEO.hitsW / 2;
      ctx.font = '600 9px system-ui, sans-serif';
      const tw = ctx.measureText(badge).width;
      ctx.fillStyle = 'rgba(255,199,104,.16)';
      roundRect(ctx, bx - tw / 2 - 5, 1.5, tw + 10, 13, 6.5);
      ctx.fill();
      ctx.fillStyle = C.amber;
      ctx.fillText(badge, bx, 8);
    } else {
      ctx.fillText(tabletGeo ? tr('打点 ⓘ', 'Hits ⓘ') : tr('原曲の打点 ⓘ', 'Hits ⓘ'), ox + GEO.hitsX + GEO.hitsW / 2, 8);
    }
    const dr = useDrums.getState();
    if (readyDrums()) {
      // ドラムの採譜モデルの5種
      ctx.font = '600 8px "JetBrains Mono", ui-monospace, monospace';
      drawHitLegend(ctx, ox, hitLanes(true), DRUM_CLASSES.map((k) => ({ label: k, color: DRUM_COL[k] })));
    } else if (dr.enabled && dr.status === 'loading') {
      ctx.font = '9px system-ui, sans-serif';
      ctx.fillStyle = C.amber;
      const cx = ox + GEO.hitsX + GEO.hitsW / 2;
      const pct = `${Math.round(dr.progress * 100)}%`;
      const text = dr.stage === 'run' ? tr(`採譜中 ${pct}`, `Scanning ${pct}`) : tr('採譜の準備…', 'Preparing…');
      const rows = ctx.measureText(text).width > GEO.hitsW - 2 ? hitRowsY() : null;
      if (!rows) ctx.fillText(text, cx, HIT_ROW_Y);
      else {
        // 列が細い（タブレット）：2 段に分けて、列からはみ出さない
        const [a, b] = dr.stage === 'run' ? [tr('採譜中', 'Scan'), pct] : [tr('採譜の', 'Getting'), tr('準備…', 'ready…')];
        ctx.fillText(a, cx, rows[0]);
        ctx.fillText(b, cx, rows[1]);
      }
    } else {
      ctx.font = '600 10px system-ui, sans-serif';
      drawHitLegend(
        ctx,
        ox,
        hitLanes(false),
        (['low', 'mid', 'high'] as const).map((b, i) => ({ label: [tr('低', 'Lo'), tr('中', 'Mid'), tr('高', 'Hi')][i], color: C[b] })),
      );
    }
    ctx.font = '10px system-ui, sans-serif';
    ctx.fillStyle = C.text;
    // BGA の列が波形の上に重なっているときは、見えている所の真ん中に出す
    const waveRight = bgaVisible() && bgaX() < fullW() ? Math.max(GEO.waveX + 40, bgaX() - 2) : GEO.waveX + waveColW();
    const narrowWave = waveRight - GEO.waveX < 80;
    if (useFx.getState().open) drawFxHeader(ctx, ox, waveRight);
    else if (waveColW() <= 0) {
      // タブレットの縦で波形の列を畳んでいる：見出しも出さない
    } else if (a.waveMode === 'spec') drawSpecHeader(ctx, ox, waveRight, a);
    else ctx.fillText(narrowWave ? tr('波形 ⇄', 'Wave ⇄') : tr('原曲の波形 ⇄', 'Original wave ⇄'), ox + (GEO.waveX + waveRight) / 2, GEO.head / 2);
  }

  if (velMode) {
    ctx.font = '600 10px system-ui, sans-serif';
    ctx.textAlign = 'center';
    useVel.getState().lanes.forEach((lane, i) => {
      const def = DRUM_LANES[lane];
      const cx = ox + velLaneX(i) + GEO.velW / 2;
      ctx.font = '600 10px "JetBrains Mono", ui-monospace, monospace';
      ctx.fillStyle = def.color;
      ctx.fillText(`${def.key}`, cx, GEO.head / 2 - 6);
      ctx.font = '9px system-ui, sans-serif';
      ctx.fillStyle = C.text;
      ctx.fillText(tr('ベロシティ', 'Velocity'), cx, GEO.head / 2 + 7);
    });
  }

  if (phoneGeo) drawMiniStrip(ctx, l, g, playBeat);
  else drawMinimap(ctx, l, g, playBeat, a);

  if (l.ring) drawPressRing(ctx, l.ring);
  // 入力パッドのレーンを譜面のレーンの真下にそろえる
  if (tabletGeo) publishLanes(ctx.canvas.getBoundingClientRect().left + ox + GEO.laneX, GEO.laneW);
}

let hatchPat: CanvasPattern | null = null;

/** 曲の終わりより先に重ねる斜線 */
function hatch(ctx: CanvasRenderingContext2D): CanvasPattern | null {
  if (hatchPat) return hatchPat;
  const c = document.createElement('canvas');
  c.width = 10;
  c.height = 10;
  const m = c.getContext('2d');
  if (!m) return null;
  m.strokeStyle = 'rgba(255,255,255,.045)';
  m.lineWidth = 1;
  m.beginPath();
  for (const o of [-10, 0, 10]) {
    m.moveTo(o, 10);
    m.lineTo(o + 10, 0);
  }
  m.stroke();
  hatchPat = ctx.createPattern(c, 'repeat');
  return hatchPat;
}

/**
 * 曲の終わり（END）：その先（上）を暗くして斜線、白い線、小節番号の列に「END」の札（線から下げる。ドラッグで動かす）、
 * 線の上に時刻と、どう決まっているか
 */
function drawSongEnd(
  ctx: CanvasRenderingContext2D,
  g: Geom,
  H: number,
  cw: number,
  endBeat: number,
  endSec: number,
  why: 'set' | 'audio' | 'video' | 'chips',
  active: boolean,
) {
  const { ox } = g;
  const y = Math.round(g.beatToY(endBeat));
  // ループの帯と ✨ の列はそのまま（小節番号の列から右）
  const left = ox + GUT_X;
  const w = cw - GUT_X;
  const bottom = Math.min(H, y - 1);
  if (bottom > GEO.head) {
    ctx.fillStyle = 'rgba(4,6,9,.55)';
    ctx.fillRect(left, GEO.head, w, bottom - GEO.head);
    const pat = hatch(ctx);
    if (pat) {
      ctx.fillStyle = pat;
      ctx.fillRect(left, GEO.head, w, bottom - GEO.head);
    }
  }
  if (y < GEO.head - END_TAG_H || y > H + 2) return;
  ctx.fillStyle = active ? '#FFFFFF' : 'rgba(231,235,241,.88)';
  ctx.fillRect(left, y - 1, w, 2);
  const tx = ox + GUT_X + 2;
  const tw = GEO.bpmX - GUT_X - 4;
  roundRect(ctx, tx, y - 1, tw, END_TAG_H, 2);
  ctx.fillStyle = active ? '#FFFFFF' : '#E7EBF1';
  ctx.fill();
  ctx.fillStyle = '#0B0E13';
  ctx.font = '700 9px "JetBrains Mono", ui-monospace, monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('END', tx + tw / 2, y - 1 + END_TAG_H / 2 + 0.5);
  if (y - 9 > GEO.head + 4) {
    const label = tr(`曲の終わり ${formatTime(endSec, false)}`, `Song end ${formatTime(endSec, false)}`);
    const lx = ox + GEO.laneX + 6;
    ctx.textAlign = 'left';
    ctx.font = '600 10px system-ui, sans-serif';
    ctx.fillStyle = '#E7EBF1';
    ctx.fillText(label, lx, y - 9);
    const how = endHow(why);
    if (how) {
      const lw = ctx.measureText(label).width;
      ctx.font = '10px system-ui, sans-serif';
      ctx.fillStyle = '#A3ADBB';
      ctx.fillText(`· ${how}`, lx + lw + 6, y - 9);
    }
  }
}

/** 再生を始める位置の印（小節番号の列の左） */
function drawStartTag(ctx: CanvasRenderingContext2D, ox: number, y: number, alpha: number) {
  const x = ox + GEO.bpmX - 1;
  // タブレット版は指で見つけやすいように大きく
  const w = tabletGeo ? 13 : 9;
  const h = tabletGeo ? 8 : 6;
  ctx.globalAlpha = alpha;
  ctx.fillStyle = C.accent;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x - w, y - h);
  ctx.lineTo(x - w, y + h);
  ctx.closePath();
  ctx.fill();
  ctx.globalAlpha = 1;
}

/** ループ：左端の帯に範囲と A・B の印、譜面に A・B の線。A だけ・B だけのときは、その印と点線 */
function drawLoop(ctx: CanvasRenderingContext2D, g: Geom, H: number, cw: number, a: AssistState) {
  const { ox } = g;
  const loop = a.loop && a.loop.b > a.loop.a ? a.loop : null;
  const mark = loop ? null : a.loopMark;
  if (!loop && !mark) return;
  // A・B の印（A は線の下、B は線の上。重ならない）
  ctx.font = '700 9px "JetBrains Mono", ui-monospace, monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const tab = (y: number, label: string, below: boolean, col: string) => {
    if (phoneGeo) {
      // スマホ：小節の列の左に小さな丸（掴むのは上下 12px の帯）
      if (y + 8 < GEO.head || y - 8 > H) return;
      ctx.beginPath();
      ctx.arc(ox + 7, y, 7, 0, Math.PI * 2);
      ctx.fillStyle = col;
      ctx.fill();
      ctx.font = '700 9px "JetBrains Mono", ui-monospace, monospace';
      ctx.fillStyle = '#1B1407';
      ctx.fillText(label, ox + 7, y + 0.5);
      return;
    }
    if (tabletGeo) {
      // タブレット版：線の上に丸いつまみ（指で掴みやすく）
      if (y + 12 < GEO.head || y - 12 > H) return;
      ctx.beginPath();
      ctx.arc(ox + 10, y, 11, 0, Math.PI * 2);
      ctx.fillStyle = col;
      ctx.fill();
      ctx.font = '700 11px "JetBrains Mono", ui-monospace, monospace';
      ctx.fillStyle = '#1A1408';
      ctx.fillText(label, ox + 10, y + 0.5);
      return;
    }
    const ty = below ? y : y - 13;
    if (ty + 13 < GEO.head || ty > H) return;
    roundRect(ctx, ox + 1, ty, GEO.loopW - 2, 13, 2);
    ctx.fillStyle = col;
    ctx.fill();
    ctx.fillStyle = '#1A1408';
    ctx.fillText(label, ox + GEO.loopW / 2, ty + 7);
  };
  if (mark) {
    // 片方だけ：もう片方を決めるまでループしないので、線は点線
    const y = g.beatToY(mark.beat);
    if (y < GEO.head - 14 || y > H + 14) return;
    if (y >= GEO.head && y <= H) {
      ctx.strokeStyle = C.loop;
      ctx.lineWidth = 1;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.moveTo(ox, Math.round(y));
      ctx.lineTo(ox + cw, Math.round(y));
      ctx.stroke();
      ctx.setLineDash([]);
    }
    tab(y, mark.side === 'a' ? 'A' : 'B', mark.side === 'a', C.loop);
    return;
  }
  if (!loop) return;
  const yB = g.beatToY(loop.b);
  const yA = g.beatToY(loop.a);
  if (yA < GEO.head - 14 || yB > H + 14) return;
  const on = loop.on;
  const col = on ? C.loop : 'rgba(255,199,104,.45)';
  // 帯の範囲（スマホは小節の列の左の細い帯）
  const top = Math.max(GEO.head, yB);
  const bottom = Math.min(H, yA);
  if (bottom > top) {
    ctx.fillStyle = phoneGeo ? (on ? 'rgba(255,199,104,.6)' : 'rgba(255,199,104,.25)') : on ? 'rgba(255,199,104,.35)' : 'rgba(255,199,104,.12)';
    if (phoneGeo) ctx.fillRect(ox + 5, top, 4, bottom - top);
    else ctx.fillRect(ox + 2, top, GEO.loopW - 4, bottom - top);
  }
  // 線
  ctx.fillStyle = col;
  for (const y of [yA, yB]) {
    if (y < GEO.head || y > H) continue;
    ctx.fillRect(ox, Math.round(y) - 0.5, cw, 1);
  }
  tab(yA, 'A', true, col);
  tab(yB, 'B', false, col);
}

// ---- ベロシティ -----------------------------------------------------------------------

function drawVelLanes(ctx: CanvasRenderingContext2D, g: Geom, H: number, sel: Set<number>, d: Drag | null) {
  const v = useVel.getState();
  const doc = useEditor.getState().doc;
  const views = viewsInRange(chipViews(doc), g.minBeat - 0.5, g.maxBeat + 0.5);
  const bw = velBarW();
  ctx.textBaseline = 'middle';
  v.lanes.forEach((lane, i) => {
    const x = g.ox + velLaneX(i);
    const bx = x + VEL_PAD;
    ctx.fillStyle = '#0D1015';
    ctx.fillRect(x, GEO.head, GEO.velW, H);
    ctx.fillStyle = C.sep;
    ctx.fillRect(x - 0.5, GEO.head, 1, H);
    ctx.fillRect(x + GEO.velW - 0.5, GEO.head, 1, H);
    ctx.fillStyle = 'rgba(255,255,255,.05)';
    ctx.fillRect(Math.round(bx + bw * 0.5), GEO.head, 1, H);
    ctx.fillRect(Math.round(bx + bw), GEO.head, 1, H);
    ctx.font = '9px "JetBrains Mono", ui-monospace, monospace';
    ctx.textAlign = 'left';
    for (const cv of views) {
      if (cv.col !== lane || cv.kind !== 'normal') continue;
      // 棒はチップと同じ色（HH のレーンならクローズは水色、オープンはシルバー）
      const color = chipColor(lane, cv.alt);
      const y = g.beatToY(cv.beat);
      if (y < GEO.head - 6 || y > H + 6) continue;
      const vel = wavVel(doc, cv.c.v);
      const selected = sel.has(cv.c.id);
      const w = (bw * vel) / 100;
      ctx.globalAlpha = selected ? 1 : 0.7;
      ctx.fillStyle = color;
      ctx.fillRect(bx, y - 1.5, w, 3);
      ctx.beginPath();
      ctx.arc(bx + w, y, selected ? 4 : 3, 0, Math.PI * 2);
      ctx.fill();
      if (selected) {
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 1.2;
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      const prop = v.proposal?.get(cv.c.id);
      if (prop !== undefined) {
        const pw = (bw * prop) / 100;
        ctx.setLineDash([3, 2]);
        ctx.strokeStyle = C.amber;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(bx, y + 4);
        ctx.lineTo(bx + pw, y + 4);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = C.amber;
        ctx.fillRect(bx + pw - 1, y + 2, 2, 5);
      }
      if (g.px >= 12) {
        ctx.fillStyle = selected ? '#E7EBF1' : '#8B95A4';
        ctx.fillText(String(prop ?? vel), bx + Math.max(w, prop !== undefined ? (bw * prop) / 100 : 0) + 6, y - (prop !== undefined ? 3 : 0));
      }
    }
  });
  if (d?.type === 'velLine') {
    const x = g.ox + velLaneX(d.idx) + VEL_PAD;
    const xa = x + (bw * d.v0) / 100;
    const xb = x + (bw * d.v1) / 100;
    // 始めは譜面に付いてくる（スクロールで画面の外に出ることもある）
    const y0 = g.beatToY(d.b0);
    ctx.setLineDash([4, 3]);
    ctx.strokeStyle = C.amber;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(xa, y0);
    ctx.lineTo(xb, d.y1);
    ctx.stroke();
    ctx.setLineDash([]);
    const label = tr(`直線 ${d.v0} → ${d.v1}`, `Line ${d.v0} → ${d.v1}`);
    ctx.font = '10px system-ui, sans-serif';
    const tw = ctx.measureText(label).width + 12;
    const ly = Math.max(GEO.head + 14, Math.min(y0, d.y1) - 12);
    roundRect(ctx, x - 2, ly - 8, tw, 16, 4);
    ctx.fillStyle = '#1E1A12';
    ctx.fill();
    ctx.strokeStyle = '#6B5326';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = C.amber;
    ctx.textAlign = 'left';
    ctx.fillText(label, x + 4, ly);
  }
}

/**
 * 1つだけ選んだチップの横にベロシティの吹き出し（右にはみ出すならチップの左に）。
 * スマホはレーンが細く、札が隣のレーンのチップを隠すので出さない（強さは長押しのメニューに出る）
 */
function drawVelBubble(ctx: CanvasRenderingContext2D, g: Geom, sel: Set<number>, H: number, W: number) {
  if (sel.size !== 1 || phoneGeo) return;
  const doc = useEditor.getState().doc;
  const id = [...sel][0];
  const v = chipViews(doc).find((x) => x.c.id === id);
  if (!v || v.col < 0 || v.kind !== 'normal') return;
  const y = g.beatToY(v.beat);
  if (y < GEO.head + 8 || y > H - 8) return;
  const vel = wavVel(doc, v.c.v);
  ctx.font = '10px system-ui, sans-serif';
  const label = tr('ベロシティ', 'Velocity');
  // Alt+ホイールはマウスとキーボードの操作。指の画面では出さない（強さは長押しのメニューで変える）
  const hint = useDevice.getState().tablet ? '' : tr('Alt+ホイール', 'Alt+wheel');
  ctx.font = '600 10px "JetBrains Mono", ui-monospace, monospace';
  const numW = ctx.measureText(String(vel)).width;
  ctx.font = '10px system-ui, sans-serif';
  const w = ctx.measureText(label).width + numW + (hint ? ctx.measureText(hint).width + 7 : 0) + 19;
  const cx = g.ox + laneCX(v.col);
  const x = cx + 22 + w > W - 2 ? Math.max(2, cx - 22 - w) : cx + 22;
  roundRect(ctx, x, y - 9, w, 18, 9);
  ctx.fillStyle = 'rgba(18,22,29,.94)';
  ctx.fill();
  ctx.strokeStyle = '#2C3440';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  let tx = x + 8;
  ctx.fillStyle = '#A3ADBB';
  ctx.fillText(label, tx, y + 0.5);
  tx += ctx.measureText(label).width + 5;
  ctx.font = '600 10px "JetBrains Mono", ui-monospace, monospace';
  ctx.fillStyle = '#E7EBF1';
  ctx.fillText(String(vel), tx, y + 0.5);
  if (!hint) return;
  tx += numW + 7;
  ctx.font = '10px system-ui, sans-serif';
  ctx.fillStyle = '#5F6978';
  ctx.fillText(hint, tx, y + 0.5);
}

// ---- 原曲の列 -------------------------------------------------------------------

function drawAudioCols(ctx: CanvasRenderingContext2D, l: Local, g: Geom, tempo: TempoMap, a: AssistState, H: number) {
  const { ox } = g;
  const hx = ox + GEO.hitsX;
  const wx = ox + GEO.waveX;
  const W = waveColW();
  ctx.fillStyle = '#0D1015';
  ctx.fillRect(hx, GEO.head, GEO.hitsW, H);
  ctx.fillRect(wx, GEO.head, W, H);
  ctx.fillStyle = C.sep;
  ctx.fillRect(hx - 0.5, GEO.head, 1, H);
  ctx.fillRect(wx - 0.5, GEO.head, 1, H);
  ctx.fillRect(wx + W - 0.5, GEO.head, 1, H);
  const doc = useEditor.getState().doc;
  const bgm = bgmSource(doc);
  // スペクトルは解析が済んでいなくても出せる（下のトラックで選んだステムなど）
  const spec = a.waveMode === 'spec' && a.spectro && bgm ? a.spectro : null;
  if ((!a.data && !spec) || !bgm) {
    ctx.save();
    if (W < 40) {
      // 波形の列が無い（スマホの縦）：打点の列に縦書きで
      ctx.translate(hx + GEO.hitsW / 2, (GEO.head + H) / 2);
      ctx.rotate(-Math.PI / 2);
      ctx.fillStyle = a.status === 'nosource' || a.status === 'none' ? C.accent : C.dim;
      ctx.font = '11px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const msg =
        a.status === 'loading'
          ? tr(`原曲を解析中… ${Math.round(a.progress * 100)}%`, `Analyzing… ${Math.round(a.progress * 100)}%`)
          : a.status === 'error'
            ? tr('解析できませんでした', "Couldn't analyze it")
            : bgm
              ? tr('原曲のファイルがありません', 'The original audio file is missing')
              : tr('原曲がありません（タップで読み込む）', 'No original audio (tap to load)');
      ctx.fillText(msg, 0, 0);
      ctx.restore();
      return;
    }
    ctx.translate(wx + W / 2, (GEO.head + H) / 2);
    ctx.textAlign = 'center';
    // 列が細い（狭い PC の画面で波形の列を狭めた・タブレット）ときは、言葉の切れ目（日本語は \u200b）で折り返し、
    // 言葉が入らなければ字を少し小さくする
    const msg =
      a.status === 'loading'
        ? tr(`原曲を\u200b解析中…\u200b${Math.round(a.progress * 100)}%`, `Analyzing the original… ${Math.round(a.progress * 100)}%`)
        : a.status === 'error'
          ? tr('解析\u200bできません\u200bでした', "Couldn't analyze it")
          : bgm
            ? tr('原曲の\u200bファイルが\u200bありません', 'The original audio file is missing')
            : tr('原曲が\u200bありません', 'No original audio');
    const blocks = [{ text: msg, color: C.dim, gap: 0 }];
    if (a.status === 'nosource' || a.status === 'none') {
      blocks.push({ text: tabletGeo ? tr('タップで\u200b読み込む', 'Tap to load it') : tr('クリックで\u200b読み込む', 'Click to load it'), color: C.accent, gap: 6 });
      blocks.push({ text: tr('（右の\u200b「原曲」\u200bからも）', '(or from "Original" on the right)'), color: C.dim, gap: 2 });
    }
    fitFont(ctx, blocks.map((b) => b.text), W - 4, (px) => `${px}px system-ui, sans-serif`, 11, 9);
    let ty = 0;
    for (const b of blocks) {
      ty += b.gap;
      ctx.fillStyle = b.color;
      for (const line of fitLines(ctx, b.text, W - 4)) {
        ctx.fillText(line, 0, ty);
        ty += 14;
      }
    }
    ctx.restore();
    return;
  }
  const off = bgm.sec;
  const audioAt = (y: number) => tempo.beatToSec(g.yToBeat(y)) - off;

  // 波形 / スペクトログラム
  if (spec) {
    drawSpectro(ctx, l, g, tempo, off, spec, a, wx, specVisW(), H);
  } else if (a.data) {
    const data = a.data;
    ctx.fillStyle = C.wave;
    const pr = data.peakRate;
    const n = data.peaks.length;
    const mid = wx + W / 2;
    const half = W / 2 - 4;
    for (let y = GEO.head; y < H; y += 2) {
      const tTop = audioAt(y);
      const tBot = audioAt(y + 2);
      let i0 = Math.floor(Math.min(tTop, tBot) * pr);
      let i1 = Math.ceil(Math.max(tTop, tBot) * pr);
      if (i1 < 0 || i0 >= n) continue;
      i0 = Math.max(0, i0);
      i1 = Math.min(n - 1, Math.max(i0, i1));
      let m = 0;
      for (let i = i0; i <= i1; i++) if (data.peaks[i] > m) m = data.peaks[i];
      const w = Math.max(1, m * half);
      ctx.fillRect(mid - w, y, w * 2, 2);
    }
  }
  if (a.waveMode === 'spec' && a.spectroStatus !== 'ready') {
    // 作っている途中（見せ方を変えたときは前のスペクトルの上に出す）
    const label =
      a.spectroStatus === 'error'
        ? tr('スペクトルを作れませんでした', "Couldn't build the spectrum")
        : tr(`スペクトルを作成中… ${Math.round(a.specProgress * 100)}%`, `Building the spectrum… ${Math.round(a.specProgress * 100)}%`);
    ctx.font = '10px system-ui, sans-serif';
    const tw = ctx.measureText(label).width;
    ctx.fillStyle = 'rgba(11,14,19,0.85)';
    ctx.fillRect(wx + W / 2 - tw / 2 - 6, GEO.head + 4, tw + 12, 16);
    ctx.fillStyle = a.spectroStatus === 'error' ? '#FF8A80' : C.text;
    ctx.textAlign = 'center';
    ctx.fillText(label, wx + W / 2, GEO.head + 12);
  }
  const tMin = Math.min(audioAt(H), audioAt(GEO.head));
  const tMax = Math.max(audioAt(H), audioAt(GEO.head));
  /** 時刻の順の打点を、見えている所だけ横棒で描く */
  const drawBars = (list: readonly { t: number; s: number }[], cx: number, cw: number, color: string) => {
    let lo = 0;
    let hi = list.length;
    while (lo < hi) {
      const md = (lo + hi) >> 1;
      if (list[md].t < tMin) lo = md + 1;
      else hi = md;
    }
    ctx.fillStyle = color;
    for (let i = lo; i < list.length && list[i].t <= tMax; i++) {
      const o = list[i];
      const y = g.beatToY(tempo.secToBeat(o.t + off));
      const w = Math.max(3, Math.round(cw * Math.min(1, o.s)));
      ctx.fillRect(cx + (cw - w) / 2, y - 2.5, w, 5);
    }
  };
  /** 1/fr 秒ごとの値（get(i)）を薄い帯で描く */
  const drawStrip = (n: number, fr: number, get: (i: number) => number, cx: number, cw: number, color: string, floor: number) => {
    ctx.fillStyle = color;
    ctx.globalAlpha = 0.18;
    for (let y = GEO.head; y < H; y += 2) {
      const tTop = audioAt(y);
      const tBot = audioAt(y + 2);
      let i0 = Math.floor(Math.min(tTop, tBot) * fr);
      let i1 = Math.ceil(Math.max(tTop, tBot) * fr);
      if (i1 < 0 || i0 >= n) continue;
      i0 = Math.max(0, i0);
      i1 = Math.min(n - 1, i1);
      let m = 0;
      for (let i = i0; i <= i1; i++) {
        const v = get(i);
        if (v > m) m = v;
      }
      if (m < floor) continue;
      const w = Math.min(cw, m * cw);
      ctx.fillRect(cx + (cw - w) / 2, y, w, 2);
    }
    ctx.globalAlpha = 1;
  };

  // ドラムの採譜モデル：5種の「鳴っていそうな度合い」（薄い帯）と打点（横棒）
  const drums = readyDrums();
  const byClass = drums ? drumHitsByClass(a.sensitivity) : null;
  if (drums && byClass) {
    const hl = hitLanes(true);
    const nCls = ADTOF.classes.length;
    DRUM_CLASSES.forEach((k, i) => {
      const c = ADTOF.classes.indexOf(k);
      const cx = hx + hl.x(i);
      drawStrip(drums.frames, drums.fps, (f) => drums.act[f * nCls + c], cx, hl.w - 2, DRUM_COL[k], 0.08);
      drawBars(byClass[k], cx, hl.w - 2, DRUM_COL[k]);
    });
    return;
  }

  // 使えないとき（読み込み中・切ってある・失敗）は、原曲を3帯域に分けた打点
  if (!a.data) return;
  const data = a.data;
  const hl = hitLanes(false);
  const bands = ['low', 'mid', 'high'] as const;
  bands.forEach((b, bi) => {
    const odf = data.odf[b];
    drawStrip(odf.length, data.frameRate, (i) => odf[i], hx + hl.x(bi), hl.w - 2, C[b], 0.04);
  });
  const on = bandOnsets();
  if (on) bands.forEach((b, bi) => drawBars(on[b] as Onset[], hx + hl.x(bi), hl.w - 2, C[b]));
}

// ---- スペクトル -------------------------------------------------------------------

/** 帯域の見出しの段（見出しの下半分） */
const SPEC_ZONE_Y = 15;

const listenLabel = (k: 'low' | 'mid' | 'high'): string =>
  ({ low: tr('低域 〜160Hz', 'Low, up to 160 Hz'), mid: tr('中域 200〜3500Hz', 'Mid, 200–3500 Hz'), high: tr('高域 5kHz〜', 'High, 5 kHz and up') })[k];
/** 聴く帯域のフィルタが通す周波数（engine の帯域フィルタと同じ） */
const LISTEN_RANGE: Record<'low' | 'mid' | 'high', [number, number]> = { low: [0, 160], mid: [200, 3500], high: [5000, Infinity] };

function specRange(): { fLo: number; fHi: number } {
  const sp = useAssist.getState().spectro;
  return sp ? { fLo: sp.fLo, fHi: sp.fHi } : { fLo: SPEC_F_LO, fHi: SPEC_F_HI };
}

/**
 * スペクトルを描く幅。BGA の列が重なるほど狭いときは、重ならないところに縮めて全部の帯域を見せる
 * （右端のハイハット・シンバルの帯が隠れないように）
 */
function specVisW(): number {
  const W = waveColW();
  if (!bgaVisible()) return W;
  const bx = bgaX();
  return bx < GEO.waveX + W ? Math.max(40, Math.min(W, bx - 2 - GEO.waveX)) : W;
}

/** 列の中の x（列の左端から）→ 周波数 */
function specFreqAt(rx: number): number {
  const { fLo, fHi } = specRange();
  const p = Math.max(0, Math.min(1, (rx - 1) / (specVisW() - 2)));
  return specFreq(p, fLo, fHi);
}

/** 周波数 → 列の中の x（列の左端から） */
function specXAt(f: number): number {
  const { fLo, fHi } = specRange();
  return 1 + Math.max(0, Math.min(1, specPos(Math.max(f, fLo), fLo, fHi))) * (specVisW() - 2);
}

function zoneOfFreq(f: number): SpecZone {
  return SPEC_ZONES.find((z) => f < z.to) ?? SPEC_ZONES[SPEC_ZONES.length - 1];
}

function specZoneAt(rx: number): SpecZone | null {
  if (rx < 0 || rx >= specVisW()) return null;
  return zoneOfFreq(specFreqAt(rx));
}

function fmtHz(f: number): string {
  return f >= 1000 ? `${(f / 1000).toFixed(f >= 10000 ? 0 : 1)}kHz` : `${Math.round(f / 10) * 10}Hz`;
}

// ---- エフェクトのカーブ（エフェクトの編集） -------------------------------------------------------
// 列の横は値（ハイカット・ローカットはスペクトルと同じ周波数の目盛り、ピッチは −12〜+12 半音で真ん中が元の高さ）、縦は時間。

/** いま見せている目盛りがピッチか（選んでいるカーブがピッチなら） */
function fxPitchAxis(): boolean {
  const id = useFx.getState().curveId;
  const c = id ? fxSide()?.curves.find((x) => x.id === id) : undefined;
  return c?.type === 'pitch';
}

/** 値 → 列の中の x（列の左端から） */
function fxXAt(type: FxType, v: number): number {
  if (type === 'pitch') return 1 + pitchX(v) * (specVisW() - 2);
  return specXAt(v);
}

/** 列の中の x → 値 */
function fxValueAt(type: FxType, rx: number): number {
  if (type === 'pitch') return xPitch((rx - 1) / Math.max(1, specVisW() - 2));
  return specFreqAt(rx);
}

/** エフェクトの列を押した：点の上ならその点を掴む、何もない所なら選んでいるカーブ（無ければハイカット）に点を足して掴む */
function startFxDrag(l: Local, g: Geom, h: Extract<Hit, { kind: 'fx' }>, x: number, y: number) {
  const s = useEditor.getState();
  const tempo = tempoOf(s.doc);
  const before = useSidecar.getState().fx;
  let curveId = h.curveId;
  let index = h.point;
  if (curveId && index !== null) {
    selectPoint(curveId, index);
  } else {
    const sel = useFx.getState().curveId;
    const selC = sel ? fxSide()?.curves.find((c) => c.id === sel) : undefined;
    const type: FxType = selC?.type ?? 'hicut';
    const pos = snapToGrid(tempo, Math.max(0, g.yToBeat(y)), s.view.div);
    const added = addPoint(selC ? selC.id : null, pos, fxValueAt(type, x - g.ox - GEO.waveX));
    if (!added) return;
    curveId = added.curveId;
    index = added.index;
  }
  const base = fxSide();
  const c = base?.curves.find((v) => v.id === curveId);
  const p = c ? sortPoints(c.points)[index] : undefined;
  if (!base || !c || !p) return;
  const pb = pointBeatOf(tempo, p);
  l.drag = {
    type: 'fxPoint',
    curveId: c.id,
    index,
    base,
    // 点を足したときは、足したあとの形から（足すのと動かすのは別の Ctrl+Z）
    before: h.point === null ? useSidecar.getState().fx : before,
    x0: x,
    y0: y,
    dx: x - (g.ox + GEO.waveX + fxXAt(c.type, p.v)),
    dy: y - g.beatToY(pb),
    moved: false,
    axis: null,
    v0: p.v,
    b0: pb,
  };
}

/** 点を動かす（Shift で縦か横だけ）。作業ファイルには離したときに入れる */
function moveFxDrag(d: Extract<Drag, { type: 'fxPoint' }>, g: Geom, x: number, y: number, shift: boolean) {
  if (!d.moved && Math.hypot(x - d.x0, y - d.y0) < 3) return;
  d.moved = true;
  const c = d.base.curves.find((v) => v.id === d.curveId);
  const p0 = c ? sortPoints(c.points)[d.index] : undefined;
  if (!c || !p0) return;
  if (!shift) d.axis = null;
  else if (!d.axis) d.axis = Math.abs(x - d.x0) >= Math.abs(y - d.y0) ? 'x' : 'y';
  const s = useEditor.getState();
  const tempo = tempoOf(s.doc);
  const pos = d.axis === 'x' ? { m: p0.m, f: { n: p0.n, d: p0.d } } : snapToGrid(tempo, Math.max(0, g.yToBeat(y - d.dy)), s.view.div);
  const v = d.axis === 'y' ? d.v0 : fxValueAt(c.type, x - d.dx - g.ox - GEO.waveX);
  movePointLive(d.base, d.curveId, d.index, pos, v);
}

function endFxDrag(d: Extract<Drag, { type: 'fxPoint' }>) {
  if (d.moved) finishLive(d.before);
  else cancelLive();
}

/** エフェクトの編集で、エフェクトの列の上か（点の上ならその点。選んでいるカーブの点を先に見る） */
function fxHitAt(g: Geom, x: number, y: number): Hit | null {
  if (!useFx.getState().open || phoneGeo || !useAssist.getState().audioCols) return null;
  const rx = x - g.ox - GEO.waveX;
  if (rx < 0 || rx >= specVisW() || y < GEO.head) return null;
  const side = fxSide();
  if (side) {
    const sel = useFx.getState().curveId;
    const pitch = fxPitchAxis();
    const tempo = tempoOf(useEditor.getState().doc);
    const r = tabletGeo ? 14 : 8;
    const curves = side.curves.filter((c) => (c.type === 'pitch') === pitch).sort((a, b) => (a.id === sel ? -1 : b.id === sel ? 1 : 0));
    let best: { curveId: string; point: number; d: number } | null = null;
    for (const c of curves) {
      const pts = sortPoints(c.points);
      for (let i = 0; i < pts.length; i++) {
        const px = fxXAt(c.type, pts[i].v);
        const py = g.beatToY(pointBeatOf(tempo, pts[i]));
        const d = Math.hypot(px - rx, py - y);
        if (d <= r && (!best || d < best.d)) best = { curveId: c.id, point: i, d };
      }
      if (best && c.id === sel) break;
    }
    if (best) return { kind: 'fx', curveId: best.curveId, point: best.point };
  }
  return { kind: 'fx', curveId: null, point: null };
}

/** 1 本のカーブ（かかる側を暗く・線・点）。dashed は原曲から読み取った案 */
function drawFxCurve(ctx: CanvasRenderingContext2D, g: Geom, tempo: TempoMap, c: FxCurve, wx: number, W: number, H: number, selected: boolean, point: number | null, dashed = false) {
  const pts = sortPoints(c.points);
  if (!pts.length) return;
  const beats = pts.map((p) => pointBeatOf(tempo, p));
  const cb = { curve: c, beats, vals: pts.map((p) => p.v), shapes: pts.map((p) => p.s) };
  const color = FX_COLORS[c.type];
  const yTop = Math.max(GEO.head, g.beatToY(beats[beats.length - 1]));
  const yBot = Math.min(H, g.beatToY(beats[0]));
  if (yTop <= yBot) {
    // かかる側（ハイカットは右・ローカットは左）を暗くする
    if (!dashed && isFilter(c.type)) {
      ctx.fillStyle = selected ? 'rgba(6,8,12,0.6)' : 'rgba(6,8,12,0.38)';
      for (let y = Math.floor(yTop); y < yBot; y += 2) {
        const v = valueAt(cb, g.yToBeat(y + 1));
        if (v === null) continue;
        const x = wx + fxXAt(c.type, v);
        if (c.type === 'hicut') ctx.fillRect(x, y, wx + W - x, 2);
        else ctx.fillRect(wx, y, x - wx, 2);
      }
    }
    ctx.beginPath();
    let started = false;
    for (let y = yBot; y >= yTop - 2; y -= 2) {
      const v = valueAt(cb, g.yToBeat(Math.max(yTop, y)));
      if (v === null) continue;
      const x = wx + fxXAt(c.type, v);
      if (!started) {
        ctx.moveTo(x, Math.max(yTop, y));
        started = true;
      } else ctx.lineTo(x, Math.max(yTop, y));
    }
    ctx.strokeStyle = color;
    ctx.globalAlpha = selected ? 1 : 0.55;
    ctx.lineWidth = selected ? 2 : 1.4;
    if (dashed) ctx.setLineDash([5, 4]);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  // 点
  for (let i = 0; i < pts.length; i++) {
    const y = g.beatToY(beats[i]);
    if (y < GEO.head - 8 || y > H + 8) continue;
    const x = wx + fxXAt(c.type, pts[i].v);
    const on = selected && point === i;
    ctx.globalAlpha = selected ? 1 : 0.6;
    ctx.beginPath();
    ctx.arc(x, y, on ? 6 : 4.5, 0, Math.PI * 2);
    ctx.fillStyle = on ? color : dashed ? 'rgba(11,14,19,.9)' : '#141A22';
    ctx.fill();
    ctx.strokeStyle = on ? '#FFFFFF' : color;
    ctx.lineWidth = on ? 1.6 : 1.5;
    if (dashed) ctx.setLineDash([2, 2]);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  ctx.globalAlpha = 1;
}

/** エフェクトの列（スペクトルの上）：カーブ・点・選んだ点の吹き出し・原曲から読み取った案 */
function drawFxCol(ctx: CanvasRenderingContext2D, l: Local, g: Geom, tempo: TempoMap, H: number) {
  const fx = useFx.getState();
  const side = fxSide();
  const wx = g.ox + GEO.waveX;
  const W = specVisW();
  const pitch = fxPitchAxis();
  ctx.save();
  ctx.beginPath();
  ctx.rect(wx, GEO.head, W, H - GEO.head);
  ctx.clip();
  if (pitch) {
    // ピッチ：スペクトルは薄く、半音の目盛り（真ん中が元の高さ）
    ctx.fillStyle = 'rgba(11,14,19,0.82)';
    ctx.fillRect(wx, GEO.head, W, H - GEO.head);
    for (let st = -PITCH_RANGE; st <= PITCH_RANGE; st++) {
      ctx.fillStyle = st === 0 ? 'rgba(91,214,154,.45)' : st % 6 === 0 ? 'rgba(255,255,255,.12)' : 'rgba(255,255,255,.045)';
      ctx.fillRect(Math.round(wx + fxXAt('pitch', st)) - 0.5, GEO.head, 1, H - GEO.head);
    }
  }
  const curves = side ? side.curves.filter((c) => (c.type === 'pitch') === pitch) : [];
  curves.sort((a, b) => (a.id === fx.curveId ? 1 : 0) - (b.id === fx.curveId ? 1 : 0));
  for (const c of curves) drawFxCurve(ctx, g, tempo, c, wx, W, H, c.id === fx.curveId, fx.point);
  if (fx.proposals && !pitch) for (const p of fx.proposals) drawFxCurve(ctx, g, tempo, { id: '', type: p.type, points: p.points, lanes: null, q: 0 }, wx, W, H, true, null, true);
  // 何も無いときの案内
  if (!curves.length && !fx.proposals) {
    ctx.font = '11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(11,14,19,.85)';
    const msg = pitch ? tr('クリックで点を足す（真ん中が元の高さ）', 'Click to add a point (the middle is the original pitch)') : tr('クリックで点を足す（右ほど高い音。右端はかけない）', 'Click to add a point (higher to the right; the right edge is off)');
    const tw = ctx.measureText(msg).width;
    roundRect(ctx, wx + W / 2 - tw / 2 - 8, GEO.head + 10, tw + 16, 22, 6);
    ctx.fill();
    ctx.fillStyle = '#C9D1DC';
    ctx.fillText(msg, wx + W / 2, GEO.head + 21);
  }
  ctx.restore();
  // 選んだ点の吹き出し（時刻・値・次の点までの形）
  const c = fx.curveId && side ? side.curves.find((x) => x.id === fx.curveId) : undefined;
  if (c && fx.point !== null && (c.type === 'pitch') === pitch) {
    const pts = sortPoints(c.points);
    const p = pts[fx.point];
    if (p) {
      const y = g.beatToY(pointBeatOf(tempo, p));
      if (y >= GEO.head && y <= H) {
        const x = wx + fxXAt(c.type, p.v);
        const next = pts[fx.point + 1];
        const l1 = `${formatPosition(tempo, pointBeatOf(tempo, p))} · ${valueText(c.type, p.v)}`;
        const l2 = next ? tr(`${formatPosition(tempo, pointBeatOf(tempo, next))} まで ${shapeName(p.s)}`, `${shapeName(p.s)} to ${formatPosition(tempo, pointBeatOf(tempo, next))}`) : tr('ここで終わり（このあとはかけない）', 'The curve ends here (off after this)');
        ctx.font = '600 11px "JetBrains Mono", ui-monospace, monospace';
        const w1 = ctx.measureText(l1).width;
        ctx.font = '10.5px system-ui, sans-serif';
        const w2 = ctx.measureText(l2).width;
        const bw = Math.max(w1, w2) + 18;
        const bh = 38;
        let bx = x + 14;
        if (bx + bw > wx + W - 2) bx = x - 14 - bw;
        bx = Math.max(wx + 2, bx);
        const by = Math.max(GEO.head + 2, Math.min(H - bh - 2, y - bh / 2));
        ctx.fillStyle = 'rgba(14,18,24,.96)';
        roundRect(ctx, bx, by, bw, bh, 7);
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,.14)';
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.font = '600 11px "JetBrains Mono", ui-monospace, monospace';
        ctx.fillStyle = FX_COLORS[c.type];
        ctx.fillText(l1, bx + 9, by + 12);
        ctx.font = '10.5px system-ui, sans-serif';
        ctx.fillStyle = '#A3ADBB';
        ctx.fillText(l2, bx + 9, by + 27);
        ctx.textBaseline = 'alphabetic';
      }
    }
  }
  void l;
}

/** エフェクトの編集のときの列の見出し：種類と目盛り（右端・真ん中の意味） */
function drawFxHeader(ctx: CanvasRenderingContext2D, ox: number, right: number) {
  const x0 = ox + GEO.waveX;
  const x1 = ox + right;
  const pitch = fxPitchAxis();
  const side = fxSide();
  const id = useFx.getState().curveId;
  const sel = id ? side?.curves.find((c) => c.id === id) : undefined;
  const type: FxType = sel?.type ?? 'hicut';
  ctx.textAlign = 'left';
  ctx.font = '700 10px system-ui, sans-serif';
  ctx.fillStyle = FX_COLORS[type];
  const title = typeName(type);
  ctx.fillText(title, x0 + 6, 10);
  let tx = x0 + 6 + ctx.measureText(title).width + 6;
  ctx.font = '9px system-ui, sans-serif';
  ctx.fillStyle = '#8B95A4';
  const sub = type === 'hicut' ? tr('高い音を削る', 'cuts the highs') : type === 'locut' ? tr('低い音を削る', 'cuts the lows') : tr('半音', 'semitones');
  if (tx + ctx.measureText(sub).width < x1 - 70) {
    ctx.fillText(sub, tx, 10);
    tx += ctx.measureText(sub).width + 8;
  }
  if (!pitch && side) {
    const other = side.curves.some((c) => c.type !== type && c.type !== 'pitch') ? (type === 'hicut' ? tr('＋ローカット', '+ low cut') : tr('＋ハイカット', '+ high cut')) : '';
    if (other && tx + ctx.measureText(other).width < x1 - 70) {
      ctx.fillStyle = FX_COLORS[type === 'hicut' ? 'locut' : 'hicut'];
      ctx.fillText(other, tx, 10);
    }
  }
  ctx.textAlign = 'right';
  ctx.fillStyle = '#8B95A4';
  ctx.fillText(pitch ? tr('真ん中 = 元の高さ', 'middle = original') : type === 'locut' ? tr('左端 = かけない', 'left edge = off') : tr('右端 = かけない', 'right edge = off'), x1 - 4, 10);
  // 目盛り
  ctx.textAlign = 'center';
  ctx.font = '600 9px "JetBrains Mono", ui-monospace, monospace';
  ctx.fillStyle = '#7E8A99';
  const ticks: [number, string][] = pitch
    ? [[-12, '−12'], [-6, '−6'], [0, '0'], [6, '+6'], [12, '+12']]
    : [[50, '50'], [100, '100'], [200, '200'], [500, '500'], [1000, '1k'], [2000, '2k'], [5000, '5k'], [10000, '10k']];
  let lastX = -Infinity;
  for (const [v, label] of ticks) {
    const x = x0 + fxXAt(pitch ? 'pitch' : 'hicut', v);
    const w = ctx.measureText(label).width;
    if (x - w / 2 < lastX + 4 || x + w / 2 > x1 - 2 || x - w / 2 < x0 + 1) continue;
    ctx.fillText(label, x, 22);
    lastX = x + w / 2;
  }
}

/** スペクトルの列の見出し：上の段に「スペクトル ⇄」、下の段に帯域（クリックでその帯域だけ聴く） */
function drawSpecHeader(ctx: CanvasRenderingContext2D, ox: number, right: number, a: AssistState) {
  const x0 = ox + GEO.waveX;
  const x1 = ox + right;
  ctx.textAlign = 'center';
  ctx.font = '9px system-ui, sans-serif';
  ctx.fillStyle = '#A3ADBB';
  ctx.fillText(tr('スペクトル ⇄', 'Spectrum ⇄'), (x0 + x1) / 2, 8);
  ctx.font = '600 9px system-ui, sans-serif';
  for (const z of SPEC_ZONES) {
    const za = x0 + specXAt(z.from);
    const zb = Math.min(x1, x0 + specXAt(z.to));
    if (zb - za < 6) continue;
    const on = a.bandFilter !== 'all' && a.bandFilter === z.listen;
    const off = a.bandFilter !== 'all' && !on;
    const label = ctx.measureText(z.label).width + 4 <= zb - za ? z.label : ctx.measureText(z.short).width + 2 <= zb - za ? z.short : '';
    ctx.globalAlpha = off ? 0.35 : z.key === 'mid' ? 0.7 : 1;
    ctx.fillStyle = z.color;
    if (label) ctx.fillText(label, (za + zb) / 2, 21);
    if (on) ctx.fillRect(za + 1, GEO.head - 3, zb - za - 2, 2);
    ctx.globalAlpha = 1;
  }
}

/** 縦に並べるスペクトルの画像の1枚の高さ（フレーム数）。長い曲は何枚かに分ける */
const SPEC_TILE = 2048;

interface SpecTiles {
  data: SpectroData;
  gain: number;
  lut: Uint8ClampedArray;
  tiles: (HTMLCanvasElement | null)[];
}

function specTile(t: SpecTiles, k: number): HTMLCanvasElement {
  const have = t.tiles[k];
  if (have) return have;
  const sp = t.data;
  const f0 = k * SPEC_TILE;
  const h = Math.max(1, Math.min(SPEC_TILE, sp.frames - f0));
  const c = document.createElement('canvas');
  c.width = sp.bins;
  c.height = h;
  const cx = c.getContext('2d')!;
  const img = cx.createImageData(sp.bins, h);
  const lut = t.lut;
  // 画像の上が新しい時刻（譜面と同じく下から上へ進む）
  for (let r = 0; r < h; r++) {
    const f = f0 + h - 1 - r;
    const src = f * sp.bins;
    const dst = r * sp.bins * 4;
    for (let b = 0; b < sp.bins; b++) {
      const o = (b * 256 + sp.data[src + b]) * 4;
      const q = dst + b * 4;
      img.data[q] = lut[o];
      img.data[q + 1] = lut[o + 1];
      img.data[q + 2] = lut[o + 2];
      img.data[q + 3] = 255;
    }
  }
  cx.putImageData(img, 0, 0);
  t.tiles[k] = c;
  return c;
}

function drawSpectro(ctx: CanvasRenderingContext2D, l: Local, g: Geom, tempo: TempoMap, off: number, sp: SpectroData, a: AssistState, wx: number, W: number, H: number) {
  if (!l.spec || l.spec.data !== sp || l.spec.gain !== a.specGain) {
    l.spec = { data: sp, gain: a.specGain, lut: zoneLut(sp.bins, sp.fLo, sp.fHi, { gain: a.specGain, dimMid: sp.mode !== 'raw' }), tiles: [] };
  }
  const t = l.spec;
  const frames = sp.frames;
  const evs = tempo.events;
  ctx.imageSmoothingEnabled = true;
  // テンポが一定の区間ごとに、画像を伸ばして描く。フレーム f は [f, f+1) の帯で、真ん中が f / rate 秒
  for (let i = 0; i < evs.length; i++) {
    const bA = Math.max(evs[i].beat, g.minBeat);
    const bB = Math.min(i + 1 < evs.length ? evs[i + 1].beat : Infinity, g.maxBeat + 1);
    if (bB <= bA) continue;
    const eA = (tempo.beatToSec(bA) - off) * sp.rate + 0.5;
    const eB = (tempo.beatToSec(bB) - off) * sp.rate + 0.5;
    const ea = Math.max(0, eA);
    const eb = Math.min(frames, eB);
    if (eb <= ea) continue;
    const yOf = (e: number) => g.beatToY(tempo.secToBeat((e - 0.5) / sp.rate + off));
    const ya = yOf(ea);
    const yb = yOf(eb);
    if (ya - yb < 0.01) continue;
    const eAt = (y: number) => ea + ((ya - y) / (ya - yb)) * (eb - ea);
    for (let k = Math.floor(ea / SPEC_TILE); k * SPEC_TILE < eb; k++) {
      const t0 = k * SPEC_TILE;
      const th = Math.min(SPEC_TILE, frames - t0);
      const s0 = Math.max(ea, t0);
      const s1 = Math.min(eb, t0 + th);
      if (s1 <= s0) continue;
      const bottom = Math.min(H, ya - ((s0 - ea) / (eb - ea)) * (ya - yb));
      const top = Math.max(GEO.head, ya - ((s1 - ea) / (eb - ea)) * (ya - yb));
      if (bottom <= top) continue;
      const eTop = eAt(top);
      const eBot = eAt(bottom);
      const srcTop = t0 + th - eTop;
      ctx.drawImage(specTile(t, k), 0, srcTop, sp.bins, Math.max(0.05, eTop - eBot), wx + 1, top, W - 2, bottom - top);
    }
  }
  // 帯域の区切り
  ctx.fillStyle = 'rgba(255,255,255,0.07)';
  for (const z of SPEC_ZONES.slice(1)) ctx.fillRect(Math.round(wx + specXAt(z.from)) - 0.5, GEO.head, 1, H - GEO.head);
  // 帯域だけ聴いているときは、ほかの帯域を暗くする
  if (a.bandFilter !== 'all') {
    const [fa, fb] = LISTEN_RANGE[a.bandFilter];
    const xa = wx + (fa <= sp.fLo ? 1 : specXAt(fa));
    const xb = wx + (fb >= sp.fHi ? W - 1 : specXAt(fb));
    ctx.fillStyle = 'rgba(8,10,14,0.66)';
    if (xa > wx + 1) ctx.fillRect(wx + 1, GEO.head, xa - wx - 1, H - GEO.head);
    if (xb < wx + W - 1) ctx.fillRect(xb, GEO.head, wx + W - 1 - xb, H - GEO.head);
  }
  // マウスの位置の周波数
  const p = l.pointer;
  if (p && !l.drag && p.x >= wx && p.x < wx + W && p.y > GEO.head && p.y < H) {
    const f = specFreqAt(p.x - wx);
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.fillRect(Math.round(p.x) - 0.5, GEO.head, 1, H - GEO.head);
    const label = fmtHz(f);
    ctx.font = '600 10px "JetBrains Mono", ui-monospace, monospace';
    const tw = ctx.measureText(label).width;
    const lx = Math.max(wx + 2, Math.min(wx + W - tw - 8, p.x - tw / 2 - 3));
    ctx.fillStyle = 'rgba(11,14,19,0.9)';
    ctx.fillRect(lx, GEO.head + 2, tw + 6, 14);
    ctx.fillStyle = zoneOfFreq(f).color;
    ctx.textAlign = 'left';
    ctx.fillText(label, lx + 3, GEO.head + 9);
  }
}

// ---- 全体（ミニマップ） -------------------------------------------------------------

/** スマホ：BPM 変化の札（小節の列、変わる所の線のすぐ下）。押すと選べる（ダブルタップで値を変える） */
function drawBpmTag(ctx: CanvasRenderingContext2D, ox: number, y: number, label: string, alpha: number, selected: boolean) {
  const x = ox + 2;
  const w = GEO.bpmX - 4;
  ctx.globalAlpha = alpha;
  ctx.fillStyle = C.amber;
  ctx.fillRect(x, Math.round(y) - 1, w, 2);
  roundRect(ctx, x, y + 2, w, BPM_TAG_H, 4);
  ctx.fillStyle = '#1E1A12';
  ctx.fill();
  ctx.strokeStyle = selected ? '#FFFFFF' : '#6B5326';
  ctx.lineWidth = selected ? 1.6 : 1;
  ctx.stroke();
  ctx.fillStyle = C.amber;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  let size = 9;
  ctx.font = `700 ${size}px "JetBrains Mono", ui-monospace, monospace`;
  while (size > 6.5 && ctx.measureText(label).width > w - 3) {
    size -= 0.5;
    ctx.font = `700 ${size}px "JetBrains Mono", ui-monospace, monospace`;
  }
  ctx.fillText(label, x + w / 2, y + 2 + BPM_TAG_H / 2 + 0.5);
  ctx.globalAlpha = 1;
}

/** スマホの BPM の札の高さ */
const BPM_TAG_H = 15;

/** スマホ：小節の列の BPM の札の上なら、その BPM 変化のチップ */
function phoneBpmTagAt(g: Geom, x: number, y: number): ChipView | null {
  const rx = x - g.ox;
  if (rx < 0 || rx >= GEO.bpmX) return null;
  const doc = useEditor.getState().doc;
  const beat = g.yToBeat(y);
  // 札は線の下（y が大きい＝前の拍）にあるので、少し前から探す
  for (const v of viewsInRange(chipViews(doc), beat - 1, beat + 1)) {
    if (v.col !== COL_BPM) continue;
    const ty = g.beatToY(v.beat);
    if (y >= ty - 4 && y <= ty + BPM_TAG_H + 4) return v;
  }
  return null;
}

/** スマホの全体の帯（右端の 8px）：曲全体のチップの詰まり具合と、いま見ている所。なぞると曲全体を動く */
function drawMiniStrip(ctx: CanvasRenderingContext2D, l: Local, g: Geom, playBeat: number | null) {
  const s = useEditor.getState();
  const doc = s.doc;
  const x = l.w - GEO.miniW;
  const { top, bottom, end } = miniGeom(l);
  const side = useSidecar.getState();
  if (!l.mini || l.mini.doc !== doc || l.mini.h !== l.h || l.mini.endBeat !== end || l.mini.sections !== side.sections) {
    const c = l.mini?.canvas ?? document.createElement('canvas');
    c.width = Math.max(1, Math.floor(GEO.miniW * l.dpr));
    c.height = Math.floor(l.h * l.dpr);
    const m = c.getContext('2d')!;
    m.setTransform(l.dpr, 0, 0, l.dpr, 0, 0);
    m.fillStyle = '#0E1217';
    m.fillRect(0, 0, GEO.miniW, l.h);
    m.fillStyle = '#1E242D';
    m.fillRect(0, 0, 1, l.h);
    // 2px ごとの段に、チップの数で濃さを付ける
    const rows = new Map<number, number>();
    for (const v of chipViews(doc)) {
      if (v.col < 0 && v.sp === undefined) continue;
      const r = Math.round((bottom - (v.beat / end) * (bottom - top)) / 2);
      rows.set(r, (rows.get(r) ?? 0) + 1);
    }
    m.fillStyle = '#6F7D90';
    for (const [r, n] of rows) {
      m.globalAlpha = Math.min(1, 0.3 + n * 0.12);
      m.fillRect(2, r * 2, GEO.miniW - 3, 2);
    }
    m.globalAlpha = 1;
    l.mini = { canvas: c, doc, h: l.h, endBeat: end, sections: side.sections };
  }
  ctx.drawImage(l.mini.canvas, x, 0, GEO.miniW, l.h);
  const yOf = (b: number) => bottom - (b / end) * (bottom - top);
  // 見えている範囲
  const y0 = yOf(Math.max(0, g.maxBeat));
  const y1 = yOf(Math.max(0, g.minBeat));
  const vh = Math.max(10, y1 - y0);
  roundRect(ctx, x + 0.75, Math.max(top - 4, y0) + 0.75, GEO.miniW - 1.5, vh - 1.5, 3);
  ctx.fillStyle = 'rgba(76,194,255,.16)';
  ctx.fill();
  ctx.strokeStyle = C.accent;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  // 再生を始める位置・再生位置
  ctx.fillStyle = C.accent;
  ctx.fillRect(x + 1, Math.round(yOf(s.cursorBeat)) - 1, GEO.miniW - 1, 2);
  if (playBeat !== null) {
    ctx.fillStyle = C.playhead;
    ctx.fillRect(x + 1, Math.round(yOf(playBeat)) - 1, GEO.miniW - 1, 2);
  }
  ctx.fillStyle = '#0E1217';
  ctx.fillRect(x, 0, GEO.miniW, GEO.head);
}

function drawMinimap(ctx: CanvasRenderingContext2D, l: Local, g: Geom, playBeat: number | null, a: AssistState) {
  const s = useEditor.getState();
  const side = useSidecar.getState();
  const doc = s.doc;
  const x = l.w - GEO.miniW;
  const ML = GEO.miniLoopW;
  const { top, bottom, end } = miniGeom(l);
  if (!l.mini || l.mini.doc !== doc || l.mini.h !== l.h || l.mini.endBeat !== end || l.mini.sections !== side.sections) {
    const c = l.mini?.canvas ?? document.createElement('canvas');
    c.width = Math.floor(GEO.miniW * l.dpr);
    c.height = Math.floor(l.h * l.dpr);
    const m = c.getContext('2d')!;
    m.setTransform(l.dpr, 0, 0, l.dpr, 0, 0);
    m.fillStyle = '#0D1116';
    m.fillRect(0, 0, GEO.miniW, l.h);
    m.fillStyle = '#0A0D11';
    m.fillRect(0, 0, ML, l.h);
    m.fillStyle = '#1A2029';
    m.fillRect(0, 0, 1, l.h);
    m.fillRect(ML, 0, 1, l.h);
    const tempo = tempoOf(doc);
    const yOf = (b: number) => bottom - (b / end) * (bottom - top);
    // セクションの色
    side.sections.forEach((sc, i) => {
      const b0 = tempo.measureStart(sc.m);
      const b1 = i + 1 < side.sections.length ? tempo.measureStart(side.sections[i + 1].m) : end;
      m.fillStyle = sectionColor(sc.name, side.sectionColors);
      m.globalAlpha = 0.8;
      m.fillRect(ML + 2, yOf(b1), 3, yOf(b0) - yOf(b1));
      m.globalAlpha = 1;
    });
    const lastM = tempo.locate(end).m;
    m.fillStyle = '#1C222B';
    for (let mm = 0; mm <= lastM; mm += 4) {
      const y = yOf(tempo.measureStart(mm));
      m.fillRect(ML + 6, Math.round(y), GEO.miniW - ML - 12, 1);
    }
    // レーン（特殊ノーツの列があれば、その分だけ細く並べて右に種類の列。重ねるときは行き先のレーンに種類の色）
    const nSp = spKinds.length;
    const pitch = nSp ? Math.max(3, Math.min(6, Math.floor((GEO.miniW - ML - 14) / (10 + nSp)))) : 6;
    const spX0 = ML + 6 + pitch * 10 + 2;
    const spColor = new Map(specialLayout(doc).kinds.map((k) => [k.id, k.color]));
    for (const v of chipViews(doc)) {
      if (v.sp !== undefined) {
        if (v.auto && !isSpCol(v.col)) continue;
        m.fillStyle = spColor.get(v.sp) ?? '#D7DCE3';
        const x = isSpCol(v.col) ? spX0 + spIndex(v.col) * pitch : ML + 6 + slotOf(v.col) * pitch;
        m.fillRect(x, Math.round(yOf(v.beat)), pitch - 1, 1);
        continue;
      }
      if (v.col < 0) continue;
      m.fillStyle = chipColor(v.col, v.alt);
      m.fillRect(ML + 6 + slotOf(v.col) * pitch, Math.round(yOf(v.beat)), pitch - 1, 1);
    }
    // BPM の変化
    m.fillStyle = C.amber;
    for (const ev of tempo.events.slice(1)) m.fillRect(GEO.miniW - 6, Math.round(yOf(ev.beat)) - 1, 4, 2);
    l.mini = { canvas: c, doc, h: l.h, endBeat: end, sections: side.sections };
  }
  ctx.drawImage(l.mini.canvas, x, 0, GEO.miniW, l.h);
  // 曲の終わり（END）。その先は暗く
  const eb = endBeatOf(doc);
  if (eb !== null) {
    const ye = Math.round(bottom - (eb / end) * (bottom - top));
    if (ye > GEO.head) {
      ctx.fillStyle = 'rgba(4,6,9,.55)';
      ctx.fillRect(x + ML + 1, GEO.head, GEO.miniW - ML - 1, ye - GEO.head);
    }
    ctx.fillStyle = 'rgba(231,235,241,.9)';
    ctx.fillRect(x + ML + 1, ye - 1, GEO.miniW - ML - 1, 1);
  }
  // ループの範囲（左の帯に範囲と A・B の印）。A だけ・B だけのときは、その印と点線
  const miniTab = (ty: number, label: string, col: string) => {
    ctx.font = '700 8px "JetBrains Mono", ui-monospace, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = col;
    roundRect(ctx, x + 1, ty, ML - 2, 10, 2);
    ctx.fill();
    ctx.fillStyle = '#1A1408';
    ctx.fillText(label, x + ML / 2, ty + 5.5);
  };
  if (a.loop && a.loop.b > a.loop.a) {
    const ya = bottom - (a.loop.b / end) * (bottom - top);
    const yb = bottom - (a.loop.a / end) * (bottom - top);
    const on = a.loop.on;
    const col = on ? C.loop : 'rgba(255,199,104,.5)';
    ctx.fillStyle = on ? 'rgba(255,199,104,.14)' : 'rgba(255,199,104,.06)';
    ctx.fillRect(x + ML + 1, ya, GEO.miniW - ML - 2, Math.max(2, yb - ya));
    ctx.fillStyle = on ? 'rgba(255,199,104,.45)' : 'rgba(255,199,104,.18)';
    ctx.fillRect(x + 2, ya, ML - 4, Math.max(2, yb - ya));
    ctx.fillStyle = col;
    ctx.fillRect(x + 1, Math.round(ya) - 1, GEO.miniW - 2, 1);
    ctx.fillRect(x + 1, Math.round(yb), GEO.miniW - 2, 1);
    miniTab(yb, 'A', col);
    miniTab(ya - 10, 'B', col);
  } else if (a.loopMark) {
    const mk = a.loopMark;
    const y = Math.round(bottom - (mk.beat / end) * (bottom - top)) - (mk.side === 'b' ? 1 : 0);
    ctx.strokeStyle = C.loop;
    ctx.lineWidth = 1;
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.moveTo(x + 1, y + 0.5);
    ctx.lineTo(x + GEO.miniW - 1, y + 0.5);
    ctx.stroke();
    ctx.setLineDash([]);
    if (mk.side === 'a') miniTab(y, 'A', C.loop);
    else miniTab(y - 9, 'B', C.loop);
  }
  // 見えている範囲
  const y0 = bottom - (Math.max(0, g.maxBeat) / end) * (bottom - top);
  const y1 = bottom - (Math.max(0, g.minBeat) / end) * (bottom - top);
  ctx.fillStyle = 'rgba(76,194,255,.10)';
  ctx.fillRect(x + ML + 2, Math.max(top - 4, y0), GEO.miniW - ML - 4, Math.max(4, y1 - y0));
  ctx.strokeStyle = 'rgba(76,194,255,.55)';
  ctx.lineWidth = 1;
  ctx.strokeRect(x + ML + 2.5, Math.max(top - 4, y0) + 0.5, GEO.miniW - ML - 5, Math.max(4, y1 - y0));
  // 再生を始める位置
  {
    const y = Math.round(bottom - (s.cursorBeat / end) * (bottom - top));
    ctx.fillStyle = C.accent;
    ctx.beginPath();
    ctx.moveTo(x + ML + 6, y);
    ctx.lineTo(x + ML + 1, y - 4);
    ctx.lineTo(x + ML + 1, y + 4);
    ctx.closePath();
    ctx.fill();
  }
  if (playBeat !== null) {
    const y = bottom - (playBeat / end) * (bottom - top);
    ctx.fillStyle = C.playhead;
    ctx.fillRect(x + ML + 1, Math.round(y), GEO.miniW - ML - 2, 2);
  }
  ctx.fillStyle = '#0E1217';
  ctx.fillRect(x, 0, GEO.miniW, GEO.head);
  ctx.font = '600 9px "JetBrains Mono", ui-monospace, monospace';
  ctx.fillStyle = C.text;
  ctx.textAlign = 'center';
  ctx.fillText(tr('全体', 'Overview'), x + ML + (GEO.miniW - ML) / 2, GEO.head / 2);
  void sectionAt;
}
