'use strict';
/**
 * 临时勿扰：把桌面宠物窗口先藏起来，热键或托盘再唤出。
 *
 * 只改本次进程的窗口可见性，不写 display，也不碰 dog-config.json。
 * @module dsh-pet/runtime/electron-helper/main/snooze
 */

const SNOOZE_ACCELERATOR = 'Alt+Shift+M';
const SNOOZE_HOTKEY_HINT = 'Alt+Shift+M';
const SNOOZE_HIDE_LABEL = '先藏一会儿';
const SNOOZE_SHOW_LABEL = '显示米豆';

/**
 * 造临时勿扰能力。
 *
 * @param deps.globalShortcut - Electron globalShortcut（仅在已隐藏时注册唤出热键）。
 * @param deps.getWindows - 当前全部宠物窗口。
 * @param deps.onChange - 状态变化后刷新托盘菜单。
 * @param deps.log - 可选错误日志。
 */
function createSnooze({ globalShortcut, getWindows, onChange, log, accelerator = SNOOZE_ACCELERATOR }) {
  let hidden = false;

  function eachWindow(visit) {
    const windows = typeof getWindows === 'function' ? getWindows() : [];
    for (const win of windows) {
      if (!win || (typeof win.isDestroyed === 'function' && win.isDestroyed())) continue;
      visit(win);
    }
  }

  function unregisterHotkey() {
    try {
      globalShortcut?.unregister?.(accelerator);
    } catch (error) {
      log?.(error);
    }
  }

  function registerHotkey() {
    unregisterHotkey();
    if (!globalShortcut || typeof globalShortcut.register !== 'function') return false;
    try {
      return globalShortcut.register(accelerator, show) === true;
    } catch (error) {
      log?.(error);
      return false;
    }
  }

  function hide() {
    hidden = true;
    eachWindow((win) => {
      if (typeof win.hide === 'function') win.hide();
    });
    registerHotkey();
    onChange?.();
  }

  function show() {
    const wasHidden = hidden;
    hidden = false;
    unregisterHotkey();
    eachWindow((win) => {
      if (typeof win.showInactive === 'function') win.showInactive();
      else if (typeof win.show === 'function') win.show();
    });
    if (wasHidden) onChange?.();
  }

  return {
    hide,
    show,
    isHidden: () => hidden,
    applyTo(win) {
      if (!hidden || !win) return;
      if (typeof win.hide === 'function') win.hide();
    },
    dispose() {
      unregisterHotkey();
    },
    accelerator,
    hideLabel: SNOOZE_HIDE_LABEL,
    showLabel: SNOOZE_SHOW_LABEL,
    hint: SNOOZE_HOTKEY_HINT,
  };
}

module.exports = {
  createSnooze,
  SNOOZE_ACCELERATOR,
  SNOOZE_HIDE_LABEL,
  SNOOZE_HOTKEY_HINT,
  SNOOZE_SHOW_LABEL,
};
