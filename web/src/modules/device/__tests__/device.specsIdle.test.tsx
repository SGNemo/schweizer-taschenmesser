// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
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
  it('renders nothing and reads nothing when idle without info', () => {
    const info = vi.fn(createFakeSystem().info);
    use({ ...createFakeSystem(), info });
    const { container } = render(<SpecsBlock info={null} desktop idle />);
    expect(container).toBeEmptyDOMElement();
    expect(screen.queryByTestId('device-specs')).toBeNull();
    expect(info).not.toHaveBeenCalled();
  });

  it('shows a skeleton while a reading is on its way (not idle, no info)', () => {
    const info = vi.fn(createFakeSystem().info);
    use({ ...createFakeSystem(), info });
    render(<SpecsBlock info={null} desktop idle={false} />);
    const block = screen.getByTestId('device-specs');
    expect(block).not.toHaveTextContent('Beispiel-Prozessor 3000');
    expect(block.querySelector('dl')).toBeNull();
    expect(info).not.toHaveBeenCalled();
  });

  it('shows the specs from the given info', async () => {
    const fake = createFakeSystem();
    use(fake);
    render(<SpecsBlock info={await fake.info()} desktop idle={false} />);
    expect(screen.getByTestId('device-specs')).toHaveTextContent('Beispiel-Prozessor 3000');
  });
});
