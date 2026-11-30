/**
 * 系统内存清理完成后的短动作反馈：挑选已有动画，并判断这次读数是不是一次新的成功清理。
 *
 * 不负责播放。桌面端在内存读数轮询里对照上次看到的时间戳，命中后再点播。
 * 必须始终成立：启动时看到的旧记录只作为基线，不会让米豆为几小时前的清理再跳一次。
 * @module dsh-pet/src/shared/cleanup-thanks
 */

/** 优先使用的已有短动作，从前到后择一。 */
export const CLEANUP_THANKS_ANIMATIONS = ['摇尾巴', '点击回应-摇尾欢跳', '工作状态-欢跳成功'] as const;

/** 从宠物已有的动作名里挑一个庆祝短动作；都没有则返回 undefined。 */
export function pickCleanupThanksAnimation(available: Iterable<string>): string | undefined {
  const names = new Set(available);
  return CLEANUP_THANKS_ANIMATIONS.find((name) => names.has(name));
}

/** 一次清理记录里，判断要不要播反馈时用到的字段。 */
export interface CleanupThanksReport {
  /** 清理完成时间（助手给出的原文）。 */
  readonly at?: string;
  /** 失败原因；有值就表示这次没有成功。 */
  readonly error?: string;
}

/**
 * 对照上次已经看过的清理时间，决定这次要不要播短动作。
 *
 * `previousAt === undefined` 表示这是本轮进程的第一次观察：只记下时间，不播放。
 *
 * @returns `play` 为 true 时应当点播；`at` 是应当记下来的最新时间（没有新记录则沿用 previousAt）。
 */
export function shouldPlayCleanupThanks(input: {
  readonly previousAt: string | undefined;
  readonly lastClean: CleanupThanksReport | undefined;
}): { play: boolean; at: string | undefined } {
  const at = typeof input.lastClean?.at === 'string' && input.lastClean.at.trim() ? input.lastClean.at : undefined;
  if (!at || input.lastClean?.error) return { play: false, at: at ?? input.previousAt };
  if (input.previousAt === undefined) return { play: false, at };
  if (at === input.previousAt) return { play: false, at };
  return { play: true, at };
}

/**
 * 从宠物的 animations 配置里收集可点播的动作名。
 * 形状与成品配置一致：idle / turn / drag / clicks 为数组，moves.actions[].name，
 * categories[].actions，events 各槽为数组，sleep 的 start/loop/end 为数组。
 */
export function collectAnimationNames(animations: unknown): string[] {
  if (!animations || typeof animations !== 'object') return [];
  const names = new Set<string>();
  const add = (value: unknown): void => {
    if (typeof value === 'string' && value) names.add(value);
  };
  const addAll = (value: unknown): void => {
    if (Array.isArray(value)) value.forEach(add);
  };
  const record = animations as Record<string, unknown>;
  for (const key of ['idle', 'turn', 'drag', 'clicks']) addAll(record[key]);
  const moves = record.moves;
  if (moves && typeof moves === 'object' && Array.isArray((moves as { actions?: unknown }).actions)) {
    for (const action of (moves as { actions: unknown[] }).actions) {
      if (action && typeof action === 'object') add((action as { name?: unknown }).name);
    }
  }
  if (Array.isArray(record.categories)) {
    for (const category of record.categories) {
      if (category && typeof category === 'object') addAll((category as { actions?: unknown }).actions);
    }
  }
  const events = record.events;
  if (events && typeof events === 'object') {
    for (const slot of Object.values(events as Record<string, unknown>)) addAll(slot);
  }
  if (Array.isArray(record.sleep)) {
    for (const group of record.sleep) {
      if (!group || typeof group !== 'object') continue;
      const item = group as Record<string, unknown>;
      addAll(item.start);
      addAll(item.loop);
      addAll(item.end);
    }
  }
  return [...names];
}
