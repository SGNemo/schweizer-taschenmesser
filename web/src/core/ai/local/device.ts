/**
 * Reads the device facts the model fit rules (`fit.ts`) work on. Every source may be missing or fail:
 * that fact is then left out, the call never throws.
 */
import { getPlatform } from '@/core/platform';
import type { DeviceFacts } from './fit';

/** Total RAM of this device; `undefined` where the platform cannot tell. */
export async function readRamBytes(): Promise<number | undefined> {
  try {
    const system = getPlatform().system;
    if (!system.supported) return undefined;
    return (await system.info()).memory.totalBytes;
  } catch {
    return undefined;
  }
}

export async function readDeviceFacts(): Promise<DeviceFacts> {
  const platform = getPlatform();
  const [ramBytes, status] = await Promise.all([
    readRamBytes(),
    platform.localModel.status().catch(() => undefined),
  ]);
  const gpus = (status?.devices ?? []).filter((d) => d.gpu).map((d) => d.memoryTotal);
  return {
    ramBytes,
    vramBytes: gpus.length > 0 ? Math.max(...gpus) : undefined,
    freeBytes: status?.freeBytes,
    phone: platform.kind === 'android',
  };
}
