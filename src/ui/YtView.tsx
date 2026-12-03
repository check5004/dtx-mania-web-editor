// 参照映像（YouTube）の置き場所と、動画の上のバー。叩いてみた動画の中の譜面を読みながら打ち込めるように、動画を大きく出す。
// PC：パネル（右のパネルのいちばん上に留める）・譜面の横（譜面の右の空き）・大きく（Y）・別の窓（Chrome・Edge）
// iPad 横：右の列のいちばん上（どのパネルでも）か原曲のパネルの上。iPad 縦・iPhone 縦：譜面の上かシートの原曲。どこからでも「大きく」
// プレーヤーは 1 つだけ（ytLayer）。ここでは置き場所の枠（YtSlot）を出し、層がその枠に合わせて動画を動かす
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { tr } from '../i18n';
import { useAssist } from '../store/assist';
import { useBga } from '../store/bga';
import { tempoOf } from '../store/derived';
import { openPanelT, useDevice } from '../store/device';
import { currentBeat, toast, togglePlay, useEditor } from '../store/editor';
import { useFx } from '../store/fx';
import { effectiveColumns, setLayout, togglePanel, useLayout, type Layout } from '../store/layout';
import { usePreview } from '../store/preview';
import { useSidecar } from '../store/sidecar';
import { specialColumns, useSpecialView } from '../store/specialLayout';
import { useVel } from '../store/velocity';
import { setYtBig, setYtView, useYtView } from '../store/ytView';
import { deskChartNeed } from './ChartCanvas';
import { toMeasure } from '../dtx/base36';
import { Icon } from './icons';
import { registerSlot, layerHost, useYtSlots } from './ytLayer';
import { DOCK_MIN, deskYtOf, dockWidth, fit169, TOP_MIN_H, type DeskYt } from './ytMath';
import { canYtWindow, closeYtWindow, openYtWindow, useYtWin } from './ytWindow';
import { destroyPlayer, mountPlayer, useYt, youtubeId } from './youtube';

// ---- どこに出すか ---------------------------------------------------------------------------

/** いま動画を出している所。panel: 右のパネル（PC）・原曲のパネルかシート（タブレット・スマホ）、side: 譜面の横（PC）、tside: 右の列の上（iPad 横）、top: 譜面の上（縦）、win: 別の窓 */
export type YtSpot = 'panel' | 'side' | 'tside' | 'top' | 'win';

/** 参照映像があって、隠していないか */
export function useYtShown(): boolean {
  const url = useSidecar((s) => s.youtube?.url ?? null);
  const hidden = useYt((s) => s.hidden);
  return !!url && !!youtubeId(url) && !hidden;
}

/** PC で譜面を狭めずに出せる幅（特殊ノーツの列・原曲の列・ベロシティのレーン・BGA の列で変わる） */
function useChartNeed(): number {
  useSpecialView();
  const n = useEditor((s) => specialColumns(s.doc).length);
  const audio = useAssist((s) => s.audioCols);
  const vel = useVel((s) => (s.mode ? s.lanes.length : 0));
  const bga = useBga((s) => (s.column === 'show' ? (s.wide ? 92 : 46) : 0));
  return deskChartNeed(n, audio, vel, bga);
}

function chartNeedNow(): number {
  const vel = useVel.getState();
  const bga = useBga.getState();
  return deskChartNeed(specialColumns(useEditor.getState().doc).length, useAssist.getState().audioCols, vel.mode ? vel.lanes.length : 0, bga.column === 'show' ? (bga.wide ? 92 : 46) : 0);
}

/** PC の参照映像の置き方（Editor の列と、右のパネル・参照映像のカードで同じ計算）。width: 画面の幅 */
export function useDeskYt(width?: number): DeskYt {
  const layout = useLayout();
  const vw = useDevice((s) => s.vw);
  const velMode = useVel((s) => s.mode);
  const fxOpen = useFx((s) => s.open);
  const previewSide = usePreview((s) => s.mode === 'side');
  const need = useChartNeed();
  const shown = useYtShown();
  const win = useYtView((s) => s.win);
  const pref = useYtView((s) => s.desk);
  const sideW = useYtView((s) => s.sideW);
  const w = width ?? vw;
  // 左のパネルはベロシティ・エフェクトの編集では無い
  const c = effectiveColumns(layout, w, !velMode && !fxOpen);
  return deskYtOf(w - c.left - c.right, need, shown && !win, pref, sideW, !velMode && !fxOpen && !previewSide);
}

/** いま動画を出している所 */
export function useYtSpot(): YtSpot {
  const tablet = useDevice((s) => s.tablet);
  const phone = useDevice((s) => s.phone);
  const portrait = useDevice((s) => s.portrait);
  const win = useYtView((s) => s.win);
  const tabLand = useYtView((s) => s.tabLand);
  const port = useYtView((s) => s.port);
  const desk = useDeskYt();
  if (win) return 'win';
  if (!tablet) return desk.dockW !== null ? 'side' : 'panel';
  if (portrait) return port === 'top' ? 'top' : 'panel';
  if (phone) return 'panel';
  return tabLand === 'side' ? 'tside' : 'panel';
}

/** PC：譜面の横に出せるよう、左（足りなければ右も）のパネルをたたむ。それでも足りなければ知らせる */
function makeRoomForDock() {
  const width = window.innerWidth;
  const hasLeft = !useVel.getState().mode && !useFx.getState().open;
  const need = chartNeedNow();
  const fits = (l: Layout) => {
    const c = effectiveColumns(l, width, hasLeft);
    return dockWidth(width - c.left - c.right, need, null) !== null;
  };
  let l = useLayout.getState();
  if (fits(l)) return;
  if (hasLeft && l.leftOpen) {
    l = { ...l, leftOpen: false };
    setLayout({ leftOpen: false });
    if (fits(l)) return;
  }
  if (l.rightOpen) {
    l = { ...l, rightOpen: false };
    setLayout({ rightOpen: false });
    if (fits(l)) return;
  }
  toast(
    tr('画面の幅が足りないので、譜面の横に出せません。「大きく」（Y）か「別の窓」を使ってください', 'The window is too narrow to put the video beside the chart. Use "Enlarge" (Y) or "Separate window"'),
    'info',
    6000,
  );
}

type PlaceId = 'panel' | 'side' | 'top' | 'win';

/** 置き場所を選ぶ（動画の上のバー・カードの「パネルに戻す」など）。大きくしていたら、選んだ所に戻す */
export function chooseYtPlace(id: PlaceId) {
  if (id === 'win') {
    void openYtWindow();
    return;
  }
  closeYtWindow();
  setYtBig(false);
  const dev = useDevice.getState();
  if (!dev.tablet) {
    if (id === 'panel') {
      setYtView({ desk: 'panel' });
      togglePanel('right', true);
    } else {
      setYtView({ desk: 'side' });
      makeRoomForDock();
    }
    return;
  }
  if (dev.portrait) setYtView({ port: id === 'top' ? 'top' : 'panel' });
  else setYtView({ tabLand: id === 'side' ? 'side' : 'panel' });
  // パネル（シート）に戻したら、原曲を開いて見せる
  if (id === 'panel') openPanelT('src');
}

interface PlaceOpt {
  id: PlaceId;
  icon: ReactNode;
  label: string;
  title: string;
}

function usePlaceOpts(): PlaceOpt[] {
  const tablet = useDevice((s) => s.tablet);
  const phone = useDevice((s) => s.phone);
  const portrait = useDevice((s) => s.portrait);
  if (!tablet) {
    return [
      { id: 'panel', icon: Icon.placePanel(15), label: tr('パネル', 'Panel'), title: tr('右のパネルのいちばん上に出す', 'Show at the top of the right panel') },
      { id: 'side', icon: Icon.placeSide(15), label: tr('譜面の横', 'Beside chart'), title: tr('譜面の右の空いている所に出す（境目のドラッグで幅を変えられます）', 'Show in the free space to the right of the chart (drag the edge to resize)') },
      ...(canYtWindow()
        ? [{ id: 'win' as const, icon: Icon.placeWin(15), label: tr('別の窓', 'Separate window'), title: tr('いつも手前に出る別の窓に出す（もう 1 つの画面に置けます）', 'Show in a separate always-on-top window (you can put it on another screen)') }]
        : []),
    ];
  }
  if (portrait) {
    return [
      { id: 'panel', icon: Icon.placePanel(17), label: tr('シート', 'Sheet'), title: tr('下のシートの「原曲」に出す', 'Show in the "Original" tab of the bottom sheet') },
      { id: 'top', icon: Icon.placeTop(17), label: tr('譜面の上', 'Above chart'), title: tr('譜面の上に出す（下のつまみで高さを変えられます）', 'Show above the chart (drag the handle below to resize)') },
    ];
  }
  if (phone) return [];
  return [
    { id: 'panel', icon: Icon.placePanel(17), label: tr('原曲のパネルだけ', 'Original panel only'), title: tr('原曲のパネルを開いたときだけ、パネルのいちばん上に出す', 'Show at the top of the Original panel only') },
    { id: 'side', icon: Icon.placeSide(17), label: tr('どのパネルでも', 'Every panel'), title: tr('どのパネルを開いても、右の列のいちばん上に出す', 'Show at the top of the side column whichever panel is open') },
  ];
}

function PlaceSeg({ labels }: { labels: boolean }) {
  const opts = usePlaceOpts();
  const spot = useYtSpot();
  if (opts.length === 0) return null;
  const on = spot === 'tside' ? 'side' : spot;
  return (
    <div className={`seg small yt-places ${labels ? '' : 'icons'}`} role="radiogroup" aria-label={tr('動画の置き場所', 'Where to show the video')}>
      {opts.map((o) => (
        <button key={o.id} className={on === o.id ? 'on' : ''} role="radio" aria-checked={on === o.id} onClick={() => chooseYtPlace(o.id)} title={o.title} aria-label={o.label}>
          {o.icon}
          {labels && <span>{o.label}</span>}
        </button>
      ))}
    </div>
  );
}

// ---- 動画の上のバー -------------------------------------------------------------------------

/** 再生中はいま鳴っている所、止まっていれば ▶ の小節（変わったときだけ描き直す） */
function usePlayMeasure(): number {
  const playing = useEditor((s) => s.playing);
  const cursorM = useEditor((s) => tempoOf(s.doc).locate(Math.max(0, s.cursorBeat)).m);
  const [m, setM] = useState(cursorM);
  useEffect(() => {
    if (!playing) return;
    let raf = 0;
    let last = 0;
    const tick = (t: number) => {
      raf = requestAnimationFrame(tick);
      if (t - last < 100) return;
      last = t;
      setM(tempoOf(useEditor.getState().doc).locate(Math.max(0, currentBeat())).m);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing]);
  return playing ? m : cursorM;
}

function YtStatus() {
  const ready = useYt((s) => s.ready);
  const error = useYt((s) => s.error);
  if (error) return <span className="yt-chip err">{tr('再生できません', "Can't play")}</span>;
  return ready ? <span className="yt-chip ok">{tr('同期中', 'Synced')}</span> : <span className="yt-chip">{tr('読み込み中…', 'Loading…')}</span>;
}

/**
 * 動画の上のバー：参照映像 · 同期中 · 小節 · 置き場所 · 大きく。
 * kind: panel（右のパネル。狭いのでアイコンだけ）・side（譜面の横）・big（大きく）・win（別の窓の下）・touch（iPad・iPhone）
 */
export function YtBar({ kind }: { kind: 'panel' | 'side' | 'big' | 'win' | 'touch' }) {
  const m = usePlayMeasure();
  const playing = useEditor((s) => s.playing);
  const tablet = useDevice((s) => s.tablet);
  const phone = useDevice((s) => s.phone);
  const portrait = useDevice((s) => s.portrait);
  const big = kind === 'big';
  const touch = tablet;
  // iPhone の縦は、譜面の上・シートの動画がもう幅いっぱい（大きくしても大きくならない）。大きくは横で
  const noBig = phone && portrait;
  return (
    <div className={`yt-bar ${kind} ${touch ? 'touch' : ''}`}>
      <span className="yt-title">
        {Icon.video(touch ? 17 : 15)}
        {!(phone && !big) && <span>{tr('参照映像', 'Reference video')}</span>}
      </span>
      <YtStatus />
      <span className="yt-measure mono" title={tr('▶ の小節（再生中は鳴っている所）。動画の中の譜面の小節番号と見比べられます', 'The measure at ▶ (while playing, the one being heard). Compare it with the measure numbers in the video')}>
        {tr('小節', 'Measure')} {toMeasure(m)}
      </span>
      {big && !touch && <span className="yt-note">{tr('再生・止める・ループはこのままエディタで（Space）', 'Play, stop, and loop work as usual (Space)')}</span>}
      {kind === 'win' && <span className="yt-note">{tr('Space で再生・停止（エディタと同じ）', 'Space plays and stops (same as the editor)')}</span>}
      <span className="grow" />
      {big && touch && (
        <button className="btn small yt-play" onClick={togglePlay} aria-label={playing ? tr('停止', 'Stop') : tr('再生', 'Play')} title={playing ? tr('停止', 'Stop') : tr('再生', 'Play')}>
          {playing ? Icon.stop(16) : Icon.play(16)}
        </button>
      )}
      {kind !== 'win' && <PlaceSeg labels={kind === 'side' || (big && !touch)} />}
      {kind === 'win' ? (
        <button className="btn small ghost" onClick={() => closeYtWindow()} title={tr('窓を閉じて、動画を元の置き場所に戻す', 'Close the window and put the video back where it was')}>
          {Icon.placeBack(15)}
          {tr('エディタに戻す', 'Back to editor')}
        </button>
      ) : big ? (
        <button
          className="btn small yt-backbtn"
          onClick={() => setYtBig(false)}
          title={touch ? tr('譜面に戻る', 'Back to the chart') : tr('譜面に戻る（Y・Esc）', 'Back to the chart (Y, Esc)')}
          aria-label={tr('譜面に戻る', 'Back to chart')}
        >
          {Icon.placeBack(15)}
          <span>{tr('譜面に戻る', 'Back to chart')}</span>
          {!touch && <kbd>Y</kbd>}
        </button>
      ) : noBig ? null : (
        <button
          className={`btn small ghost yt-bigbtn ${kind === 'panel' || phone ? 'icon' : ''}`}
          onClick={() => setYtBig(true)}
          title={touch ? tr('大きく（上のバーの下を全部動画に）', 'Enlarge (fill everything below the top bar)') : tr('大きく（Y）', 'Enlarge (Y)')}
          aria-label={tr('大きく', 'Enlarge')}
        >
          {Icon.enlarge(15)}
          {kind !== 'panel' && !phone && <span>{tr('大きく', 'Enlarge')}</span>}
          {kind === 'side' && <kbd>Y</kbd>}
        </button>
      )}
    </div>
  );
}

// ---- 動画の枠 ---------------------------------------------------------------------------

/**
 * 動画を出す枠。プレーヤー（層）がこの枠に重なる。prio が大きい枠が優先（大きく）。
 * z: 層の重なりの順（その置き場所の上、メニュー・小窓より下）
 */
export function YtSlot({ prio = 1, z, radius, style }: { prio?: number; z: number; radius: number; style?: React.CSSProperties }) {
  const ref = useRef<HTMLDivElement>(null);
  const error = useYt((s) => s.error);
  const url = useSidecar((s) => s.youtube?.url);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    return registerSlot(el, { prio, z, radius });
  }, [prio, z, radius]);
  return (
    <div ref={ref} className="yt-slot" style={{ borderRadius: radius, ...style }}>
      {error && (
        <div className="yt-error">
          {error}
          <a href={url} target="_blank" rel="noreferrer">
            {tr('YouTubeで開く', 'Open on YouTube')}
          </a>
        </div>
      )}
    </div>
  );
}

// ---- プレーヤーを作る・消す ---------------------------------------------------------------

/**
 * プレーヤーの持ち主（エディタに 1 つ）。置き場所の枠が一度でも出たら作り（パネルを開かないうちは読み込まない）、
 * 動画を替えた・外した・隠したら作り直す・消す。別の窓に出したら窓の中に作り直し、窓の下のバーもここから出す
 */
export function YtHost() {
  const url = useSidecar((s) => s.youtube?.url ?? null);
  const id = url ? youtubeId(url) : null;
  const hidden = useYt((s) => s.hidden);
  const win = useYtView((s) => s.win);
  const pip = useYtWin((s) => s.w);
  const slots = useYtSlots((s) => s.count);
  const [seen, setSeen] = useState<string | null>(null);
  useEffect(() => {
    if (id && slots > 0) setSeen(id);
  }, [id, slots]);
  const go = !!id && !hidden && (seen === id || (win && !!pip));
  useEffect(() => {
    if (!go || !id) return;
    if (win) {
      if (!pip) return;
      void mountPlayer(pip.el, id, pip.ns);
    } else void mountPlayer(layerHost(), id);
    return () => destroyPlayer();
  }, [go, id, win, pip]);
  // 動画を外した・隠したら、別の窓も閉じる
  useEffect(() => {
    if (!id || hidden) closeYtWindow();
  }, [id, hidden]);
  // 動画が無くなったら「大きく」もやめる
  useEffect(() => {
    if (!id || hidden) setYtBig(false);
  }, [id, hidden]);
  return win && pip ? createPortal(<YtBar kind="win" />, pip.bar) : null;
}

// ---- 置き場所ごとの入れ物 -------------------------------------------------------------------

/** 層の重なりの順。PC は譜面の小窓（20）より下、タブレット・スマホは重ねたパネル（30）より上 */
const Z_DESK = 15;
const Z_TOUCH = 31;
const Z_BIG = 33;

/** PC：右のパネルのいちばん上に留める（スクロールしても見える） */
export function YtPanelTop() {
  return (
    <div className="yt-ptop">
      <YtBar kind="panel" />
      <YtSlot z={Z_DESK} radius={7} />
    </div>
  );
}

/** PC：譜面の横の列（境目のドラッグで幅、ダブルクリックで空きいっぱい） */
export function YtDock({ w, children }: { w: number; children?: ReactNode }) {
  const drag = useRef<{ x0: number; w0: number } | null>(null);
  const end = () => {
    drag.current = null;
    document.body.classList.remove('resizing-x');
  };
  return (
    <aside className="yt-dock scroll" aria-label={tr('参照映像（譜面の横）', 'Reference video (beside the chart)')}>
      <div
        className="yt-dock-grip"
        role="separator"
        aria-orientation="vertical"
        aria-label={tr('参照映像の幅', 'Reference video width')}
        title={tr('ドラッグで動画の幅を変える（ダブルクリックで空いている所いっぱい）', 'Drag to resize the video (double-click to fill the free space)')}
        onPointerDown={(e) => {
          if (e.button !== 0) return;
          e.preventDefault();
          (e.target as HTMLElement).setPointerCapture(e.pointerId);
          drag.current = { x0: e.clientX, w0: w };
          document.body.classList.add('resizing-x');
        }}
        onPointerMove={(e) => {
          const d = drag.current;
          if (!d) return;
          setYtView({ sideW: Math.max(DOCK_MIN, Math.round(d.w0 - (e.clientX - d.x0))) });
        }}
        onPointerUp={end}
        onPointerCancel={end}
        onDoubleClick={() => setYtView({ sideW: null })}
      >
        <i />
      </div>
      <YtBar kind="side" />
      <YtSlot z={Z_DESK} radius={7} />
      {children}
    </aside>
  );
}

/** 大きく（Y）：上のバーと再生のバーの下を全部動画に。再生・止める・ループはそのままエディタで */
export function YtBig() {
  const big = useYtView((s) => s.big);
  const win = useYtView((s) => s.win);
  const shown = useYtShown();
  const page = useEditor((s) => s.page);
  const phonePort = useDevice((s) => s.phone && s.portrait);
  // iPhone の縦では大きくしない（譜面の上がもう幅いっぱい）。横で大きくしたまま縦にしたら、譜面に戻る
  useEffect(() => {
    if (big && phonePort) setYtBig(false);
  }, [big, phonePort]);
  if (!big || win || !shown || page !== 'chart' || phonePort) return null;
  return <BigInner />;
}

function BigInner() {
  const tablet = useDevice((s) => s.tablet);
  const phone = useDevice((s) => s.phone);
  const portrait = useDevice((s) => s.portrait);
  const vw = useDevice((s) => s.vw);
  const vh = useDevice((s) => s.vh);
  const stage = useRef<HTMLDivElement>(null);
  const [top, setTop] = useState(0);
  const [size, setSize] = useState({ w: 0, h: 0 });
  // 上のバー・再生のバーは残す（スマホの縦は上のバーだけ、横は全部）
  useLayoutEffect(() => {
    const sel = !tablet ? '.transport' : !phone ? '.t-transport' : portrait ? '.p-top' : null;
    const el = sel ? document.querySelector(sel) : null;
    setTop(el ? Math.round(el.getBoundingClientRect().bottom) : 0);
  }, [tablet, phone, portrait, vw, vh]);
  useLayoutEffect(() => {
    const el = stage.current;
    if (!el) return;
    const fit = () => setSize(fit169(el.clientWidth - 24, el.clientHeight - 24));
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return (
    <div className={`yt-big ${tablet ? 'touch' : ''}`} style={{ top }} role="dialog" aria-label={tr('参照映像（大きく）', 'Reference video (enlarged)')}>
      <YtBar kind="big" />
      <div className="yt-big-stage" ref={stage}>
        {size.w > 0 && <YtSlot prio={10} z={Z_BIG} radius={4} style={{ width: size.w, height: size.h, aspectRatio: 'auto' }} />}
      </div>
    </div>
  );
}

/** iPad 横：右の列（パネル）のいちばん上 */
export function YtColTop() {
  return (
    <div className="yt-tcol">
      <YtBar kind="touch" />
      <YtSlot z={Z_TOUCH} radius={0} />
    </div>
  );
}

/** タブレット・スマホ：原曲のパネル・シートのいちばん上（置き場所がパネルのとき。スクロールしても隠れない） */
export function YtSrcTop() {
  const shown = useYtShown();
  const spot = useYtSpot();
  if (!shown || spot !== 'panel') return null;
  return (
    <div className="yt-srctop">
      <YtBar kind="touch" />
      <YtSlot z={Z_TOUCH} radius={6} />
    </div>
  );
}

/** 縦（iPad・iPhone）：譜面の上。下のつまみで動画の高さ（200 から幅いっぱいまで）、ダブルタップで幅いっぱい */
export function YtTopDock() {
  const topH = useYtView((s) => s.topH);
  const vh = useDevice((s) => s.vh);
  const box = useRef<HTMLDivElement>(null);
  const [fullW, setFullW] = useState(0);
  const [drag, setDrag] = useState<number | null>(null);
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const measure = () => {
      setFullW(el.clientWidth);
      useYtView.setState({ topDockH: el.getBoundingClientRect().height });
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => {
      ro.disconnect();
      useYtView.setState({ topDockH: 0 });
    };
  }, []);
  // 動画の高さ：幅いっぱいの 16:9 まで、画面の 4 割まで
  const maxH = Math.max(TOP_MIN_H, Math.min(Math.floor(((fullW || 320) * 9) / 16), Math.floor(vh * 0.4)));
  const h = Math.max(TOP_MIN_H, Math.min(maxH, drag ?? topH ?? maxH));
  const w = Math.min(fullW || 320, Math.floor((h * 16) / 9));
  const grip = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.preventDefault();
    const el = e.currentTarget;
    el.setPointerCapture(e.pointerId);
    const y0 = e.clientY;
    const h0 = h;
    const t0 = e.timeStamp;
    let moved = false;
    let last = h0;
    const move = (ev: PointerEvent) => {
      const nh = Math.max(TOP_MIN_H, Math.min(maxH, h0 + (ev.clientY - y0)));
      if (!moved && Math.abs(nh - h0) < 6) return;
      moved = true;
      last = nh;
      setDrag(nh);
    };
    const up = (ev: PointerEvent) => {
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerup', up);
      el.removeEventListener('pointercancel', up);
      setDrag(null);
      if (moved) setYtView({ topH: Math.round(last) >= maxH - 2 ? null : Math.round(last) });
      else if (ev.type === 'pointerup' && ev.timeStamp - t0 < 400) lastTap(ev.timeStamp);
    };
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
  };
  // ダブルタップで幅いっぱいに戻す
  const tapAt = useRef(0);
  const lastTap = (t: number) => {
    if (t - tapAt.current < 350) setYtView({ topH: null });
    tapAt.current = t;
  };
  return (
    <div className="yt-top" ref={box}>
      <YtBar kind="touch" />
      <div className="yt-top-video">
        <YtSlot z={Z_TOUCH} radius={6} style={{ width: w, height: Math.floor((w * 9) / 16), aspectRatio: 'auto' }} />
      </div>
      <div className="yt-top-grip" onPointerDown={grip} role="separator" aria-orientation="horizontal" aria-label={tr('動画の高さ（ダブルタップで幅いっぱい）', 'Video height (double-tap to fill the width)')}>
        <i />
      </div>
    </div>
  );
}

/** 参照映像のカード：動画をほかの所に出しているときの札（そこへ行く・ここへ戻すボタン付き） */
export function YtElsewhere({ spot }: { spot: YtSpot }) {
  const text =
    spot === 'side'
      ? tr('動画は「譜面の横」に出しています', 'The video is shown beside the chart')
      : spot === 'top'
        ? tr('動画は「譜面の上」に出しています', 'The video is shown above the chart')
        : spot === 'win'
          ? tr('動画は「別の窓」に出しています', 'The video is in a separate window')
          : '';
  if (!text) return null;
  const icon = spot === 'side' ? Icon.placeSide(15) : spot === 'top' ? Icon.placeTop(15) : Icon.placeWin(15);
  return (
    <div className="yt-elsewhere">
      {icon}
      <span className="grow">{text}</span>
      <button className="btn small ghost" onClick={() => (spot === 'win' ? closeYtWindow() : chooseYtPlace('panel'))}>
        {spot === 'win' ? tr('ここに戻す', 'Bring it back') : spot === 'top' ? tr('ここに出す', 'Show here') : tr('パネルに戻す', 'Back to panel')}
      </button>
    </div>
  );
}

/** 縦の画面：置き場所が「譜面の上」なら出す */
export function YtTopSpot() {
  const shown = useYtShown();
  const spot = useYtSpot();
  return shown && spot === 'top' ? <YtTopDock /> : null;
}

/** iPad 横：置き場所が「どのパネルでも」なら、右の列のいちばん上に出す */
export function YtColSpot() {
  const shown = useYtShown();
  const spot = useYtSpot();
  return shown && spot === 'tside' ? <YtColTop /> : null;
}
