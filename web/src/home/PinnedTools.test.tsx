// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { allTools } from '@/core/tools/registry';
import type { ToolsState } from '@/core/tools/state';
import { useUiStore } from '@/stores/ui';
import { PinnedTools } from './PinnedTools';

const state = vi.hoisted(() => ({ current: undefined as unknown }));
vi.mock('@/core/tools/state', () => ({ useTools: () => state.current }));

const pick = (...ids: string[]) => ids.map((id) => allTools.find((x) => x.id === id)!);
const reorderPinned = vi.fn(() => Promise.resolve());
const withPinned = (ids: string[]) => {
  state.current = { pinned: pick(...ids), reorderPinned } as unknown as ToolsState;
};
const chips = () => Array.from(document.querySelectorAll<HTMLElement>('[data-pinned-tool]'));
const order = () => chips().map((c) => c.dataset.pinnedTool);

beforeEach(() => {
  reorderPinned.mockClear();
  useUiStore.setState({ toolsOpen: false, activeTool: null });
});
afterEach(() => {
  cleanup();
  state.current = undefined;
});

describe('PinnedTools', () => {
  it('renders nothing while the tools load or nothing is pinned', () => {
    const { container, rerender } = render(<PinnedTools />);
    expect(container.firstChild).toBeNull();
    withPinned([]);
    rerender(<PinnedTools />);
    expect(container.firstChild).toBeNull();
  });

  it('shows the chips in the stored order, named after their tools', () => {
    withPinned(['qr', 'calc', 'dice']);
    render(<PinnedTools />);
    expect(screen.getByTestId('pinned-tools')).toBeInTheDocument();
    expect(order()).toEqual(['qr', 'calc', 'dice']);
    expect(screen.getByRole('button', { name: /QR/ })).toBeInTheDocument();
  });

  it('a click opens the tool', () => {
    withPinned(['qr', 'calc']);
    render(<PinnedTools />);
    fireEvent.click(chips()[1]!);
    const launch = screen.getByTestId('tool-launch');
    expect(launch.dataset.tool).toBe('calc');
    // the toolbox panel stays closed: the tool starts on its own
    expect(useUiStore.getState().toolsOpen).toBe(false);
  });

  it('Alt+ArrowRight moves a chip one place later, saves the order and says where it stands', () => {
    withPinned(['qr', 'calc', 'dice']);
    render(<PinnedTools />);
    fireEvent.keyDown(chips()[0]!, { key: 'ArrowRight', altKey: true });
    expect(reorderPinned).toHaveBeenCalledWith(['calc', 'qr', 'dice']);
    // shown at once, before the stored order has caught up
    expect(order()).toEqual(['calc', 'qr', 'dice']);
    expect(document.querySelector('[aria-live="polite"]')!.textContent).toMatch(/2/);
  });

  it('Alt+ArrowLeft moves earlier; at the ends and without Alt nothing moves', () => {
    withPinned(['qr', 'calc', 'dice']);
    render(<PinnedTools />);
    // at the ends the key is still taken (false = default prevented): Alt+← would go "back" in the browser
    expect(fireEvent.keyDown(chips()[0]!, { key: 'ArrowLeft', altKey: true })).toBe(false);
    expect(fireEvent.keyDown(chips()[2]!, { key: 'ArrowRight', altKey: true })).toBe(false);
    fireEvent.keyDown(chips()[1]!, { key: 'ArrowRight' });
    expect(reorderPinned).not.toHaveBeenCalled();
    fireEvent.keyDown(chips()[2]!, { key: 'ArrowLeft', altKey: true });
    expect(reorderPinned).toHaveBeenCalledWith(['qr', 'dice', 'calc']);
  });
});
