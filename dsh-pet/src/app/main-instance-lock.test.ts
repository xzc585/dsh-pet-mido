/**
 * 独立入口必须先定名并固定 userData，再申请单实例锁。
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

test('main.ts 在 requestSingleInstanceLock 之前调用 applyAppIdentity', () => {
  const src = readFileSync(new URL('./main.ts', import.meta.url), 'utf8');
  const identity = src.indexOf('applyAppIdentity(app, { appMode: true');
  const lock = src.indexOf('app.requestSingleInstanceLock()');
  assert.ok(identity >= 0, 'main.ts 必须调用 applyAppIdentity');
  assert.ok(lock >= 0, 'main.ts 必须申请单实例锁');
  assert.ok(identity < lock, '必须先定名再加锁，否则第二次启动会再挂一枚托盘');
});
