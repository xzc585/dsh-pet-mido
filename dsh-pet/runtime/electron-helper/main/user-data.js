'use strict';
/**
 * userData 目录决策：原目录不可写时退回到 $DSH_HOME 下的自有 profile。
 *
 * 只算路径与可写性，不碰 Electron；可写性必须实际写文件验证——
 * Windows 上 fs.access 只反映只读属性、不校验 ACL，受限令牌下会假阳性。
 */
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

/** 可写性探测用的临时文件名；写完立即删除。 */
const PROBE_NAME = '.dsh-pet-write-probe';

/**
 * DSH 主目录：DSH_HOME 优先，未设回落到 ~/.dsh（与宿主 dshHomeDir 同口径）。
 *
 * @param {NodeJS.ProcessEnv} [env] - 环境变量，缺省 process.env。
 * @param {string} [home] - 用户主目录，缺省 os.homedir()。
 * @returns {string} 绝对路径。
 */
function dshHomeDir(env = process.env, home = os.homedir()) {
  return env.DSH_HOME || path.join(home, '.dsh');
}

/**
 * 尝试把目录准备成可写状态：建目录、写探测文件、再删除。
 *
 * @param {string} dir - 目标目录。
 * @param {object} fileSystem - fs 兼容对象。
 * @returns {{ ok: boolean, error: Error | null }} 失败时带原始错误。
 */
function tryPrepareDir(dir, fileSystem) {
  try {
    fileSystem.mkdirSync(dir, { recursive: true });
    const probe = path.join(dir, PROBE_NAME);
    fileSystem.writeFileSync(probe, '');
    fileSystem.unlinkSync(probe);
    return { ok: true, error: null };
  } catch (error) {
    return { ok: false, error };
  }
}

/**
 * 目录是否真的可写。
 *
 * @param {string} dir - 目标目录。
 * @param {object} [deps] - `{ fs }`：测试注入的 fs 兼容对象。
 * @returns {boolean} 三步都成功才为 true。
 */
function isWritableDir(dir, deps = {}) {
  return tryPrepareDir(dir, deps.fs || fs).ok;
}

/**
 * 决定 helper 最终使用的 userData 目录：原目录可写就用原目录，否则用 DSH 目录下的 profile。
 *
 * @param {object} input - 决策输入。
 * @param {string} input.currentDir - app.getPath('userData') 的当前值。
 * @param {string} input.dshHome - DSH 主目录（见 {@link dshHomeDir}）。
 * @param {boolean} input.appMode - 是否独立应用模式；与 DSH helper 分开 profile，避免互踢。
 * @param {object} [input.fs] - 测试注入的 fs 兼容对象。
 * @returns {{ dir: string, fallback: boolean, error: Error | null }} 最终目录、是否回退、回退失败原因。
 */
function resolveUserDataDir(input) {
  const fileSystem = input.fs || fs;
  const primary = tryPrepareDir(input.currentDir, fileSystem);
  if (primary.ok) return { dir: input.currentDir, fallback: false, error: null };
  const fallbackDir = path.join(input.dshHome, 'dsh-pet', input.appMode ? 'app-profile' : 'electron-profile');
  const fallback = tryPrepareDir(fallbackDir, fileSystem);
  if (fallback.ok) return { dir: fallbackDir, fallback: true, error: null };
  return { dir: input.currentDir, fallback: false, error: fallback.error };
}

/** 必须与 src/host/storage-paths.ts 的 DESKTOP_APP_NAME 逐字一致。 */
const DESKTOP_APP_NAME = 'dsh-pet-electron-helper';

/** 独立入口的 userData 目录名（%APPDATA%/dsh-pet），与 DSH Helper 的默认目录分开。 */
const STANDALONE_USER_DATA_NAME = 'dsh-pet';

const APP_USER_MODEL_IDS = {
  app: 'com.mido.pet.app',
  helper: 'com.dsh.pet.helper',
};

/**
 * 在 requestSingleInstanceLock 与任何 getPath('userData') 之前定名。
 *
 * 独立入口若先加锁再改 userData，锁会落在默认的 %APPDATA%\\Electron，
 * 第二次启动会再拉起一个 Electron，系统托盘就会出现两枚米豆图标。
 *
 * @param {object} app - Electron app。
 * @param {object} input
 * @param {boolean} input.appMode - 是否独立应用。
 * @param {string} [input.platform] - 默认 process.platform。
 */
function applyAppIdentity(app, input) {
  const platform = input.platform || process.platform;
  app.setName(DESKTOP_APP_NAME);
  if (platform === 'win32' && typeof app.setAppUserModelId === 'function') {
    app.setAppUserModelId(input.appMode ? APP_USER_MODEL_IDS.app : APP_USER_MODEL_IDS.helper);
  }
  if (input.appMode) {
    app.setPath('userData', path.join(app.getPath('appData'), STANDALONE_USER_DATA_NAME));
  }
}

module.exports = {
  DESKTOP_APP_NAME,
  STANDALONE_USER_DATA_NAME,
  APP_USER_MODEL_IDS,
  dshHomeDir,
  isWritableDir,
  resolveUserDataDir,
  applyAppIdentity,
};
