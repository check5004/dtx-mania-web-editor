// 操作の一覧（ヘルプ ›「キーの一覧」F1・?）の中身。キー・マウス・指の操作をここに 1 か所でまとめる。
// - メニュー（src/ui/TopBar.tsx）の右に出すキーも menuKey(id) でここから取るので、メニューと一覧でずれない（src/help/shortcuts.test.ts が見張る）
// - 実際に効かせているのは src/ui/Editor.tsx の onKey と src/ui/ChartCanvas.tsx。キーを足したらここにも足す
// - レーンのキー（A S Z …）は設定で変えられるので、ここには書かず、一覧の窓が今の割り当てを出す
import { tr } from '../i18n';
import { PC_OS } from '../platform';

export type HelpCat = 'play' | 'edit' | 'cand' | 'view' | 'file' | 'mouse';

export interface HelpKey {
  id: string;
  cat: HelpCat;
  /** 押すキー（「Ctrl+S」の形。同じ働きのキーは並べる） */
  keys: string[];
  /** すること */
  text: string;
  /** 補足（小さく出す） */
  note?: string;
  /** 探すときだけに使う別の言い方 */
  also?: string;
}

/** 分類の名前 */
export function catName(c: HelpCat): string {
  return {
    play: tr('再生・ループ', 'Playback and loop'),
    edit: tr('置く・直す', 'Place and edit'),
    cand: tr('候補（TAB補完・AI）', 'Suggestions (Tab completion, AI)'),
    view: tr('見え方・グリッド', 'View and grid'),
    file: tr('ファイル・ヘルプ', 'File and help'),
    mouse: tr('マウス', 'Mouse'),
  }[c];
}

/** 並べる順（左の列から） */
export const CATS: readonly HelpCat[] = ['play', 'mouse', 'edit', 'cand', 'view', 'file'];

export function helpKeys(): HelpKey[] {
  return [
    // ---- 再生・ループ
    { id: 'play', cat: 'play', keys: ['Space'], text: tr('再生・停止', 'Play / stop'), note: tr('止めると ▶ に戻る', 'stopping returns to ▶') },
    { id: 'stopHere', cat: 'play', keys: ['Shift+Space'], text: tr('ここで止める', 'Stop here'), note: tr('▶ を止めた所へ', 'moves ▶ here') },
    { id: 'playTop', cat: 'play', keys: ['F5'], text: tr('最初から再生', 'Play from start') },
    { id: 'playCursor', cat: 'play', keys: ['F6'], text: tr('▶ の位置から再生', 'Play from ▶') },
    { id: 'stop', cat: 'play', keys: ['F7'], text: tr('停止', 'Stop') },
    { id: 'home', cat: 'play', keys: ['Home'], text: tr('▶ を曲の頭へ', 'Move ▶ to the start') },
    { id: 'loopAB', cat: 'play', keys: ['I', 'O'], text: tr('今の位置をループの A・B に', 'Set loop A / B here') },
    { id: 'loop', cat: 'play', keys: ['/'], text: tr('ループのオン・オフ', 'Loop on / off'), also: tr('くり返し', 'repeat') },
    { id: 'mute', cat: 'play', keys: ['Alt+1', 'Alt+2'], text: tr('原曲・譜面の音をミュート', 'Mute the original / the chart') },
    { id: 'tap', cat: 'play', keys: ['T'], text: tr('曲に合わせて叩いて BPM を測る', 'Tap along to measure the BPM') },
    // ---- マウス
    { id: 'm.place', cat: 'mouse', keys: [tr('クリック', 'Click')], text: tr('チップを置く', 'Place a chip') },
    { id: 'm.alt', cat: 'mouse', keys: [tr('Shift+クリック', 'Shift+Click')], text: tr('HHオープン・左バスドラム・リム', 'HH open, left bass drum, rim'), note: tr('シンバルの列ではチョーク', 'choke on cymbal lanes'), also: tr('チョーク', 'choke') },
    { id: 'm.del', cat: 'mouse', keys: [tr('ダブルクリック', 'Double-click')], text: tr('チップを消す', 'Delete a chip'), note: tr('右ボタンでなぞるとまとめて', 'drag with the right button for several') },
    { id: 'm.menu', cat: 'mouse', keys: [tr('右クリック', 'Right-click')], text: tr('その場所のメニュー', 'Menu for what you clicked'), note: tr('チップ・空き・小節番号・ループの帯', 'chip, empty spot, measure number, loop strip') },
    { id: 'm.box', cat: 'mouse', keys: [tr('空きをドラッグ', 'Drag empty space')], text: tr('範囲を選ぶ', 'Select a range') },
    { id: 'm.move', cat: 'mouse', keys: [tr('チップをドラッグ', 'Drag a chip')], text: tr('動かす', 'Move it') },
    { id: 'm.cursor', cat: 'mouse', keys: [tr('小節番号をクリック', 'Click a measure number')], text: tr('▶ をそこへ', 'Move ▶ there'), note: tr('波形・下のトラックでも', 'also on the waveform and tracks') },
    { id: 'm.vel', cat: 'mouse', keys: [tr('Alt+ホイール', 'Alt+Wheel')], text: tr('選んだチップのベロシティ', 'Velocity of the selected chips') },
    // ---- 置く・直す
    { id: 'undo', cat: 'edit', keys: ['Ctrl+Z', 'Ctrl+Y'], text: tr('元に戻す・やり直す', 'Undo / redo') },
    { id: 'clip', cat: 'edit', keys: ['Ctrl+X', 'Ctrl+C', 'Ctrl+V'], text: tr('切り取り・コピー・貼り付け', 'Cut / copy / paste') },
    { id: 'dup', cat: 'edit', keys: ['Ctrl+D'], text: tr('前の小節をここに複製', 'Duplicate the previous measure here'), also: tr('コピー', 'copy') },
    { id: 'all', cat: 'edit', keys: ['Ctrl+A', 'Esc'], text: tr('すべて選択・選択を解除', 'Select all / deselect') },
    { id: 'del', cat: 'edit', keys: ['Delete'], text: tr('選んだチップを消す', 'Delete the selected chips') },
    { id: 'moveT', cat: 'edit', keys: ['↑', '↓'], text: tr('選んだチップを 1 グリッド動かす', 'Move the selection one grid step'), note: tr('選んでいなければ ▶。Shift で 4 拍', 'or ▶ if nothing is selected; Shift = 4 beats') },
    { id: 'moveL', cat: 'edit', keys: ['←', '→'], text: tr('となりのレーンへ', 'Move to the next lane') },
    { id: 'preset', cat: 'edit', keys: ['1', '2', '3'], text: tr('置く強さ（強・中・弱）', 'Strength to place (hard, mid, soft)'), also: tr('ベロシティ', 'velocity') },
    { id: 'velNudge', cat: 'edit', keys: ['Alt+↑', 'Alt+↓'], text: tr('選んだチップのベロシティ', 'Velocity of the selected chips'), note: tr('Shift で 1 ずつ', 'Shift = by 1') },
    { id: 'velMode', cat: 'edit', keys: ['V'], text: tr('ベロシティの編集', 'Velocity editing') },
    { id: 'fx', cat: 'edit', keys: ['E'], text: tr('エフェクトの編集', 'Effect editing') },
    { id: 'flam', cat: 'edit', keys: ['Alt+F'], text: tr('フラムにする／1 打に戻す', 'Make a flam / back to one hit') },
    { id: 'find', cat: 'edit', keys: ['Ctrl+F'], text: tr('検索と置換・レーンの入れ替え', 'Find, replace, swap lanes'), note: tr('F3 で次へ', 'F3 = next') },
    // ---- 候補
    { id: 'tab', cat: 'cand', keys: ['Tab'], text: tr('点線の続きを入れる', 'Accept the dotted notes'), note: tr('Shift+Tab は 1 小節だけ', 'Shift+Tab = one measure'), also: tr('補完', 'completion') },
    { id: 'summon', cat: 'cand', keys: ['Alt+]', 'Alt+['], text: tr('次・前の候補', 'Next / previous suggestion'), note: tr('点線が無ければ呼び出す', 'summons one if none') },
    { id: 'dismiss', cat: 'cand', keys: ['Esc'], text: tr('点線を消す', 'Dismiss the dotted notes') },
    { id: 'gen', cat: 'cand', keys: ['Alt+G'], text: tr('▶ の小節を AI で作る', 'Generate the ▶ measure with AI') },
    // ---- 見え方・グリッド
    { id: 'grid', cat: 'view', keys: ['[', ']'], text: tr('グリッドを粗く・細かく', 'Coarser / finer grid') },
    { id: 'zoom', cat: 'view', keys: [tr('Ctrl+ホイール', 'Ctrl+Wheel')], text: tr('拡大・縮小', 'Zoom'), note: tr('Ctrl と + − でも', 'or Ctrl with + −') },
    { id: 'preview', cat: 'view', keys: ['P', 'Shift+P'], text: tr('DTXMania風プレビュー・全画面', 'DTXMania-style preview / full screen') },
    { id: 'bigVideo', cat: 'view', keys: ['Y'], text: tr('参照映像を大きく', 'Enlarge the reference video') },
    // ---- ファイル・ヘルプ
    { id: 'save', cat: 'file', keys: ['Ctrl+S'], text: tr('保存', 'Save') },
    { id: 'saveAs', cat: 'file', keys: ['Ctrl+Shift+S'], text: tr('名前を付けて保存', 'Save as') },
    { id: 'open', cat: 'file', keys: ['Ctrl+O'], text: tr('曲フォルダを開く', 'Open a song folder') },
    { id: 'back', cat: 'file', keys: ['Esc', PC_OS === 'mac' ? 'Ctrl+[' : 'Alt+←'], text: tr('設定などのページから戻る', 'Go back from settings and other pages') },
    { id: 'help', cat: 'file', keys: ['F1', '?'], text: tr('この一覧', 'This list') },
  ];
}

/** 指の操作（iPad・iPhone） */
export interface TouchHelp {
  id: string;
  icon: 'tap' | 'dbl' | 'hold' | 'lift' | 'hand' | 'pinch' | 'two' | 'pad' | 'select';
  how: string;
  text: string;
  note?: string;
}

export function touchHelp(phone: boolean): TouchHelp[] {
  return [
    {
      id: 'tap',
      icon: 'tap',
      how: tr('レーンをタップ', 'Tap a lane'),
      text: tr('チップを置く', 'Place a chip'),
      note: phone ? tr('触れている間は吹き出しで位置を見て、離すと置く', 'a bubble shows the spot; lift to place') : tr('強さは左の 強・中・弱', 'set strength with Hard, Mid, Soft on the left'),
    },
    { id: 'dbl', icon: 'dbl', how: tr('ダブルタップ', 'Double-tap'), text: tr('チップを消す', 'Delete a chip') },
    { id: 'hold', icon: 'hold', how: tr('長押し', 'Long-press'), text: tr('その場所のメニュー', 'Menu for that spot'), note: tr('チップ・空き・小節番号', 'chip, empty spot, measure number') },
    { id: 'lift', icon: 'lift', how: tr('チップを長押しして動かす', 'Long-press a chip and drag'), text: tr('チップを動かす', 'Move the chip') },
    { id: 'scroll', icon: 'hand', how: tr('1 本指でなぞる', 'Drag with one finger'), text: tr('スクロール', 'Scroll') },
    { id: 'pinch', icon: 'pinch', how: tr('ピンチ', 'Pinch'), text: tr('拡大・縮小', 'Zoom') },
    { id: 'two', icon: 'two', how: tr('2 本指でタップ', 'Two-finger tap'), text: tr('元に戻す', 'Undo'), note: tr('3 本指でやり直す', 'three fingers to redo') },
    { id: 'sel', icon: 'select', how: tr('「選ぶ」にしてなぞる', 'Pick Select, then drag'), text: tr('範囲を選ぶ', 'Select a range') },
    { id: 'pad', icon: 'pad', how: tr('「パッド」を叩く', 'Hit the Pads'), text: tr('試し打ち・ステップ入力・録音', 'Try sounds, step entry, record') },
  ];
}

/** Mac では Ctrl を ⌘、Alt を ⌥、Shift を ⇧ に */
export function keyCaps(combo: string, mac = PC_OS === 'mac'): string[] {
  return combo.split('+').map((k) => (mac ? ({ Ctrl: '⌘', Alt: '⌥', Shift: '⇧' }[k] ?? k) : k));
}

/** メニューの右に出すキー（id は helpKeys の id、i は何番目のキーか） */
export function menuKey(id: string, i = 0): string {
  const k = helpKeys().find((x) => x.id === id)?.keys[i] ?? '';
  return PC_OS === 'mac' ? keyCaps(k).join('') : k;
}
