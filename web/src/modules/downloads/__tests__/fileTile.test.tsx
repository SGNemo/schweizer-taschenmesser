// @vitest-environment jsdom
import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useUiStore } from '@/stores/ui';
import { FileTile } from '../components/FileTile';

const base = {
  name: 'a.iso',
  kind: 'disc' as const,
  pct: 44 as number | null,
  tone: 'run' as const,
  state: 'Lädt · 44 %',
  facts: [{ icon: 'file' as const, label: '2 MB von 5 MB' }],
  menu: [{ id: 'remove', label: 'Aus der Liste entfernen', onSelect: () => {} }],
  menuLabel: 'Mehr',
  current: false,
  onOpen: () => {},
};

const view = (over: Partial<Parameters<typeof FileTile>[0]> = {}) =>
  render(
    <ul>
      <FileTile {...base} {...over} />
    </ul>,
  );

beforeEach(() => useUiStore.setState({ pictures: 'playful' }));
afterEach(() => useUiStore.setState({ pictures: 'playful' }));

describe('FileTile', () => {
  it('the ring is a progressbar named after the file with the share as its value', () => {
    view();
    const bar = screen.getByRole('progressbar', { name: 'a.iso' });
    expect(bar.getAttribute('aria-valuenow')).toBe('44');
    expect(bar.getAttribute('aria-valuemin')).toBe('0');
    expect(bar.getAttribute('aria-valuemax')).toBe('100');
  });

  it('a finished file has no progressbar', () => {
    view({ tone: 'done', pct: 100, state: 'Fertig' });
    expect(screen.queryByRole('progressbar')).toBeNull();
  });

  it('an unknown size has a progressbar without a value', () => {
    view({ pct: null });
    const bar = screen.getByRole('progressbar', { name: 'a.iso' });
    expect(bar.hasAttribute('aria-valuenow')).toBe(false);
  });

  it('with "Bilder: Aufgeräumt" the ring svg is gone but the share stays in the state chip', () => {
    const ring = 'svg[viewBox="0 0 64 64"]';
    const { container, unmount } = view();
    expect(container.querySelector(ring)).not.toBeNull();
    unmount();
    useUiStore.setState({ pictures: 'tidy' });
    const tidy = view();
    expect(tidy.container.querySelector(ring)).toBeNull();
    expect(screen.getByText('Lädt · 44 %')).toBeTruthy();
    expect(screen.getByRole('progressbar', { name: 'a.iso' })).toBeTruthy();
  });

  it("the state chip takes its own icon, else the tone's", () => {
    const { unmount } = view({ tone: 'wait', stateIcon: 'clock', state: 'Wartet' });
    const own = screen.getByText('Wartet').parentElement!.querySelector('svg')!.innerHTML;
    unmount();
    view({ tone: 'wait', state: 'Wartet' });
    const fallback = screen.getByText('Wartet').parentElement!.querySelector('svg')!.innerHTML;
    expect(own).not.toBe(fallback);
  });

  it('the menu button is named "<label>: <file name>" and the name opens the detail', () => {
    const onOpen = vi.fn();
    view({ onOpen, current: true });
    expect(screen.getByRole('button', { name: 'Mehr: a.iso' })).toBeTruthy();
    const open = screen.getByRole('button', { name: 'a.iso' });
    expect(open.getAttribute('aria-current')).toBe('true');
    fireEvent.click(open);
    expect(onOpen).toHaveBeenCalledOnce();
  });
});
