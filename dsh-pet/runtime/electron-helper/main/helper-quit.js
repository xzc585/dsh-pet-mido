'use strict';
/**
 * Helper 优雅退出信号：Windows 上 child.kill() 等于 TerminateProcess，
 * before-quit 来不及销毁托盘，通知区会留下一枚幽灵图标。
 * 宿主先写这个按 pid 命名的退出文件，Helper 看到后先销毁托盘再 app.quit()。
 */
const fs = require('node:fs');
const path = require('node:path');

const DEFAULT_POLL_MS = 200;

/**
 * 退出信号文件路径。
 * @param {string} dshHome - $DSH_HOME。
 * @param {number} pid - Helper 进程 pid。
 * @returns {string}
 */
function quitFilePath(dshHome, pid) {
  return path.join(dshHome, 'dsh-pet', `helper-quit-${pid}`);
}

/**
 * 请指定 pid 的 Helper 自行退出。
 * @param {string} dshHome
 * @param {number} pid
 * @returns {boolean} 是否成功写下信号。
 */
function requestHelperQuit(dshHome, pid) {
  if (!Number.isInteger(pid) || pid <= 0 || !dshHome) return false;
  try {
    fs.mkdirSync(path.join(dshHome, 'dsh-pet'), { recursive: true });
    fs.writeFileSync(quitFilePath(dshHome, pid), String(pid), { encoding: 'utf8' });
    return true;
  } catch {
    return false;
  }
}

/**
 * 是否已有针对该 pid 的退出请求。
 * @param {string} dshHome
 * @param {number} pid
 * @returns {boolean}
 */
function hasQuitRequest(dshHome, pid) {
  if (!Number.isInteger(pid) || pid <= 0 || !dshHome) return false;
  try {
    return fs.readFileSync(quitFilePath(dshHome, pid), 'utf8').trim() === String(pid);
  } catch {
    return false;
  }
}

/**
 * 清掉退出信号，避免下次同 pid 误退。
 * @param {string} dshHome
 * @param {number} pid
 */
function clearQuitRequest(dshHome, pid) {
  if (!Number.isInteger(pid) || pid <= 0 || !dshHome) return;
  try {
    fs.unlinkSync(quitFilePath(dshHome, pid));
  } catch {
    /* 本来就没有 */
  }
}

/**
 * 轮询退出信号；触发后只回调一次。
 * @param {string} dshHome
 * @param {number} pid
 * @param {() => void} onQuit
 * @param {number} [intervalMs]
 * @returns {() => void} 停止监听。
 */
function watchHelperQuit(dshHome, pid, onQuit, intervalMs = DEFAULT_POLL_MS) {
  let stopped = false;
  let fired = false;
  const tick = () => {
    if (stopped || fired) return;
    if (!hasQuitRequest(dshHome, pid)) return;
    fired = true;
    clearQuitRequest(dshHome, pid);
    onQuit();
  };
  tick();
  const timer = setInterval(tick, intervalMs);
  timer.unref?.();
  return () => {
    stopped = true;
    clearInterval(timer);
    clearQuitRequest(dshHome, pid);
  };
}

/**
 * 同步等待 pid 退出，给 Helper 留出销毁托盘的时间。
 * 不能依赖本进程的 'exit' 事件：调用方可能暂时堵住了事件循环。
 * @param {number} pid
 * @param {number} timeoutMs
 * @param {(ms: number) => void} [sleep]
 * @returns {boolean} 是否在时限内退出。
 */
function waitForPidExitSync(pid, timeoutMs, sleep) {
  if (!Number.isInteger(pid) || pid <= 0) return true;
  const wait =
    sleep ||
    ((ms) => {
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

/**
 * 进程是否还在。与 mido-attach 同口径：任何探测失败视为不在。
 * @param {number} pid
 * @returns {boolean}
 */
function isLivePid(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

module.exports = {
  DEFAULT_POLL_MS,
  quitFilePath,
  requestHelperQuit,
  hasQuitRequest,
  clearQuitRequest,
  watchHelperQuit,
  waitForPidExitSync,
  isLivePid,
};
