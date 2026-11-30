/**
 * 「开机自启」卡：开关独立入口 mido.exe 的当前用户开机启动项。
 *
 * 立刻写注册表，不等页面底的「保存」，也不改宠物配置。
 * @module dsh-pet/src/client/settings/autostart-card
 */
import type { FunctionComponent } from 'react';
import { ROUTE_PATH } from '../../shared/constants.ts';
import type { SettingsRuntime } from './runtime.ts';
import { makeUiKit } from './ui.ts';

/** 开机自启卡的输入。 */
export interface AutostartCardProps {
  /** 宠物配置正在保存时禁用开关。 */
  readonly busy: boolean;
}

/** 接口返回的自启状态。 */
export interface AutostartStatus {
  ok?: boolean;
  enabled?: boolean;
  available?: boolean;
  exePath?: string;
  message?: string;
}

async function requestAutostart(init?: RequestInit): Promise<AutostartStatus> {
  const response = await fetch(ROUTE_PATH + '/autostart', { cache: 'no-store', ...init });
  const body = (await response.json().catch(() => null)) as AutostartStatus | null;
  if (!body) return { ok: false, available: false, message: 'autostartUnavailable' };
  return response.ok ? body : { ...body, ok: false };
}

/** 读取当前开机自启状态。 */
export async function fetchAutostartStatus(): Promise<AutostartStatus> {
  return requestAutostart();
}

/** 打开或关闭开机自启。 */
export async function saveAutostartEnabled(enabled: boolean): Promise<AutostartStatus> {
  return requestAutostart({
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ enabled }),
  });
}

/**
 * 造开机自启卡。
 *
 * @param rt - 注入的 react 能力与翻译函数。
 * @returns 卡片组件。
 */
export function makeAutostartCard(rt: SettingsRuntime): FunctionComponent<AutostartCardProps> {
  const { h, useEffect, useState, t } = rt;
  const { cardHead, toggleCell } = makeUiKit({ h, t });

  return function AutostartCard(props: AutostartCardProps) {
    const [status, setStatus] = useState<AutostartStatus | null>(null);
    const [pending, setPending] = useState(false);

    useEffect(() => {
      let cancelled = false;
      void fetchAutostartStatus().then((next) => {
        if (!cancelled) setStatus(next);
      });
      return () => {
        cancelled = true;
      };
    }, []);

    const available = status?.available === true;
    const enabled = status?.enabled === true;
    const disabled = props.busy || pending || !status || status.available === false;
    const message = !status
      ? ''
      : status.available === false
        ? t('autostartUnavailable')
        : String(status.message ?? '');

    const onToggle = (value: boolean): void => {
      if (disabled) return;
      setPending(true);
      void saveAutostartEnabled(value)
        .then((next) => setStatus(next))
        .finally(() => setPending(false));
    };

    return h('div', {
      className: 'dsh-pet-cfg__card',
      children: [
        cardHead(t('autostartTitle'), t('autostartHint')),
        toggleCell('autostartToggle', enabled && available, disabled, onToggle),
        message
          ? h('p', {
              className: 'dsh-pet-cfg__hint',
              children: message,
            })
          : null,
      ],
    });
  };
}
