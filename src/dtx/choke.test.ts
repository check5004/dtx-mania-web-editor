import { describe, expect, it } from 'vitest';
import { CHOKE_LANES, chokeChannel, chokeLane, hasChokes } from './choke';
import { CH, DRUM_LANES } from './model';
import { parseDtx } from './parse';
import { serializeDtx } from './serialize';

const laneOf = (key: string) => DRUM_LANES.findIndex((l) => l.key === key);

describe('シンバルのチョーク', () => {
  it('DTXManiaST と同じチャンネル（シンバルのレーン＋0x30）', () => {
    expect(CHOKE_LANES).toEqual([laneOf('LC'), laneOf('CY'), laneOf('RD')]);
    expect(chokeChannel(laneOf('LC'))).toBe(0x4a);
    expect(chokeChannel(laneOf('CY'))).toBe(0x46);
    expect(chokeChannel(laneOf('RD'))).toBe(0x49);
    // ハイハットやスネアには無い
    expect(chokeChannel(laneOf('HH'))).toBeNull();
    expect(chokeChannel(laneOf('SD'))).toBeNull();
    for (const l of CHOKE_LANES) expect(chokeLane(chokeChannel(l)!)).toBe(l);
    // HHオープン＋0x30（48）や、シンバルそのもののチャンネルはチョークでない
    for (const ch of [0x48, 0x41, 0x42, CH.CY, CH.LC, CH.RD]) expect(chokeLane(ch)).toBeNull();
  });

  it('読んで書いても残る（ほかのチャンネルと同じく小節ごとの行）', () => {
    const text = '#BPM 120\n#WAV01 crash.ogg\n#00116: 01000000\n#00146: 00010000\n#0024A: 01\n';
    const { doc } = parseDtx(text);
    expect(hasChokes(doc.chips)).toBe(true);
    const out = serializeDtx(doc);
    expect(out).toContain('#00146: 00010000');
    expect(out).toContain('#0024A: 01');
    expect(hasChokes(parseDtx('#BPM 120\n#00116: 01\n').doc.chips)).toBe(false);
  });
});
