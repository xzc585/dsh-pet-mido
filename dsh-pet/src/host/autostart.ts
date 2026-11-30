/**
 * 独立入口（mido.exe）的开机自启：只写当前用户的运行项，不改宠物配置。
 *
 * 源真是 Windows 注册表 Run 键，不是 dog-config.json。开关即时生效。
 * 必须始终成立：找不到入口文件时不得写入自启项；非 Windows 只返回不可用说明。
 * @module dsh-pet/src/host/autostart
 */
import { existsSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { isAbsolute, join } from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

/** 当前用户 Run 键。 */
export const AUTOSTART_RUN_KEY = 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run';

/** Run 键里的值名，避免中文编码在 reg 命令里出问题。 */
export const AUTOSTART_VALUE_NAME = 'MidoPet';

/** 一次自启查询或切换的结果，给设置页使用。 */
export interface AutostartStatus {
  /** 请求是否按预期完成。 */
  readonly ok: boolean;
  /** 当前是否已登记开机自启。 */
  readonly enabled: boolean;
  /** 本机是否支持这项设置（仅 Windows）。 */
  readonly available: boolean;
  /** 将要或已经用来自启的入口路径。 */
  readonly exePath?: string;
  /** 给用户看的中文说明。 */
  readonly message: string;
}

/** 跑外部命令的最小形状，测试可注入。 */
export type AutostartRunner = (
  file: string,
  args: string[],
) => Promise<{ stdout: string; stderr: string; code?: number }>;

/** 自启实现用到的路径与命令，测试可替换。 */
export interface AutostartDeps {
  /** 当前平台。 */
  readonly platform?: NodeJS.Platform;
  /** 用户主目录。 */
  readonly home?: string;
  /** 额外的入口候选路径（例如环境变量）。 */
  readonly extraExePaths?: string[];
  /** 跑 reg 或其它命令。 */
  readonly run?: AutostartRunner;
  /** 判断路径是不是现存文件。 */
  readonly exists?: (path: string) => boolean;
}

const defaultRunner: AutostartRunner = async (file, args) => {
  try {
    const result = await execFileAsync(file, args, { windowsHide: true, encoding: 'utf8' });
    return { stdout: String(result.stdout ?? ''), stderr: String(result.stderr ?? '') };
  } catch (error) {
    const err = error as { stdout?: string; stderr?: string; code?: number; message?: string };
    const code = typeof err.code === 'number' ? err.code : 1;
    const error_ = Object.assign(new Error(err.stderr || err.message || '命令失败'), {
      stdout: String(err.stdout ?? ''),
      stderr: String(err.stderr ?? ''),
      code,
    });
    throw error_;
  }
};

function defaultExists(path: string): boolean {
  try {
    return existsSync(path) && statSync(path).isFile();
  } catch {
    return false;
  }
}

/** 常见的米豆入口位置：桌面，以及 MIDO_EXE_PATH 这类显式路径。 */
export function midoExeCandidates(home: string, extra: string[] = []): string[] {
  const out: string[] = [];
  const add = (path: string): void => {
    const value = path.trim();
    if (!value) return;
    if (!out.includes(value)) out.push(value);
  };
  for (const path of extra) add(path);
  if (home) {
    add(join(home, 'Desktop', 'mido.exe'));
    add(join(home, 'desktop', 'mido.exe'));
    add(join(home, 'OneDrive', 'Desktop', 'mido.exe'));
  }
  return out;
}

/** 解析 reg query 输出里该值的数据。 */
export function parseRunValue(stdout: string, valueName = AUTOSTART_VALUE_NAME): string | undefined {
  const lines = stdout.split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed.toLowerCase().startsWith(valueName.toLowerCase())) continue;
    const match = trimmed.match(/^(\S+)\s+REG_SZ\s+(.*)$/i);
    if (!match) continue;
    if (match[1].toLowerCase() !== valueName.toLowerCase()) continue;
    const value = normalizeExePath(match[2]);
    return value || undefined;
  }
  return undefined;
}

function isLocatedExe(path: string): boolean {
  return isAbsolute(path) || /^[A-Za-z]:[\\/]/.test(path);
}

function quotedPath(path: string): string {
  return `"${path.replace(/"/g, '')}"`;
}

function normalizeExePath(path: string): string {
  return path.trim().replace(/^"(.*)"$/, '$1');
}

function status(
  partial: Partial<AutostartStatus> & Pick<AutostartStatus, 'ok' | 'enabled' | 'available' | 'message'>,
): AutostartStatus {
  return {
    ok: partial.ok,
    enabled: partial.enabled,
    available: partial.available,
    exePath: partial.exePath,
    message: partial.message,
  };
}

async function runReg(deps: AutostartDeps, args: string[]): Promise<{ stdout: string; code: number; stderr: string }> {
  const run = deps.run ?? defaultRunner;
  try {
    const result = await run('reg', args);
    return { stdout: result.stdout, stderr: result.stderr, code: 0 };
  } catch (error) {
    const err = error as { stdout?: string; stderr?: string; code?: number; message?: string };
    return {
      stdout: String(err.stdout ?? ''),
      stderr: String(err.stderr ?? err.message ?? ''),
      code: typeof err.code === 'number' ? err.code : 1,
    };
  }
}

/**
 * 读取当前开机自启状态。
 */
export async function readAutostart(deps: AutostartDeps = {}): Promise<AutostartStatus> {
  const platform = deps.platform ?? process.platform;
  if (platform !== 'win32') {
    return status({
      ok: true,
      enabled: false,
      available: false,
      message: '开机自启只适用于 Windows 上的米豆入口。',
    });
  }
  const queried = await runReg(deps, ['query', AUTOSTART_RUN_KEY, '/v', AUTOSTART_VALUE_NAME]);
  if (queried.code !== 0) {
    return status({
      ok: true,
      enabled: false,
      available: true,
      exePath: resolveExistingExe(deps),
      message:
        '开机时不会自动打开米豆入口。打开后，如果 DeepSeek Harness 也在运行，会接到同一只米豆，不会再出一个托盘。',
    });
  }
  const exePath = parseRunValue(queried.stdout);
  if (!exePath) {
    return status({
      ok: true,
      enabled: false,
      available: true,
      exePath: resolveExistingExe(deps),
      message: '开机时不会自动打开米豆入口。',
    });
  }
  return status({
    ok: true,
    enabled: true,
    available: true,
    exePath,
    message: '开机时会启动桌面上的米豆入口。若随后打开 DeepSeek Harness，会接到同一只米豆，不会再出一个托盘。',
  });
}

function resolveExistingExe(deps: AutostartDeps, preferred?: string): string | undefined {
  const exists = deps.exists ?? defaultExists;
  const home = deps.home ?? homedir();
  const extras = [...(preferred ? [preferred] : []), ...(deps.extraExePaths ?? [])];
  if (typeof process.env.MIDO_EXE_PATH === 'string') extras.unshift(process.env.MIDO_EXE_PATH);
  for (const candidate of midoExeCandidates(home, extras)) {
    if (exists(candidate) && isLocatedExe(candidate)) return candidate;
  }
  return undefined;
}

/**
 * 打开或关闭独立入口的开机自启。
 */
export async function writeAutostart(enabled: boolean, deps: AutostartDeps = {}): Promise<AutostartStatus> {
  const platform = deps.platform ?? process.platform;
  if (platform !== 'win32') {
    return status({
      ok: false,
      enabled: false,
      available: false,
      message: '开机自启只适用于 Windows 上的米豆入口。',
    });
  }
  if (!enabled) {
    const current = await readAutostart(deps);
    const removed = await runReg(deps, ['delete', AUTOSTART_RUN_KEY, '/v', AUTOSTART_VALUE_NAME, '/f']);
    if (removed.code !== 0 && current.enabled) {
      return status({
        ok: false,
        enabled: true,
        available: true,
        exePath: current.exePath,
        message: '未能关闭开机自启：' + (removed.stderr.trim() || '注册表写入失败'),
      });
    }
    return status({
      ok: true,
      enabled: false,
      available: true,
      exePath: current.exePath ?? resolveExistingExe(deps),
      message: '已关闭开机自启。',
    });
  }

  const current = await readAutostart(deps);
  const exePath = resolveExistingExe(deps, current.exePath);
  if (!exePath) {
    return status({
      ok: false,
      enabled: false,
      available: true,
      message: '找不到桌面上的 mido.exe。请先把米豆入口放到桌面，再打开开机自启。',
    });
  }
  const added = await runReg(deps, [
    'add',
    AUTOSTART_RUN_KEY,
    '/v',
    AUTOSTART_VALUE_NAME,
    '/t',
    'REG_SZ',
    '/d',
    quotedPath(exePath),
    '/f',
  ]);
  if (added.code !== 0) {
    return status({
      ok: false,
      enabled: current.enabled,
      available: true,
      exePath,
      message: '未能打开开机自启：' + (added.stderr.trim() || '注册表写入失败'),
    });
  }
  return status({
    ok: true,
    enabled: true,
    available: true,
    exePath,
    message: '已打开开机自启。开机后会启动米豆入口；若 DeepSeek Harness 也在运行，会接到同一只米豆，不会再出一个托盘。',
  });
}

export { normalizeExePath };
