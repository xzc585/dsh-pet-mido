/**
 * 临时勿扰的唤出热键：藏起来之后用系统级快捷键再把米豆叫回来。
 *
 * 按键必须带修饰键——藏起来后窗口不再聚焦，只能注册全局快捷键，裸字母会抢走其它软件的打字。
 * @module dsh-pet/src/shared/snooze-hotkey
 */

/** Electron globalShortcut 使用的加速键。 */
export const SNOOZE_ACCELERATOR = 'Alt+Shift+M';

/** 菜单项右侧的键帽文案。 */
export const SNOOZE_HOTKEY_HINT = 'Alt+Shift+M';

/** 右键 / 托盘在可见时的文案。 */
export const SNOOZE_HIDE_LABEL = '先藏一会儿';

/** 托盘在已隐藏时的文案。 */
export const SNOOZE_SHOW_LABEL = '显示米豆';
