import { describe, expect, it } from 'vitest';
import { audioOfVideo, clipBox, deskYtOf, DOCK_MIN, dockWidth, fit169, mostlyShown, OWN_ECHO_MS, PANEL_MIN_W, userAction, VIDEO_CLICK_MS, videoOfAudio, YT_STATE } from './ytMath';

describe('fit169', () => {
  it('幅が余れば高さに合わせ、高さが余れば幅に合わせる', () => {
    expect(fit169(1000, 300)).toEqual({ w: 533, h: 300 });
    expect(fit169(400, 1000)).toEqual({ w: 400, h: 225 });
    expect(fit169(1920, 1080)).toEqual({ w: 1920, h: 1080 });
  });

  it('枠が無ければ 0', () => {
    expect(fit169(0, 500)).toEqual({ w: 0, h: 0 });
    expect(fit169(-10, -10)).toEqual({ w: 0, h: 0 });
  });
});

describe('dockWidth（譜面の横の幅）', () => {
  it('譜面は狭めず、右の空きだけを使う。空きが足りなければ出さない', () => {
    expect(dockWidth(1300, 830, null)).toBe(470);
    expect(dockWidth(830 + DOCK_MIN, 830, null)).toBe(DOCK_MIN);
    expect(dockWidth(830 + DOCK_MIN - 1, 830, null)).toBeNull();
  });

  it('自分で決めた幅は、最小と空きのあいだに収める', () => {
    expect(dockWidth(1300, 830, 420)).toBe(420);
    expect(dockWidth(1300, 830, 100)).toBe(DOCK_MIN);
    expect(dockWidth(1300, 830, 2000)).toBe(470);
  });
});

describe('deskYtOf（PC の置き場所）', () => {
  it('動画が無い・別の窓なら、譜面の横も右のパネルの広げも無し', () => {
    expect(deskYtOf(1500, 830, false, null, null, true)).toEqual({ dockW: null, rightMin: 0 });
  });

  it('自動：空きがあれば譜面の横、無ければ右のパネル（広げる）', () => {
    expect(deskYtOf(1500, 830, true, null, null, true)).toEqual({ dockW: 670, rightMin: 0 });
    expect(deskYtOf(1000, 830, true, null, null, true)).toEqual({ dockW: null, rightMin: PANEL_MIN_W });
  });

  it('パネルに決めたら、空きがあっても右のパネル', () => {
    expect(deskYtOf(1500, 830, true, 'panel', null, true)).toEqual({ dockW: null, rightMin: PANEL_MIN_W });
  });

  it('右のパネルにカードが出ていない（ベロシティの編集など）なら広げない', () => {
    expect(deskYtOf(1000, 830, true, 'side', null, false)).toEqual({ dockW: null, rightMin: 0 });
  });
});

describe('動画の秒と原曲の秒', () => {
  it('ずれだけなら足し引き', () => {
    const yt = { url: 'u', offset: 1.42 };
    expect(videoOfAudio(10, yt)).toBeCloseTo(11.42, 9);
    expect(audioOfVideo(11.42, yt)).toBeCloseTo(10, 9);
    expect(videoOfAudio(3, null)).toBe(3);
  });

  it('所ごとの差（ライブのテンポの揺れ）があっても、逆に戻すと元の秒', () => {
    const yt = {
      url: 'u',
      offset: 0.5,
      anchors: [
        { a: 10, d: 0 },
        { a: 60, d: 0.6 },
        { a: 120, d: 1.5 },
      ],
    };
    for (const a of [0, 12.3, 45, 90, 150]) expect(audioOfVideo(videoOfAudio(a, yt), yt)).toBeCloseTo(a, 3);
  });
});

describe('userAction（動画を押したか、エディタの命令の返事か）', () => {
  const t0 = 10000;

  it('エディタが動画を動かしたすぐあとの知らせは返事とみなす', () => {
    expect(userAction(YT_STATE.playing, t0 + OWN_ECHO_MS - 1, t0, false)).toBeNull();
    expect(userAction(YT_STATE.paused, t0 + 100, t0, true)).toBeNull();
  });

  it('止まっているエディタの横で動き出したら再生、再生中に止まったら停止', () => {
    expect(userAction(YT_STATE.playing, t0 + OWN_ECHO_MS + 1, t0, false)).toBe('play');
    expect(userAction(YT_STATE.paused, t0 + OWN_ECHO_MS + 1, t0, true)).toBe('pause');
  });

  it('動画を押したばかりなら、エディタが動画を動かした直後でも動画を押したものとみなす', () => {
    expect(userAction(YT_STATE.paused, t0 + 100, t0, true, t0 + 50)).toBe('pause');
    expect(userAction(YT_STATE.playing, t0 + 100, t0, false, t0 + 50)).toBe('play');
    // 押してからしばらく経っていれば、ふつうの返事
    expect(userAction(YT_STATE.paused, t0 + 100, t0, true, t0 - VIDEO_CLICK_MS)).toBeNull();
  });

  it('同じ向きの知らせ・読み込み中は何もしない', () => {
    expect(userAction(YT_STATE.playing, t0 + 5000, t0, true)).toBeNull();
    expect(userAction(YT_STATE.paused, t0 + 5000, t0, false)).toBeNull();
    expect(userAction(YT_STATE.buffering, t0 + 5000, t0, false)).toBeNull();
    expect(userAction(YT_STATE.ended, t0 + 5000, t0, true)).toBeNull();
  });
});

describe('clipBox・mostlyShown（動画が見えているか）', () => {
  const r = { left: 100, top: 100, right: 500, bottom: 325, width: 400, height: 225 };

  it('はみ出しを切る親と画面で切る', () => {
    expect(clipBox(r, [{ left: 0, top: 200, right: 1000, bottom: 1000 }], 1920, 1080)).toEqual({ left: 100, top: 200, right: 500, bottom: 325 });
    expect(clipBox(r, [], 300, 1080)).toEqual({ left: 100, top: 100, right: 300, bottom: 325 });
  });

  it('見えなければ null', () => {
    expect(clipBox(r, [{ left: 600, top: 0, right: 900, bottom: 900 }], 1920, 1080)).toBeNull();
    expect(clipBox(r, [], 1920, 50)).toBeNull();
  });

  it('半分以上見えていれば見えているとみなす', () => {
    expect(mostlyShown(r, clipBox(r, [], 1920, 1080))).toBe(true);
    expect(mostlyShown(r, { left: 100, top: 100, right: 300, bottom: 325 })).toBe(true);
    expect(mostlyShown(r, { left: 100, top: 100, right: 299, bottom: 325 })).toBe(false);
    expect(mostlyShown(r, null)).toBe(false);
    expect(mostlyShown({ width: 0, height: 0 }, { left: 0, top: 0, right: 1, bottom: 1 })).toBe(false);
  });
});
