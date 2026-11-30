/**
 * 独立入口在跑时不得再 spawn 一只 Helper（否则会出现两枚托盘）。
 */
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';

import { createDesktopSpawn, type DesktopSpawnInput } from './spawn.ts';

function makeDeps(overrides: Partial<DesktopSpawnInput> = {}): {
  logs: string[];
  spawn: ReturnType<typeof createDesktopSpawn>;
} {
  const logs: string[] = [];
  const spawn = createDesktopSpawn({
    ctx: { webServer: { port: 3080, getOrigin: () => 'http://127.0.0.1:3080' } } as DesktopSpawnInput['ctx'],
    getHandlePetRoute: () => async () => ({ kind: 'none' }),
    log: {
      info: (message: string) => logs.push(message),
      warn: (message: string) => logs.push(message),
    } as unknown as DesktopSpawnInput['log'],
    reportDownload: () => {},
    thumbUserRoot: '/tmp',
    getHasDesktopPet: () => true,
    desktopPetList: () => [{ id: 'dog', size: 160 }],
    getTrayOn: () => true,
    hasLiveStandalone: () => true,
    ...overrides,
  });
  return { logs, spawn };
}

describe('createDesktopSpawn —— 独立入口在跑时不拉 Helper', () => {
  test('hasLiveStandalone 时 startHelper 直接跳过', () => {
    const saved = process.env.DSH_PET_IN_PROCESS;
    delete process.env.DSH_PET_IN_PROCESS;
    try {
      const { logs, spawn } = makeDeps();
      spawn.startHelper();
      assert.ok(
        logs.some((line) => line.includes('跳过拉起桌面 Helper') && line.includes('第二只托盘')),
        `应说明跳过原因，实际：${logs.join(' | ')}`,
      );
    } finally {
      if (saved === undefined) delete process.env.DSH_PET_IN_PROCESS;
      else process.env.DSH_PET_IN_PROCESS = saved;
    }
  });

  test('同进程宿主不会因为托盘开关再去 spawn', () => {
    const saved = process.env.DSH_PET_IN_PROCESS;
    process.env.DSH_PET_IN_PROCESS = '1';
    try {
      const { logs, spawn } = makeDeps({
        hasLiveStandalone: () => false,
        getHasDesktopPet: () => false,
        getTrayOn: () => true,
      });
      spawn.startHelper();
      assert.deepEqual(logs, []);
    } finally {
      if (saved === undefined) delete process.env.DSH_PET_IN_PROCESS;
      else process.env.DSH_PET_IN_PROCESS = saved;
    }
  });
});
