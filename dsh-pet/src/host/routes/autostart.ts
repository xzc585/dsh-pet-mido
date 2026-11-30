/**
 * 独立入口开机自启的 HTTP 口：给「桌宠配置」与独立设置页使用。
 *
 * GET  /autostart         查看是否已打开
 * POST /autostart         { enabled: boolean } 即时写入当前用户的开机启动项
 *
 * 不改宠物配置，也不会动 dog-config.json。
 * @module dsh-pet/src/host/routes/autostart
 */
import { readAutostart, writeAutostart } from '../autostart.ts';
import type { PetRouteDeps, RouteInput } from './types.ts';
import type { RouteResult } from '../http.ts';
import { invalidJson, methodNotAllowed, okResult } from './result.ts';

function isAutostartPath(rest: string): boolean {
  return rest === 'autostart';
}

/** 开机自启：未命中返回 undefined。 */
export async function handleAutostartRoutes(_deps: PetRouteDeps, input: RouteInput): Promise<RouteResult | undefined> {
  if (!isAutostartPath(input.rest)) return undefined;
  if (input.rest === 'autostart' && input.method === 'GET') {
    return okResult(await readAutostart());
  }
  if (input.rest === 'autostart' && input.method === 'POST') {
    let parsed: unknown;
    try {
      parsed = input.body ? JSON.parse(input.body) : null;
    } catch {
      return invalidJson();
    }
    if (
      !parsed ||
      typeof parsed !== 'object' ||
      Array.isArray(parsed) ||
      typeof (parsed as { enabled?: unknown }).enabled !== 'boolean'
    ) {
      return invalidJson('开机自启设置格式无效');
    }
    return okResult(await writeAutostart((parsed as { enabled: boolean }).enabled));
  }
  return methodNotAllowed();
}
