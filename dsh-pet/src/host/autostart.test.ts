/**
 * 独立入口开机自启：注册表命令、入口定位与失败回读。
 *
 * 跑法：node --experimental-strip-types --test src/host/autostart.test.ts
 */
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import {
  AUTOSTART_RUN_KEY,
  AUTOSTART_VALUE_NAME,
  midoExeCandidates,
  parseRunValue,
  readAutostart,
  writeAutostart,
  type AutostartRunner,
} from './autostart.ts';

function runner(
  script: (file: string, args: string[]) => { stdout?: string; stderr?: string; code?: number },
): AutostartRunner {
  const calls: string[][] = [];
  const impl: AutostartRunner & { calls: string[][] } = async (file, args) => {
    calls.push([file, ...args]);
    const result = script(file, args);
    if (result.code && result.code !== 0) {
      const error = Object.assign(new Error(result.stderr || 'fail'), result);
      throw error;
    }
    return { stdout: result.stdout ?? '', stderr: result.stderr ?? '' };
  };
  impl.calls = calls;
  return impl;
}

describe('parseRunValue / candidates', () => {
  test('从 reg query 输出里取出入口路径', () => {
    const stdout = [
      'HKEY_CURRENT_USER\\Software\\Microsoft\\Windows\\CurrentVersion\\Run',
      '    MidoPet    REG_SZ    "C:\\Users\\HExin\\Desktop\\mido.exe"',
    ].join('\n');
    assert.equal(parseRunValue(stdout), 'C:\\Users\\HExin\\Desktop\\mido.exe');
    assert.equal(parseRunValue('nothing'), undefined);
  });

  test('候选路径包含桌面入口且不重复', () => {
    const list = midoExeCandidates('C:/Users/HExin', ['C:/Users/HExin/Desktop/mido.exe']);
    assert.equal(list[0], 'C:/Users/HExin/Desktop/mido.exe');
    assert.ok(list.includes('C:/Users/HExin/OneDrive/Desktop/mido.exe'));
    assert.equal(list.filter((path) => path === list[0]).length, 1);
  });
});

describe('readAutostart / writeAutostart', () => {
  test('非 Windows 只说明不可用，不跑注册表', async () => {
    const run = runner(() => {
      throw new Error('should not run');
    });
    const status = await readAutostart({ platform: 'linux', run });
    assert.equal(status.available, false);
    assert.equal(status.enabled, false);
    assert.equal(status.ok, true);
    assert.match(status.message, /Windows/);
  });

  test('查询到 Run 项即视为已开启', async () => {
    const status = await readAutostart({
      platform: 'win32',
      run: runner(() => ({
        stdout: `    ${AUTOSTART_VALUE_NAME}    REG_SZ    C:\\Users\\HExin\\Desktop\\mido.exe\n`,
      })),
    });
    assert.equal(status.ok, true);
    assert.equal(status.enabled, true);
    assert.equal(status.exePath, 'C:\\Users\\HExin\\Desktop\\mido.exe');
    assert.match(status.message, /不会再出一个托盘/);
  });

  test('打开自启时写入带引号的入口路径，找不到文件则拒绝', async () => {
    const home = 'C:/Users/HExin';
    const exe = `${home}/Desktop/mido.exe`;
    const run = runner((file, args) => {
      assert.equal(file, 'reg');
      if (args[0] === 'query') return { code: 1, stderr: 'not found' };
      assert.deepEqual(args.slice(0, 6), ['add', AUTOSTART_RUN_KEY, '/v', AUTOSTART_VALUE_NAME, '/t', 'REG_SZ']);
      assert.equal(args[7], `"${exe}"`);
      return { stdout: 'OK' };
    });
    const missing = await writeAutostart(true, { platform: 'win32', home, run, exists: () => false });
    assert.equal(missing.ok, false);
    assert.equal(missing.enabled, false);
    assert.match(missing.message, /找不到/);

    const enabled = await writeAutostart(true, {
      platform: 'win32',
      home,
      run,
      exists: (path) => path === exe,
    });
    assert.equal(enabled.ok, true);
    assert.equal(enabled.enabled, true);
    assert.equal(enabled.exePath, exe);
  });

  test('关闭自启会删除 Run 项', async () => {
    const commands: string[] = [];
    const run = runner((_file, args) => {
      commands.push(args[0] ?? '');
      if (args[0] === 'query') {
        return { stdout: `    ${AUTOSTART_VALUE_NAME}    REG_SZ    C:\\Users\\HExin\\Desktop\\mido.exe\n` };
      }
      assert.deepEqual(args, ['delete', AUTOSTART_RUN_KEY, '/v', AUTOSTART_VALUE_NAME, '/f']);
      return { stdout: 'OK' };
    });
    const status = await writeAutostart(false, { platform: 'win32', run });
    assert.equal(status.ok, true);
    assert.equal(status.enabled, false);
    assert.deepEqual(commands, ['query', 'delete']);
    assert.match(status.message, /已关闭/);
  });
});
