/**
 * 请桌面 Helper 先拆托盘再退出。
 *
 * Windows 上 child.kill() 等于 TerminateProcess，Helper 的 before-quit 来不及执行，
 * 系统托盘会留下幽灵图标。协议与 runtime/electron-helper/main/helper-quit.js 相同：
 * 在 $DSH_HOME/dsh-pet/helper-quit-<pid> 写入 pid，Helper 轮询到后自行退出。
 * @module dsh-pet/src/host/helper/quit
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

/** Windows 上写完退出文件后，同步等待自愿退出的时限。 */
export const WINDOWS_GRACEFUL_STOP_MS = 800;

/**
 * 退出信号文件路径，必须与 helper-quit.js 的 quitFilePath 保持一致。
 */
export function helperQuitFilePath(dshHome: string, pid: number): string {
  return join(dshHome, 'dsh-pet', `helper-quit-${pid}`);
}

/**
 * 请指定 pid 的 Helper 自行退出。失败时静默，调用方仍可再强制结束。
 */
export function requestHelperQuit(dshHome: string, pid: number): boolean {
  if (!Number.isInteger(pid) || pid <= 0 || !dshHome) return false;
  try {
    mkdirSync(join(dshHome, 'dsh-pet'), { recursive: true });
    writeFileSync(helperQuitFilePath(dshHome, pid), String(pid), { encoding: 'utf8' });
    return true;
  } catch {
    return false;
  }
}

/**
 * 进程是否还在。任何探测失败都视为不在。
 */
export function isLivePid(pid: number): boolean {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

/**
 * 同步等待 pid 退出。不依赖本进程的 'exit' 事件，因为调用方可能暂时堵住了事件循环。
 */
export function waitForPidExitSync(pid: number, timeoutMs: number, sleep?: (ms: number) => void): boolean {
  if (!Number.isInteger(pid) || pid <= 0) return true;
  const wait =
    sleep ??
    ((ms: number) => {
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
    });
  const deadline = Date.now() + Math.max(0, timeoutMs);
  while (Date.now() < deadline) {
    if (!isLivePid(pid)) return true;
    const remain = deadline - Date.now();
    if (remain <= 0) break;
    wait(Math.min(50, remain));
  }
  return !isLivePid(pid);
}
