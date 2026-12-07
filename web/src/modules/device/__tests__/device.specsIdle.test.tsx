// @vitest-environment jsdom
import { render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { setPlatform } from '@/core/platform';
import { createFakeSystem } from '@/core/platform/fakeSystem';
import type { SystemService } from '@/core/platform/system';
import { createWebPlatform } from '@/core/platform/web';
import { SpecsBlock } from '../components/Specs';

function use(system: SystemService) {
  setPlatform({ ...createWebPlatform(), kind: 'desktop', isNative: true, system });
}
afterEach(() => setPlatform(undefined));

describe('SpecsBlock without a live reading', () => {
  it('reads the system once when idle and shows the specs', async () => {
    const fake = createFakeSystem();
    const info = vi.fn(fake.info);
    use({ ...fake, info });
    render(<SpecsBlock info={null} desktop idle />);
    await waitFor(() => expect(screen.getByTestId('device-specs')).toBeVisible());
    expect(screen.getByTestId('device-specs')).toHaveTextContent('Beispiel-Prozessor 3000');
    expect(info).toHaveBeenCalledTimes(1);
  });

  it('renders nothing when that single read fails', async () => {
    const info = vi.fn(async () => {
      throw new Error('no system');
    });
    use({ ...createFakeSystem(), info });
    const { container } = render(<SpecsBlock info={null} desktop idle />);
    await waitFor(() => expect(info).toHaveBeenCalled());
    await waitFor(() => expect(container).toBeEmptyDOMElement());
  });
});
