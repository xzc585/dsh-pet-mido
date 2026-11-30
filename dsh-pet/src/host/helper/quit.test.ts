import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { helperQuitFilePath, isLivePid, requestHelperQuit, waitForPidExitSync } from './quit.ts';

const require = createRequire(import.meta.url);
const runtimeQuit = require(
  fileURLToPath(new URL('../../../runtime/electron-helper/main/helper-quit.js', import.meta.url)),
) as {
  quitFilePath(dshHome: string, pid: number): string;
  requestHelperQuit(dshHome: string, pid: number): boolean;
  hasQuitRequest(dshHome: string, pid: number): boolean;
  clearQuitRequest(dshHome: string, pid: number): void;
  watchHelperQuit(dshHome: string, pid: number, onQuit: () => void, intervalMs?: number): () => void;
  waitForPidExitSync(pid: number, timeoutMs: number, sleep?: (ms: number) => void): boolean;
  isLivePid(pid: number): boolean;
};

describe('helper quit 信号', () => {
  test('宿主与 Helper 使用同一退出文件路径', () => {
    const home = join('root', '.dsh');
    assert.equal(helperQuitFilePath(home, 4321), runtimeQuit.quitFilePath(home, 4321));
    assert.equal(helperQuitFilePath(home, 4321), join(home, 'dsh-pet', 'helper-quit-4321'));
  });

  test('写下的信号可被 Helper 侧识别，并只回调一次', () => {
    const home = mkdtempSync(join(tmpdir(), 'mido-quit-'));
    const pid = process.pid;
    let hits = 0;
    try {
      assert.equal(requestHelperQuit(home, pid), true);
      assert.equal(readFileSync(runtimeQuit.quitFilePath(home, pid), 'utf8'), String(pid));
      assert.equal(runtimeQuit.hasQuitRequest(home, pid), true);
      const stop = runtimeQuit.watchHelperQuit(
        home,
        pid,
        () => {
          hits += 1;
        },
        20,
      );
      assert.equal(hits, 1);
      assert.equal(runtimeQuit.hasQuitRequest(home, pid), false);
      stop();
    } finally {
      rmSync(home, { recursive: true, force: true });
    }
  });

  test('pid 仍活着时 waitForPidExitSync 在时限后返回 false', () => {
    const sleeps: number[] = [];
    assert.equal(
      waitForPidExitSync(process.pid, 80, (ms) => {
        sleeps.push(ms);
      }),
      false,
    );
    assert.ok(sleeps.length > 0);
    assert.equal(isLivePid(process.pid), true);
    assert.equal(runtimeQuit.isLivePid(process.pid), true);
  });

  test('非法 pid 视为已退出，且不会写文件', () => {
    const home = mkdtempSync(join(tmpdir(), 'mido-quit-bad-'));
    try {
      assert.equal(requestHelperQuit(home, 0), false);
      assert.equal(waitForPidExitSync(0, 100), true);
      assert.equal(runtimeQuit.requestHelperQuit(home, -1), false);
    } finally {
      rmSync(home, { recursive: true, force: true });
    }
  });
});
