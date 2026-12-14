/**
 * Reads the device facts the model fit rules (`fit.ts`) work on. Every source may be missing or fail:
 * that fact is then left out, the call never throws.
 */
import { getPlatform } from '@/core/platform';
import type { LocalModelDevice } from '@/core/platform/localModel';
import type { DeviceFacts } from './fit';

/**
 * A device's memory in bytes, or `undefined` when the driver did not report it (missing, 0 or not a
 * number; some GPU backends report nothing). Never NaN: the result feeds the fit rules.
 */
export function deviceMemoryBytes(
  device: Pick<LocalModelDevice, 'memoryTotal'>,
): number | undefined {
  const bytes = device.memoryTotal;
  return typeof bytes === 'number' && Number.isFinite(bytes) && bytes > 0 ? bytes : undefined;
}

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
  const gpus = (status?.devices ?? [])
    .filter((d) => d.gpu)
    .map(deviceMemoryBytes)
    .filter((b): b is number => b !== undefined);
  return {
    ramBytes,
    vramBytes: gpus.length > 0 ? Math.max(...gpus) : undefined,
    freeBytes: status?.freeBytes,
    phone: platform.kind === 'android',
  };
}
