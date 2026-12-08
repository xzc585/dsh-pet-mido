/**
 * 宠物实际渲染宽度的解析：把「像素上限 + 人物占屏百分比」合成画框宽度（px）。
 *
 * 百分比说的是**人物本体**占屏宽多少，而 stage 是 16:9 画框、两侧各留 0.3125 的透明边，
 * 所以换算要除以人物占画框的比例（{@link BODY_WIDTH_RATIO}）。纯函数，不读 DOM。
 * @module dsh-pet/src/shared/pet-size
 */
import { HIT_BOX } from './constants.ts';

/** 人物本体宽度占画框宽度的比例；由命中框反推（240/640），不在别处再写一份 0.375。 */
const BODY_WIDTH_RATIO = (HIT_BOX.x1 - HIT_BOX.x0) / 640;

/** 百分比下限（%）：小于它等于没写。不设上限——填 150 就是「人物比屏还宽」，由 `size` 决定画框最终多大。 */
export const SIZE_PERCENT_MIN = 1;

/** 默认值：人物占屏宽的 20%——小屏不糊脸，宽屏下实际仍被 `size` 这个画框上限夹住。 */
export const SIZE_PERCENT_DEFAULT = 20;

/**
 * 百分比是否可用：必须是有限数字，且不小于下限。
 *
 * @param value - 配置里的原始值，可能未定义。
 * @returns 可用时 true 并把类型收窄为 number；`undefined`、字符串、`NaN`、`< 1` 均为 false。
 */
export function isValidSizePercent(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= SIZE_PERCENT_MIN;
}

/**
 * 取本次挂载使用的宽度。
 *
 * @param sizePx - 配置里的画框宽度，同时是百分比的上限（百分比算出的画框超过它就取它）。
 * @param sizePercent - 人物占屏宽的百分比；缺省按 {@link SIZE_PERCENT_DEFAULT} 处理。
 * @param viewportWidthPx - 调用时刻的视口宽（CSS 像素）；非正数表示拿不到，直接回落到 `sizePx`。
 * @returns 实际渲染的画框宽度，单位 px。
 */
export function resolvePetSizePx(sizePx: number, sizePercent: number | undefined, viewportWidthPx: number): number {
  const percent = sizePercent ?? SIZE_PERCENT_DEFAULT;
  if (!isValidSizePercent(percent)) return sizePx;
  if (!Number.isFinite(viewportWidthPx) || viewportWidthPx <= 0) return sizePx;
  const bodyWidthPx = (viewportWidthPx * percent) / 100;
  return Math.min(sizePx, bodyWidthPx / BODY_WIDTH_RATIO);
}


/** 年龄（岁）下限：小于它或未写时按默认处理。 */
export const AGE_YEARS_MIN = 1;

/** 年龄（岁）上限。 */
export const AGE_YEARS_MAX = 8;

/** 缺省年龄：对应体型倍率 1.0（与现有 pets[].size 观感一致）。 */
export const AGE_YEARS_DEFAULT = 3;

/**
 * 年龄是否可用：必须是 1–8 的整数。
 *
 * @param value - 配置里的原始值，可能未定义。
 * @returns 可用时 true 并把类型收窄为 number。
 */
export function isValidAgeYears(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= AGE_YEARS_MIN && value <= AGE_YEARS_MAX;
}

/**
 * 取本次渲染使用的年龄：合法整数直接用；否则回落到 {@link AGE_YEARS_DEFAULT}。
 *
 * @param value - 配置里的原始值。
 * @returns 1–8 的整数年龄。
 */
export function normalizeAgeYears(value: unknown): number {
  return isValidAgeYears(value) ? value : AGE_YEARS_DEFAULT;
}

/**
 * 年龄 → 体型倍率：1→0.55、3→1.0、8→1.25，两段线性插值。
 *
 * 只改显示缩放，不改 pets[].size 存盘值，也不换动画素材。
 *
 * @param ageYears - 年龄（岁）；非法时按默认 3 岁处理。
 * @returns 乘在画框基准宽度上的倍率。
 */
export function ageSizeFactor(ageYears: unknown): number {
  const age = normalizeAgeYears(ageYears);
  if (age <= 3) {
    // 1 → 0.55，3 → 1.0
    return 0.55 + ((age - 1) / 2) * 0.45;
  }
  // 3 → 1.0，8 → 1.25
  return 1.0 + ((age - 3) / 5) * 0.25;
}

/**
 * 基准画框宽 × 年龄体型倍率（尚未套屏幕百分比上限）。
 *
 * @param baseSizePx - 配置里的 pets[].size（基准，不因年龄改写）。
 * @param ageYears - 可选年龄；缺省按 {@link AGE_YEARS_DEFAULT}。
 * @returns 应用体型倍率后的画框宽（px）。
 */
export function effectivePetSizePx(baseSizePx: number, ageYears?: unknown): number {
  return baseSizePx * ageSizeFactor(ageYears);
}
