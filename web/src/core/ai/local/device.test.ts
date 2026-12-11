import { afterEach, describe, expect, it } from 'vitest';
import { setPlatform } from '@/core/platform';
import { createFakeLocalModel } from '@/core/platform/fakeLocalModel';
import type { LocalModelDevice } from '@/core/platform/localModel';
import { createWebPlatform } from '@/core/platform/web';
import { deviceMemoryBytes, readDeviceFacts } from './device';

const GIB = 1024 ** 3;
const gpu = (memoryTotal: number | undefined): LocalModelDevice =>
  ({
    name: 'Vulkan0',
    description: 'Beispiel-Grafik',
    backend: 'Vulkan',
    memoryTotal,
    memoryFree: 0,
    gpu: true,
  }) as LocalModelDevice;

function withDevices(devices: LocalModelDevice[]) {
  const fake = createFakeLocalModel();
  setPlatform({
    ...createWebPlatform(),
    kind: 'desktop',
    localModel: {
      ...fake,
      status: async () => ({ ...(await fake.status()), devices }),
    },
  });
}

afterEach(() => setPlatform(createWebPlatform()));

describe('deviceMemoryBytes', () => {
  it('keeps a reported size', () => {
    expect(deviceMemoryBytes(gpu(16 * GIB))).toBe(16 * GIB);
  });

  it('is undefined when the driver reports nothing usable', () => {
    for (const bad of [undefined, 0, -1, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(deviceMemoryBytes(gpu(bad))).toBeUndefined();
    }
  });
});

describe('readDeviceFacts', () => {
  it('leaves vramBytes out (never NaN) when the GPU memory is unknown', async () => {
    withDevices([gpu(undefined)]);
    expect((await readDeviceFacts()).vramBytes).toBeUndefined();
    withDevices([gpu(0)]);
    expect((await readDeviceFacts()).vramBytes).toBeUndefined();
  });

  it('takes the largest known GPU and skips the unknown one', async () => {
    withDevices([gpu(undefined), gpu(8 * GIB), gpu(4 * GIB)]);
    expect((await readDeviceFacts()).vramBytes).toBe(8 * GIB);
  });
});
