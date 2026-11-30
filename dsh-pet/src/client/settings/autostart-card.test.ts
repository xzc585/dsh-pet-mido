/**
 * 开机自启卡的请求封装。
 *
 * 跑法：node --experimental-strip-types --test src/client/settings/autostart-card.test.ts
 */
import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { fetchAutostartStatus, saveAutostartEnabled } from './autostart-card.ts';

const originalFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = originalFetch;
});

test('读取与保存都走 /autostart，保存时带 enabled', async () => {
  const calls: Array<{ url: string; method: string; body: string | undefined }> = [];
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    calls.push({
      url: String(input),
      method: String(init?.method ?? 'GET'),
      body: typeof init?.body === 'string' ? init.body : undefined,
    });
    return new Response(
      JSON.stringify({ ok: true, enabled: init?.method === 'POST', available: true, message: 'ok' }),
      {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      },
    );
  }) as typeof fetch;

  const read = await fetchAutostartStatus();
  assert.equal(read.enabled, false);
  const saved = await saveAutostartEnabled(true);
  assert.equal(saved.enabled, true);
  assert.equal(calls.length, 2);
  assert.match(calls[0]!.url, /\/autostart$/);
  assert.equal(calls[0]!.method, 'GET');
  assert.equal(calls[1]!.method, 'POST');
  assert.equal(calls[1]!.body, JSON.stringify({ enabled: true }));
});
