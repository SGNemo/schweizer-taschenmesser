// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { LocalModelDevice, LocalModelStatus } from '@/core/platform/localModel';
import { tAi } from '@/strings.ai';
import { DeviceStrip } from './DeviceStrip';

const d = tAi.models.device;
const status = (memoryTotal: number | undefined): LocalModelStatus =>
  ({
    models: [],
    partials: [],
    devices: [
      {
        name: 'Vulkan0',
        description: 'AMD Radeon RX 9070',
        backend: 'Vulkan',
        memoryTotal,
        memoryFree: 0,
        gpu: true,
      } as LocalModelDevice,
    ],
  }) as LocalModelStatus;

describe('DeviceStrip', () => {
  it('shows the GPU without a size when its memory is unknown', () => {
    render(<DeviceStrip facts={undefined} status={status(undefined)} />);
    expect(screen.getByText(d.gpuNoMemory('AMD Radeon RX 9070'))).toBeTruthy();
    expect(screen.queryByText(/NaN/)).toBeNull();
  });

  it('shows the size when it is known', () => {
    render(<DeviceStrip facts={undefined} status={status(16 * 1024 ** 3)} />);
    expect(screen.getByText(d.gpu('AMD Radeon RX 9070', '16'))).toBeTruthy();
  });
});
