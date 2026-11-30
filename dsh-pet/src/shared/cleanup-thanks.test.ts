/**
 * 内存清理完成短动作：挑选已有动画，并只在看到新的成功记录时播放。
 *
 * 跑法：node --experimental-strip-types --test src/shared/cleanup-thanks.test.ts
 */
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import {
  CLEANUP_THANKS_ANIMATIONS,
  collectAnimationNames,
  pickCleanupThanksAnimation,
  shouldPlayCleanupThanks,
} from './cleanup-thanks.ts';

describe('pickCleanupThanksAnimation', () => {
  test('按优先级挑选已有短动作', () => {
    assert.equal(pickCleanupThanksAnimation(['欢跳庆祝', '摇尾巴']), '摇尾巴');
    assert.equal(pickCleanupThanksAnimation(['工作状态-欢跳成功', '点击回应-摇尾欢跳']), '点击回应-摇尾欢跳');
    assert.equal(pickCleanupThanksAnimation(['工作状态-欢跳成功']), '工作状态-欢跳成功');
    assert.equal(pickCleanupThanksAnimation(['坐下歪头']), undefined);
  });
});

describe('shouldPlayCleanupThanks', () => {
  test('第一次观察只记基线，不为旧记录播放', () => {
    assert.deepEqual(
      shouldPlayCleanupThanks({ previousAt: undefined, lastClean: { at: '2026-11-30T10:00:00+08:00' } }),
      {
        play: false,
        at: '2026-11-30T10:00:00+08:00',
      },
    );
  });

  test('时间戳更新且没有 error 才播放', () => {
    assert.deepEqual(
      shouldPlayCleanupThanks({
        previousAt: '2026-11-30T10:00:00+08:00',
        lastClean: { at: '2026-11-30T10:01:00+08:00' },
      }),
      { play: true, at: '2026-11-30T10:01:00+08:00' },
    );
    assert.deepEqual(
      shouldPlayCleanupThanks({
        previousAt: '2026-11-30T10:00:00+08:00',
        lastClean: { at: '2026-11-30T10:00:00+08:00' },
      }),
      { play: false, at: '2026-11-30T10:00:00+08:00' },
    );
    assert.deepEqual(
      shouldPlayCleanupThanks({
        previousAt: '2026-11-30T10:00:00+08:00',
        lastClean: { at: '2026-11-30T10:01:00+08:00', error: 'failed' },
      }),
      { play: false, at: '2026-11-30T10:01:00+08:00' },
    );
  });

  test('没有完成记录时沿用上次时间', () => {
    assert.deepEqual(shouldPlayCleanupThanks({ previousAt: 'prev', lastClean: undefined }), {
      play: false,
      at: 'prev',
    });
  });
});

describe('collectAnimationNames', () => {
  test('从成品 animations 形状里收集名字，并覆盖默认短动作', () => {
    const names = collectAnimationNames({
      idle: ['坐下喘气'],
      clicks: ['点击回应-摇尾欢跳'],
      moves: { actions: [{ name: '小步跑' }] },
      categories: [{ actions: ['摇尾巴', '伸懒腰'] }],
      events: { workStatus: ['工作状态-欢跳成功'] },
      sleep: [{ start: ['趴下睡觉'], loop: ['睡熟了'], end: ['睡醒伸懒腰'] }],
    });
    for (const name of CLEANUP_THANKS_ANIMATIONS) assert.ok(names.includes(name), name);
    assert.ok(names.includes('小步跑'));
    assert.ok(names.includes('睡熟了'));
  });
});
