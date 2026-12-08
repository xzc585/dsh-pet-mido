/**
 * 百分比尺寸解析的单元测试：钉住「size 是上限、百分比只收口」与缺省回落的边界。
 *
 * 跑法：node --experimental-strip-types --test src/shared/pet-size.test.ts
 */
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';

import {
  AGE_YEARS_DEFAULT,
  AGE_YEARS_MAX,
  AGE_YEARS_MIN,
  ageSizeFactor,
  effectivePetSizePx,
  isValidAgeYears,
  isValidSizePercent,
  normalizeAgeYears,
  resolvePetSizePx,
  SIZE_PERCENT_MIN,
} from './pet-size.ts';

describe('isValidSizePercent —— 不小于 1 的有限数（不设上限）', () => {
  test('合法：包含超过 100 的值', () => {
    for (const value of [SIZE_PERCENT_MIN, 40, 99.5, 100, 150, 400]) {
      assert.equal(isValidSizePercent(value), true, `${value} 应合法`);
    }
  });

  test('非数字与小于下限的值都不合法', () => {
    for (const value of [0, 0.5, -1, Number.NaN, Number.POSITIVE_INFINITY, '40', null, undefined, true, { a: 1 }]) {
      assert.equal(isValidSizePercent(value), false, `${String(value)} 应非法`);
    }
  });
});

describe('resolvePetSizePx —— 百分比按人物本体换算成画框宽度', () => {
  test('没配百分比 → 按默认 20：宽窗口等于 px，窄窗口被屏宽夹住', () => {
    assert.equal(resolvePetSizePx(400, undefined, 1920), 400);
    assert.equal(resolvePetSizePx(400, undefined, 375), 200);
  });

  test('窄屏：20% 人物 → 画框 200px（本体 75px = 屏宽 20%）', () => {
    assert.equal(resolvePetSizePx(462, 20, 375), 200);
  });

  test('宽屏：百分比算出的画框超过 size → 仍取 px（桌面观感不变）', () => {
    assert.equal(resolvePetSizePx(400, 40, 1920), 400);
  });

  test('刚好卡在 size 上时取该值', () => {
    // 375 × 40% = 150 本体 → 画框 400，正好等于 size
    assert.equal(resolvePetSizePx(400, 40, 375), 400);
  });

  test('视口拿不到（0 / 负数 / 非数）→ 回落到 px', () => {
    for (const width of [0, -100, Number.NaN]) {
      assert.equal(resolvePetSizePx(400, 40, width), 400, `${width} 应回落`);
    }
  });

  test('百分比非法 → 回落到 px（配置脏值不进渲染）', () => {
    for (const value of [0, 101, Number.NaN]) {
      assert.equal(resolvePetSizePx(400, value, 375), 400, `${value} 应回落`);
    }
  });

  test('平板竖屏：15% 人物 → 画框 307.2（本体 115.2 = 768 的 15%）', () => {
    assert.equal(resolvePetSizePx(462, 15, 768), 307.2);
  });
});


describe('isValidAgeYears —— 1–8 整数', () => {
  test('合法边界与中间值', () => {
    for (const value of [AGE_YEARS_MIN, 3, 5, AGE_YEARS_MAX]) {
      assert.equal(isValidAgeYears(value), true, `${value} 应合法`);
    }
  });

  test('非整数 / 越界 / 非数字都不合法', () => {
    for (const value of [0, 9, 1.5, 3.2, Number.NaN, '3', null, undefined, true]) {
      assert.equal(isValidAgeYears(value), false, `${String(value)} 应非法`);
    }
  });
});

describe('normalizeAgeYears / ageSizeFactor —— 锚点与分段线性', () => {
  test('缺省与非法 → 默认 3 岁', () => {
    assert.equal(normalizeAgeYears(undefined), AGE_YEARS_DEFAULT);
    assert.equal(normalizeAgeYears(0), AGE_YEARS_DEFAULT);
    assert.equal(normalizeAgeYears('3'), AGE_YEARS_DEFAULT);
  });

  test('锚点倍率：1→0.55、3→1、8→1.25', () => {
    assert.equal(ageSizeFactor(1), 0.55);
    assert.equal(ageSizeFactor(3), 1);
    assert.equal(ageSizeFactor(8), 1.25);
  });

  test('1→3 与 3→8 两段线性', () => {
    assert.equal(ageSizeFactor(2), 0.55 + 0.225);
    assert.equal(ageSizeFactor(5.5), 1); // 非法非整数 → 默认 3
    assert.equal(ageSizeFactor(5), 1 + (2 / 5) * 0.25);
    assert.equal(ageSizeFactor(6), 1 + (3 / 5) * 0.25);
  });

  test('effectivePetSizePx 不改写基准，只乘倍率', () => {
    assert.equal(effectivePetSizePx(462, undefined), 462);
    assert.equal(effectivePetSizePx(462, 1), 462 * 0.55);
    assert.equal(effectivePetSizePx(400, 8), 500);
  });
});
