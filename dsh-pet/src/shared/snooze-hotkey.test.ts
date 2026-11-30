/**
 * 临时勿扰热键与文案。
 *
 * 跑法：node --experimental-strip-types --test src/shared/snooze-hotkey.test.ts
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SNOOZE_ACCELERATOR, SNOOZE_HIDE_LABEL, SNOOZE_HOTKEY_HINT, SNOOZE_SHOW_LABEL } from './snooze-hotkey.ts';

test('唤出热键带修饰键，避免抢其它窗口的打字', () => {
  assert.equal(SNOOZE_ACCELERATOR, 'Alt+Shift+M');
  assert.equal(SNOOZE_HOTKEY_HINT, 'Alt+Shift+M');
  assert.match(SNOOZE_ACCELERATOR, /Alt|Ctrl|Super|Meta|Command|Cmd/);
  assert.equal(SNOOZE_HIDE_LABEL, '先藏一会儿');
  assert.equal(SNOOZE_SHOW_LABEL, '显示米豆');
});
