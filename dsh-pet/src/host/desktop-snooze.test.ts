/**
 * 临时勿扰：藏窗口、注册唤出热键、不写 display。
 *
 * 跑法：node --experimental-strip-types --test src/host/desktop-snooze.test.ts
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import {
  SNOOZE_ACCELERATOR,
  SNOOZE_HIDE_LABEL,
  SNOOZE_HOTKEY_HINT,
  SNOOZE_SHOW_LABEL,
} from '../shared/snooze-hotkey.ts';

const { createSnooze } = createRequire(import.meta.url)('../../runtime/electron-helper/main/snooze.js') as {
  createSnooze(deps: Record<string, unknown>): {
    hide(): void;
    show(): void;
    isHidden(): boolean;
    applyTo(win: { hide(): void }): void;
    dispose(): void;
    hideLabel: string;
    showLabel: string;
    hint: string;
  };
};

test('文案与热键和共享层保持一致', () => {
  const src = readFileSync(new URL('../../runtime/electron-helper/main/snooze.js', import.meta.url), 'utf8');
  assert.ok(src.includes("'" + SNOOZE_ACCELERATOR + "'"));
  assert.ok(src.includes("'" + SNOOZE_HIDE_LABEL + "'"));
  assert.ok(src.includes("'" + SNOOZE_SHOW_LABEL + "'"));
  assert.equal(SNOOZE_HOTKEY_HINT, SNOOZE_ACCELERATOR);
});

test('先藏一会儿只调用 hide/show，不请求改 display', () => {
  const hidden: string[] = [];
  const shown: string[] = [];
  const registered: string[] = [];
  const windows = [
    {
      isDestroyed: () => false,
      hide: () => hidden.push('a'),
      showInactive: () => shown.push('a'),
    },
  ];
  const shortcut = {
    register(accelerator: string, callback: () => void) {
      registered.push(accelerator);
      shortcut.trigger = callback;
      return true;
    },
    unregister(accelerator: string) {
      registered.push('off:' + accelerator);
    },
    trigger: () => {},
  };
  const changes: number[] = [];
  const snooze = createSnooze({
    globalShortcut: shortcut,
    getWindows: () => windows,
    onChange: () => changes.push(1),
  });
  assert.equal(snooze.hideLabel, SNOOZE_HIDE_LABEL);
  assert.equal(snooze.showLabel, SNOOZE_SHOW_LABEL);
  assert.equal(snooze.hint, SNOOZE_HOTKEY_HINT);
  snooze.hide();
  assert.equal(snooze.isHidden(), true);
  assert.deepEqual(hidden, ['a']);
  assert.ok(registered.includes(SNOOZE_ACCELERATOR));
  const late = { hide: () => hidden.push('late') };
  snooze.applyTo(late);
  assert.deepEqual(hidden, ['a', 'late']);
  shortcut.trigger();
  assert.equal(snooze.isHidden(), false);
  assert.deepEqual(shown, ['a']);
  assert.ok(registered.includes('off:' + SNOOZE_ACCELERATOR));
  assert.ok(changes.length >= 2);
  snooze.dispose();
});
