import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { buildNotices, OUT, packages } from '../scripts/third-party-notices.mjs';

// アプリと一緒に配るライブラリの著作権の表示とライセンス（public/THIRD-PARTY-NOTICES.txt、gh-pages にも置く）が、
// 今の依存と合っているかを npm test のたびに調べる。依存を足した・替えたら node scripts/third-party-notices.mjs で作り直す。

const have = () => readFileSync(new URL(`../${OUT}`, import.meta.url), 'utf8');

describe('サードパーティーのライセンスの一覧', () => {
  it('今の node_modules から作った物と同じ', () => {
    const same = have() === buildNotices();
    expect(same, `依存が変わりました。node scripts/third-party-notices.mjs で ${OUT} を作り直して、一緒にコミットしてください`).toBe(true);
  });

  it('アプリに入る依存と、WASM の中の物（Ogg Vorbis・ONNX Runtime）を載せる', () => {
    const names = packages().map((p) => p.name);
    for (const n of ['react', 'react-dom', 'zustand', 'immer', 'fflate', 'onnxruntime-web', 'wasm-media-encoders']) expect(names).toContain(n);
    // 型だけの物・開発のときだけ使う物は載せない
    for (const n of ['@types/node', '@types/react', 'csstype', 'vite', 'typescript', 'spessasynth_core']) expect(names).not.toContain(n);
    const text = have();
    for (const n of names) expect(text).toContain(`\n${n} (`);
    expect(text).toContain('libvorbis (BSD-3-Clause)');
    expect(text).toContain('Copyright (c) 2002-2020 Xiph.org Foundation');
    expect(text).toContain('https://github.com/microsoft/onnxruntime/blob/main/ThirdPartyNotices.txt');
  });
});
