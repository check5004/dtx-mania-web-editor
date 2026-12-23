import { describe, expect, it } from 'vitest';
import { recentDiffName } from './format';

describe('最近の曲の札の難易度の名前', () => {
  it('ファイル名から分かる難易度は、略さない名前で出す（MSTR ではなく MASTER）', () => {
    expect(recentDiffName({ fileName: 'mstr.dtx' })).toBe('MASTER');
    expect(recentDiffName({ fileName: 'ext.dtx' })).toBe('EXTREME');
    expect(recentDiffName({ fileName: 'adv.dtx' })).toBe('ADVANCED');
    expect(recentDiffName({ fileName: 'bsc.dtx' })).toBe('BASIC');
    expect(recentDiffName({ fileName: 'song-mas.DTX' })).toBe('MASTER');
  });

  it('控えに入っている名前がファイル名と同じ（set.def が無い曲）なら、ファイル名から決める', () => {
    expect(recentDiffName({ fileName: 'mstr.dtx', label: 'mstr' })).toBe('MASTER');
    expect(recentDiffName({ fileName: 'MSTR.dtx', label: 'MSTR' })).toBe('MASTER');
  });

  it('set.def の名前があれば、作者の付けた名前のまま', () => {
    expect(recentDiffName({ fileName: 'mstr.dtx', label: 'ULTIMATE' })).toBe('ULTIMATE');
    expect(recentDiffName({ fileName: '01.dtx', label: 'EXTREME' })).toBe('EXTREME');
  });

  it('分からないファイル名は、拡張子なしを大文字で', () => {
    expect(recentDiffName({ fileName: 'new.dtx' })).toBe('NEW');
    expect(recentDiffName({ fileName: 'my song.dtx', label: '' })).toBe('MY SONG');
  });
});
