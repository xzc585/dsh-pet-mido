/**
 * `/autostart` 的路由契约：按方法分发，坏 JSON 回 400。
 *
 * 跑法：node --experimental-strip-types --test src/host/routes/autostart.test.ts
 */
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { handleAutostartRoutes } from './autostart.ts';
import type { PetRouteDeps, RouteInput } from './types.ts';

function input(method: string, rest = 'autostart', body?: string): RouteInput {
  return { url: new URL('http://127.0.0.1/' + rest), rest, method, body };
}

describe('handleAutostartRoutes', () => {
  test('其它路径不认领', async () => {
    assert.equal(await handleAutostartRoutes({} as PetRouteDeps, input('GET', 'system-memory')), undefined);
  });

  test('方法不对回 405，坏 JSON 回 400', async () => {
    const wrong = await handleAutostartRoutes({} as PetRouteDeps, input('PUT'));
    assert.equal((wrong as { status: number }).status, 405);
    const bad = await handleAutostartRoutes({} as PetRouteDeps, input('POST', 'autostart', '{'));
    assert.equal((bad as { status: number }).status, 400);
    const invalid = await handleAutostartRoutes({} as PetRouteDeps, input('POST', 'autostart', '{"enabled":"yes"}'));
    assert.equal((invalid as { status: number }).status, 400);
  });
});
