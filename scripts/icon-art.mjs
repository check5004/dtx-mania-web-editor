// アプリのアイコンの絵（右上を折った紙にエディタの譜面を書き、そこへ鉛筆で書き込む。地はアプリの青）。
// scripts/make-pwa-images.mjs（PWA のアイコン・ファビコン・iPad の起動画面）と
// scripts/readme/（README の図）が使う。絵を変えたら node scripts/make-pwa-images.mjs で作り直す。
// 2026-12-06 のアイコンのコンテストで選んだ案（4「譜面のシート」）。
//
// - iconSvg({ mode }) … 512×512 の SVG
//     'any'      角丸のタイル（まわりは透明）。public/icons/icon.svg・icon-192/512.png・起動画面
//     'full'     全面（角丸なし）。iOS の apple-touch-icon（角は iOS が丸める）
//     'maskable' 全面の地に、絵を内側 80% の円に収める（Android・Chrome が丸や角丸に切り抜く）
// - MARK_SVG … 16〜32px 用の小さい版。ファビコンと画面左上のロゴ
// - iconParts() … 地（bg）と絵（fg）を分けて返す
// - README の看板のアニメーション用の部品: SHEET・sheetBase()・sheetLanes()・sheetLine()・sheetChip()・pencilSvg()・PENCIL

/** 譜面のレーン（左から）。色はレーンの色（src/dtx/model.ts の DRUM_LANES） */
export const ICON_LANES = [
  { key: 'HH', color: '#4FC3F7' },
  { key: 'SD', color: '#FFD54F' },
  { key: 'BD', color: '#9C84E0' },
];

const r = (v) => Math.round(v * 10) / 10;

/** 紙（右上を折る）。x・y・w・h、折り返し fold */
export const SHEET = { x: 92, y: 58, w: 300, h: 396, fold: 78, rx: 26 };
const S = SHEET;
const sheetPath = ({ x, y, w, h, fold: k, rx }) =>
  `M${x + rx} ${y} L${x + w - k} ${y} L${x + w} ${y + k} L${x + w} ${y + h - rx} Q${x + w} ${y + h} ${x + w - rx} ${y + h} L${x + rx} ${y + h} Q${x} ${y + h} ${x} ${y + h - rx} L${x} ${y + rx} Q${x} ${y} ${x + rx} ${y} Z`;
export const SHEET_PATH = sheetPath(S);

/** 紙の上の譜面の寸法（時間は下から上へ。t は 8 分の数、t=0 が下の小節線） */
const G = { x0: S.x + 30, laneW: 74, gap: 10, y0: S.y + S.h - 44, step: 40, top: S.y + 22, bottom: S.y + S.h - 22, chipW: 56, chipH: 20 };
export const SHEET_GRID = G;
/** レーン li の真ん中の x */
export const laneX = (li) => G.x0 + li * (G.laneW + G.gap) + G.laneW / 2;
/** 時間 t の y */
export const rowY = (t) => G.y0 - t * G.step;

/** 8 ビート（HH の 8 分、SD の 2・4 拍、BD の 1 拍・2 拍の裏・3 拍）。[レーン, t] */
export const ICON_NOTES = [
  [0, 0], [0, 1], [0, 2], [0, 3], [0, 4], [0, 5], [0, 6], [0, 7],
  [1, 2],
  [2, 0], [2, 3], [2, 4],
];
/** 鉛筆が書いているチップ（SD の 4 拍目） */
export const ICON_HERO = [1, 6];

/** 鉛筆（芯の先の位置・向き・長さ・太さ） */
export const PENCIL = { x: laneX(1) + 26, y: rowY(6) + 2, angle: 44, len: 262, w: 62 };

export const ICON_DEFS = `<defs>
  <linearGradient id="ic-bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#63D0FF"/><stop offset="1" stop-color="#2468D8"/></linearGradient>
  <linearGradient id="ic-paper" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1D2739"/><stop offset="1" stop-color="#0C1018"/></linearGradient>
  <linearGradient id="ic-fold" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#5A6B86"/><stop offset="1" stop-color="#2C3850"/></linearGradient>
  <linearGradient id="ic-gloss" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity="0.5"/><stop offset="0.48" stop-color="#fff" stop-opacity="0.06"/><stop offset="1" stop-color="#000" stop-opacity="0.14"/></linearGradient>
  <linearGradient id="ic-wood" gradientUnits="userSpaceOnUse" x1="0" y1="-31" x2="0" y2="31"><stop offset="0" stop-color="#F8E0B6"/><stop offset="1" stop-color="#E9C08A"/></linearGradient>
  <linearGradient id="ic-fer" gradientUnits="userSpaceOnUse" x1="0" y1="-31" x2="0" y2="31"><stop offset="0" stop-color="#7C8794"/><stop offset="0.22" stop-color="#F4F7FA"/><stop offset="0.55" stop-color="#B4BEC9"/><stop offset="0.8" stop-color="#E3E8EE"/><stop offset="1" stop-color="#5D6774"/></linearGradient>
  <linearGradient id="ic-er" gradientUnits="userSpaceOnUse" x1="0" y1="-31" x2="0" y2="31"><stop offset="0" stop-color="#FFC2D4"/><stop offset="0.5" stop-color="#FF8DB0"/><stop offset="1" stop-color="#D65F86"/></linearGradient>
  <filter id="ic-soft" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="9"/></filter>
  <filter id="ic-glow" x="-60%" y="-120%" width="220%" height="340%"><feGaussianBlur stdDeviation="7"/></filter>
  <clipPath id="ic-sheet"><path d="${SHEET_PATH}"/></clipPath>
</defs>`;

/** 影（ぼかした黒）。inner は塗りのある形 */
const shadow = (inner, dx, dy, op) => `<g transform="translate(${dx} ${dy})" opacity="${op}" filter="url(#ic-soft)">${inner.replace(/fill="[^"]*"/g, 'fill="#000"')}</g>`;

/** チップ 1 つ（レーン li・時間 t）。glow で光らせる（鉛筆が書いている所） */
export function sheetChip(li, t, { glow = false } = {}) {
  const { chipW: w, chipH: h } = G;
  const x = r(laneX(li) - w / 2), y = r(rowY(t) - h / 2), rx = r(h * 0.32);
  const color = ICON_LANES[li].color;
  const g = glow ? `<rect x="${x - 4}" y="${y - 4}" width="${w + 8}" height="${h + 8}" rx="${rx + 4}" fill="${color}" opacity="0.75" filter="url(#ic-glow)"/>` : '';
  return `${g}<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" fill="${color}"/><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" fill="url(#ic-gloss)"/>`;
}

/** 時間 t の横線（小節線・拍・8 分で濃さが違う） */
export function sheetLine(t) {
  const m = ((t % 8) + 8) % 8;
  const [op, w] = m === 0 ? [0.3, 3] : m % 2 === 0 ? [0.13, 2] : [0.06, 1.5];
  const left = G.x0 - 6, right = G.x0 + 3 * G.laneW + 2 * G.gap + 6;
  return `<line x1="${left}" y1="${r(rowY(t))}" x2="${right}" y2="${r(rowY(t))}" stroke="#fff" stroke-opacity="${op}" stroke-width="${w}"/>`;
}

/** レーンの帯（動かない） */
export const sheetLanes = () => ICON_LANES.map((_, li) => `<rect x="${r(laneX(li) - G.laneW / 2)}" y="${G.top}" width="${G.laneW}" height="${G.bottom - G.top}" fill="#fff" opacity="0.04"/>`).join('');

/** 紙（影・紙・譜面の帯 inner・折り返し・縁）。inner は紙の形で切り抜く */
export function sheetBase(inner = '') {
  const fx = S.x + S.w - S.fold;
  return (
    shadow(`<path d="${SHEET_PATH}" fill="#000"/>`, 8, 16, 0.4) +
    `<path d="${SHEET_PATH}" fill="url(#ic-paper)"/><g clip-path="url(#ic-sheet)">${inner}</g>` +
    `<path d="M${fx} ${S.y} L${fx + 8} ${S.y + S.fold - 16} Q${fx + 10} ${S.y + S.fold - 6} ${fx + 20} ${S.y + S.fold - 4} L${S.x + S.w} ${S.y + S.fold} Z" fill="url(#ic-fold)"/>` +
    `<path d="${SHEET_PATH}" fill="none" stroke="#fff" stroke-opacity="0.12" stroke-width="2"/>`
  );
}

/** 鉛筆（先が PENCIL.x,y。影つき） */
export function pencilSvg({ x = PENCIL.x, y = PENCIL.y, angle = PENCIL.angle } = {}) {
  const { len, w } = PENCIL;
  const h = w / 2;
  const g = len * 0.075; // 芯
  const c = len * 0.21; // 削った木の終わり
  const fEnd = len * 0.79; // 胴の終わり（口金の始まり）
  const ferr = len * 0.085;
  const gw = h * (g / c);
  const d = w * 0.13;
  const T = `translate(${r(x)} ${r(y)}) rotate(${angle})`;
  const end = `L${r(len - h * 0.4)} ${-h} Q${r(len)} ${-h} ${r(len)} ${r(-h + h * 0.4)} L${r(len)} ${r(h - h * 0.4)} Q${r(len)} ${h} ${r(len - h * 0.4)} ${h}`;
  const sil = `<path d="M0 0 L${r(c)} ${-h} ${end} L${r(c)} ${h} Z" fill="#000"/>`;
  const body = ['#FFE08A', '#FFC23D', '#E39A12'];
  const facets = [
    [-h, -h / 3, body[0]],
    [-h / 3, h / 3, body[1]],
    [h / 3, h, body[2]],
  ]
    .map(([a, b, col]) => `<path d="M${r(c)} ${r(a)} Q${r(c - 2 * d)} ${r((a + b) / 2)} ${r(c)} ${r(b)} L${r(fEnd)} ${r(b)} L${r(fEnd)} ${r(a)} Z" fill="${col}"/>`)
    .join('');
  return (
    shadow(`<g transform="${T}">${sil}</g>`, 9, 13, 0.55) +
    `<g transform="${T}">
<path d="M${r(g * 0.9)} ${r(-gw * 0.9)} L${r(c + d)} ${-h} L${r(c + d)} ${h} L${r(g * 0.9)} ${r(gw * 0.9)} Z" fill="url(#ic-wood)"/>
<path d="M0 0 L${r(g)} ${r(-gw)} L${r(g)} ${r(gw)} Z" fill="#2A3242"/>
<path d="M0 0 L${r(g)} ${r(-gw)} L${r(g)} ${r(-gw * 0.15)} Z" fill="#59647A"/>
${facets}
<line x1="${r(c + d)}" y1="${r(-h * 0.62)}" x2="${r(fEnd - 4)}" y2="${r(-h * 0.62)}" stroke="#fff" stroke-opacity="0.45" stroke-width="${r(w * 0.07)}" stroke-linecap="round"/>
<rect x="${r(fEnd)}" y="${-h}" width="${r(ferr)}" height="${w}" fill="url(#ic-fer)"/>
${[0.3, 0.62].map((k) => `<rect x="${r(fEnd + ferr * k)}" y="${-h}" width="${r(w * 0.05)}" height="${w}" fill="#000" opacity="0.18"/>`).join('')}
<path d="M${r(fEnd + ferr)} ${-h} ${end} L${r(fEnd + ferr)} ${h} Z" fill="url(#ic-er)"/>
</g>`
  );
}

/** 地（bg）と絵（fg）を分けて返す（fg は 512×512 の座標） */
export function iconParts() {
  const bg = `<rect width="512" height="512" fill="url(#ic-bg)"/><circle cx="120" cy="90" r="260" fill="#fff" opacity="0.08"/>`;
  const isHero = ([li, t]) => li === ICON_HERO[0] && t === ICON_HERO[1];
  const inner =
    sheetLanes() +
    Array.from({ length: 9 }, (_, t) => sheetLine(t)).join('') +
    ICON_NOTES.filter((n) => !isHero(n))
      .map(([li, t]) => sheetChip(li, t))
      .join('') +
    sheetChip(ICON_HERO[0], ICON_HERO[1], { glow: true });
  const fg = sheetBase(inner) + pencilSvg();
  return { bg, fg };
}

/** 512×512 のアイコンの SVG */
export function iconSvg({ mode = 'any' } = {}) {
  const { bg, fg } = iconParts();
  const open = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">';
  if (mode === 'full') return `${open}${ICON_DEFS}${bg}${fg}</svg>\n`;
  if (mode === 'maskable') {
    // 絵を円の中心に寄せて 80% に。紙の角と鉛筆の端も半径 0.4×512 の円の内側に入る
    return `${open}${ICON_DEFS}${bg}<g transform="translate(256 256) scale(0.8) translate(-256 -256)">${fg}</g></svg>\n`;
  }
  // any: 角丸のタイル。縁に薄い線を入れて、明るい所に置いても形が分かるようにする
  return `${open}${ICON_DEFS}<clipPath id="ic-tile"><rect x="16" y="16" width="480" height="480" rx="108"/></clipPath>
<g clip-path="url(#ic-tile)"><g transform="translate(16 16) scale(0.9375)">${bg}${fg}</g></g>
<rect x="17" y="17" width="478" height="478" rx="107" fill="none" stroke="#FFFFFF" stroke-opacity="0.16" stroke-width="2"/></svg>\n`;
}

/** 16〜32px 用の小さい版（64×64）。ファビコンと画面左上のロゴ。紙・HH のチップ・光る SD・鉛筆だけ */
export const MARK_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
<defs>
  <linearGradient id="mk-bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#63D0FF"/><stop offset="1" stop-color="#2468D8"/></linearGradient>
  <linearGradient id="mk-pen" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFE08A"/><stop offset="1" stop-color="#E39A12"/></linearGradient>
</defs>
<rect width="64" height="64" rx="14" fill="url(#mk-bg)"/>
<path d="M14 8 H38 L48 18 V52 Q48 56 44 56 H14 Q10 56 10 52 V12 Q10 8 14 8 Z" fill="#111827"/>
<path d="M38 8 L39.5 16.5 L48 18 Z" fill="#4A5A75"/>
<rect x="14" y="14" width="10" height="4.5" rx="1.6" fill="#4FC3F7"/><rect x="14" y="24" width="10" height="4.5" rx="1.6" fill="#4FC3F7"/><rect x="14" y="34" width="10" height="4.5" rx="1.6" fill="#4FC3F7"/><rect x="14" y="44" width="10" height="4.5" rx="1.6" fill="#4FC3F7"/>
<rect x="27" y="24" width="10" height="4.5" rx="1.6" fill="#FFD54F"/>
<g transform="translate(37.5 26.5) rotate(44)"><path d="M0 0 L7.5 -5.3 L7.5 5.3 Z" fill="#F3D3A2"/><path d="M0 0 L2.8 -2 L2.8 2 Z" fill="#2A3242"/><rect x="7.5" y="-5.3" width="22" height="10.6" fill="url(#mk-pen)"/><rect x="29.5" y="-5.3" width="3" height="10.6" fill="#D5DCE4"/><path d="M32.5 -5.3 H35 Q37 -5.3 37 -3.3 V3.3 Q37 5.3 35 5.3 H32.5 Z" fill="#FF8DB0"/></g>
<rect x="0.75" y="0.75" width="62.5" height="62.5" rx="13.3" fill="none" stroke="#FFFFFF" stroke-opacity="0.22" stroke-width="1.5"/>
</svg>
`;
