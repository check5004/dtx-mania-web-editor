import { describe, expect, it } from 'vitest';
import { normPath, type FolderFile, type SongFolder } from '../fs/folder';
import { isWorkFile, planZip, zipFilesOf, zipSizeOf } from './zipPlan';

function folderOf(files: Record<string, number>): SongFolder {
  const map = new Map<string, FolderFile>();
  for (const [path, size] of Object.entries(files)) {
    const name = path.split('/').pop()!;
    map.set(normPath(path), { path, name, size, getFile: async () => new File([new Uint8Array(size)], name) });
  }
  return { name: 'Neon Skyline', files: map };
}

const paths = (fs: FolderFile[]) => fs.map((f) => f.path).sort();

describe('planZip（PC のフォルダの曲を ZIP に）', () => {
  const folder = folderOf({
    'mstr.dtx': 100,
    'adv.dtx': 90,
    'set.def': 10,
    'bgm.ogg': 5000,
    'preview.ogg': 300,
    'jacket.png': 700,
    'movie.mp4': 90000,
    'WAV/kick.wav': 40,
    'fx/snare_fx1.wav': 60,
    'stems/drums.ogg': 4000,
    'stems/bass.ogg': 4100,
    'stems/Neon Skyline (No Drums).ogg': 4200,
    'Moises/vocals.wav': 8000,
    'mstr.dtxe.json': 20,
    'adv.dtxe.json': 21,
    'mstr.score.ini': 5,
    '.dtxe-drive.json': 7,
    '.dtxe-autosave/mstr.dtx': 100,
    'Thumbs.db': 9,
    'bgm.ogg.crswap': 1,
  });
  // 譜面が鳴らす物（ドラム抜きの BGM は stems/ の中）
  const chartRefs = new Set(['bgm.ogg', 'preview.ogg', 'jacket.png', 'movie.mp4', 'wav/kick.wav', 'fx/snare_fx1.wav', 'stems/neon skyline (no drums).ogg']);
  // 作業ファイルに書いたステム（stems/ の外に置いた物もある）
  const stemRefs = new Set(['stems/drums.ogg', 'stems/bass.ogg', 'moises/vocals.wav', 'stems/neon skyline (no drums).ogg']);
  const plan = planZip(folder, chartRefs, stemRefs);

  it('ステムと作業ファイルを分ける。譜面が鳴らす音は stems/ の中でも外さない', () => {
    expect(paths(plan.stems.files)).toEqual(['Moises/vocals.wav', 'stems/bass.ogg', 'stems/drums.ogg']);
    expect(paths(plan.work.files)).toEqual(['adv.dtxe.json', 'mstr.dtxe.json']);
    expect(paths(plan.base.files)).toEqual([
      'WAV/kick.wav',
      'adv.dtx',
      'bgm.ogg',
      'fx/snare_fx1.wav',
      'jacket.png',
      'movie.mp4',
      'mstr.dtx',
      'mstr.score.ini',
      'preview.ogg',
      'set.def',
      'stems/Neon Skyline (No Drums).ogg',
    ]);
  });

  it('つなぎの記録・自動保存・OS のファイル・書きかけは入れない', () => {
    const all = paths(zipFilesOf(plan, { stems: true, work: true }));
    for (const p of ['.dtxe-drive.json', '.dtxe-autosave/mstr.dtx', 'Thumbs.db', 'bgm.ogg.crswap']) expect(all).not.toContain(p);
    expect(all.length).toBe(16);
  });

  it('選んだ物だけの大きさと数', () => {
    expect(plan.stems.bytes).toBe(4000 + 4100 + 8000);
    expect(plan.work.bytes).toBe(41);
    const base = plan.base.bytes;
    expect(zipSizeOf(plan, { stems: false, work: false })).toEqual({ bytes: base, files: 11 });
    expect(zipSizeOf(plan, { stems: true, work: false })).toEqual({ bytes: base + 16100, files: 14 });
    expect(zipSizeOf(plan, { stems: true, work: true })).toEqual({ bytes: base + 16100 + 41, files: 16 });
    expect(paths(zipFilesOf(plan, { stems: false, work: true })).filter((p) => p.startsWith('stems/'))).toEqual(['stems/Neon Skyline (No Drums).ogg']);
  });

  it('中にほかの曲のフォルダがあれば、その中は入れない', () => {
    const lib = folderOf({ 'mstr.dtx': 100, 'bgm.ogg': 500, 'Other Song/ext.dtx': 80, 'Other Song/bgm.ogg': 900, 'memo.txt': 3 });
    const p = planZip(lib, new Set(['bgm.ogg']), new Set());
    expect(paths(p.base.files)).toEqual(['bgm.ogg', 'mstr.dtx']);
  });

  it('作業ファイルの名前', () => {
    expect(isWorkFile('mstr.dtxe.json')).toBe(true);
    expect(isWorkFile('MSTR.DTXE.JSON')).toBe(true);
    expect(isWorkFile('.dtxe-drive.json')).toBe(false);
    expect(isWorkFile('song.json')).toBe(false);
  });
});
