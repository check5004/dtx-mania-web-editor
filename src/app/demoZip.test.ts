// ホームの「デモ曲で試す」で開く ZIP（public/demo/neon-skyline.zip。作り直すのは node scripts/make-demo-zip.mjs）の中身。
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { decodeDtx } from '../dtx/encoding';
import { parseDtx } from '../dtx/parse';
import { findFile, parseSetDef, type SongFolder } from '../fs/folder';
import { readZip, songFoldersOf } from '../fs/zip';
import { DEMO_MB, DEMO_NAME, pickWorkFile } from './demoZip';

const bytes = readFileSync(new URL('../../public/demo/neon-skyline.zip', import.meta.url));
const open = async () => songFoldersOf(await readZip(new File([new Uint8Array(bytes)], `${DEMO_NAME}.zip`)));
const textOf = async (folder: SongFolder, name: string) => decodeDtx(new Uint8Array(await (await findFile(folder, name)!.getFile()).arrayBuffer()));

describe('デモ曲の ZIP', () => {
  it('画面に出す大きさが合っている', () => {
    expect(Math.round(bytes.length / 1e5) / 10, 'src/app/demoZip.ts の DEMO_MB を直してください').toBe(DEMO_MB);
  });

  it('曲が 1 つで、set.def に 4 つの難易度。譜面が使う音のファイルはみんなある', async () => {
    const songs = await open();
    expect(songs.map((s) => s.name)).toEqual([DEMO_NAME]);
    const folder = songs[0];
    const [song] = parseSetDef((await textOf(folder, 'set.def')).text);
    expect(song.title).toBe(DEMO_NAME);
    expect(song.levels.map((l) => l.label)).toEqual(['BASIC', 'ADVANCED', 'EXTREME', 'MASTER']);
    for (const l of song.levels) {
      const dec = await textOf(folder, l.file);
      // 開いただけで「未保存」にならない文字コード（UTF-8 だと、保存で直すことになる）
      expect(dec.encoding, l.file).toBe('shift_jis');
      const { doc, warnings } = parseDtx(dec.text);
      expect(warnings, l.file).toEqual([]);
      expect(doc.fields['TITLE'], l.file).toBe(DEMO_NAME);
      const files = Object.entries(doc.fields).flatMap(([k, v]) => (/^(WAV[0-9A-Z]{2}|PREVIEW|PREIMAGE)$/.test(k) && v ? [v] : []));
      expect(files.length, l.file).toBeGreaterThan(5);
      expect(files.filter((p) => !findFile(folder, p)), l.file).toEqual([]);
    }
  });

  it('作業ファイルは、画面の言語の方だけを残す', async () => {
    for (const [lang, section, stem] of [
      ['en', 'Chorus', 'Drums'],
      ['ja', 'サビ', 'ドラム'],
    ] as const) {
      const folder = pickWorkFile((await open())[0], lang);
      expect([...folder.files.keys()].filter((k) => k.endsWith('.json'))).toEqual(['mstr.dtxe.json']);
      const work = findFile(folder, 'mstr.dtxe.json')!;
      expect([work.path, work.name]).toEqual(['mstr.dtxe.json', 'mstr.dtxe.json']);
      const data = JSON.parse(await (await work.getFile()).text()) as { sections: { name: string }[]; stems: { name: string; file: string }[] };
      expect(data.sections.map((s) => s.name)).toContain(section);
      expect(data.stems.map((s) => s.name)).toContain(stem);
      for (const s of data.stems) expect(findFile(folder, s.file), s.file).toBeTruthy();
    }
  });
});
