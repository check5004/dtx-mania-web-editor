import { describe, expect, it } from 'vitest';
import { NEW_APP_URL, newAddressLive, onOldAddress, OLD_ORIGIN } from './moved';

describe('アドレスの引っ越し', () => {
  it('前のアドレス（check5004.github.io）で開いているときだけ知らせる', () => {
    expect(onOldAddress('https://check5004.github.io')).toBe(true);
    expect(onOldAddress('https://dtxeditor.tates.app')).toBe(false);
    expect(onOldAddress('http://127.0.0.1:4173')).toBe(false);
    expect(OLD_ORIGIN).toBe('https://check5004.github.io');
    expect(NEW_APP_URL).toBe('https://dtxeditor.tates.app/');
  });

  it('新しいアドレスにこのアプリの manifest があるときだけ「開ける」', async () => {
    const ok = (body: unknown, status = 200) => (async () => new Response(JSON.stringify(body), { status })) as unknown as typeof fetch;
    expect(await newAddressLive(ok({ name: 'DTX Web Editor' }))).toBe(true);
    // DNS はつないだが GitHub Pages にまだドメインを入れていない（404）・別の物・つながらない
    expect(await newAddressLive(ok({ message: 'Site not found' }, 404))).toBe(false);
    expect(await newAddressLive(ok({ name: 'Something else' }))).toBe(false);
    expect(await newAddressLive((async () => new Response('<html>', { status: 200 })) as unknown as typeof fetch)).toBe(false);
    expect(await newAddressLive((async () => Promise.reject(new TypeError('Failed to fetch'))) as unknown as typeof fetch)).toBe(false);
  });
});
