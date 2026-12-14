// @vitest-environment jsdom
import { act, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { NavTree } from '@/core/modules/areas';
import { t } from '@/strings';
import { useUiStore } from '@/stores/ui';
import { BottomNav, nextToTopShown } from './BottomNav';

/** QA 8 M9: long pages on the phone get a way back to their start. */
const tree: NavTree = {
  favourites: [],
  areas: [
    {
      id: 'plan',
      label: 'Planen',
      icon: 'calendar',
      to: '/planen',
      items: [{ to: '/todos', label: 'ToDos', icon: 'checklist', moduleId: 'todos' }],
    },
  ],
};

const VH = 800;
const step = (shown: boolean, prevY: number, y: number) =>
  nextToTopShown({ shown, y, prevY, viewport: VH });

describe('nextToTopShown', () => {
  it('appears only when scrolling back up more than two screen heights down', () => {
    expect(step(false, 1500, 1400)).toBe(false);
    expect(step(false, 1700, 1600)).toBe(false);
    expect(step(false, 2000, 1700)).toBe(true);
  });
  it('stays while going up, goes on scrolling down and at the top', () => {
    expect(step(true, 1700, 900)).toBe(true);
    expect(step(true, 900, 1000)).toBe(false);
    expect(step(true, 100, 0)).toBe(false);
  });
  it('a finger’s jitter changes nothing', () => {
    expect(step(true, 2000, 2003)).toBe(true);
    expect(step(false, 2000, 1997)).toBe(false);
  });
});

function asPhone(phone: boolean) {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: phone && query.includes('max-width'),
    media: query,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  }));
}

function scrollTo(y: number) {
  act(() => {
    document.documentElement.scrollTop = y;
    window.dispatchEvent(new Event('scroll'));
  });
}

const main = document.createElement('main');
main.id = 'main';
main.tabIndex = -1;

beforeEach(() => {
  // jsdom has no scrolling element of its own: the phone's page scrolls in the document's.
  Object.defineProperty(document, 'scrollingElement', {
    value: document.documentElement,
    configurable: true,
  });
  document.body.append(main);
  window.innerHeight = VH;
  document.documentElement.scrollTop = 0;
  useUiStore.setState({ toasts: [] });
  window.scrollTo = vi.fn() as unknown as typeof window.scrollTo;
});

afterEach(() => {
  main.remove();
  vi.unstubAllGlobals();
});

function Path() {
  return <p data-testid="path">{useLocation().pathname}</p>;
}

function nav(path = '/todos', withTree: NavTree = tree) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <BottomNav tree={withTree} onMore={() => undefined} />
      <Path />
    </MemoryRouter>,
  );
}

describe('„Nach oben“ on the phone', () => {
  it('shows on scrolling back up far down, jumps to the start and puts the focus there', () => {
    asPhone(true);
    nav();
    scrollTo(2400);
    expect(screen.queryByRole('button', { name: t.nav.toTop })).toBeNull();
    scrollTo(2200);
    const button = screen.getByRole('button', { name: t.nav.toTop });
    fireEvent.click(button);
    expect(window.scrollTo).toHaveBeenCalledWith(expect.objectContaining({ top: 0 }));
    expect(document.activeElement).toBe(main);
    expect(screen.queryByRole('button', { name: t.nav.toTop })).toBeNull();
    // The glide up after the tap does not bring it back.
    scrollTo(1500);
    expect(screen.queryByRole('button', { name: t.nav.toTop })).toBeNull();
  });

  it('gives way to a toast', () => {
    asPhone(true);
    nav();
    scrollTo(2400);
    scrollTo(2200);
    expect(screen.getByRole('button', { name: t.nav.toTop })).toBeInTheDocument();
    act(() => useUiStore.setState({ toasts: [{ id: 1, message: 'Gespeichert' }] }));
    expect(screen.queryByRole('button', { name: t.nav.toTop })).toBeNull();
  });

  it('is never there on the desktop', () => {
    asPhone(false);
    nav();
    scrollTo(2400);
    scrollTo(2200);
    expect(screen.queryByRole('button', { name: t.nav.toTop })).toBeNull();
  });

  it('a tap on the active entry far down goes to the start; at the top it navigates as before', () => {
    asPhone(true);
    nav();
    const active = screen.getByRole('link', { name: 'Planen' });
    expect(active).toHaveAttribute('aria-current', 'page');
    scrollTo(1200);
    fireEvent.click(active);
    expect(window.scrollTo).toHaveBeenCalledWith(expect.objectContaining({ top: 0 }));
    expect(document.activeElement).toBe(main);
    expect(screen.getByTestId('path')).toHaveTextContent('/todos');
    scrollTo(0);
    vi.mocked(window.scrollTo).mockClear();
    fireEvent.click(active);
    expect(window.scrollTo).not.toHaveBeenCalled();
    expect(screen.getByTestId('path')).toHaveTextContent('/planen');
  });

  it('an active area entry that leads elsewhere (the planner, from the ToDos) keeps navigating', () => {
    asPhone(true);
    const withPlanner: NavTree = {
      ...tree,
      areas: [
        {
          ...tree.areas[0]!,
          items: [
            { to: '/planner', label: 'Planer', icon: 'calendar', moduleId: 'planner' },
            ...tree.areas[0]!.items,
          ],
        },
      ],
    };
    nav('/todos', withPlanner);
    scrollTo(1200);
    fireEvent.click(screen.getByRole('link', { name: 'Planen' }));
    expect(window.scrollTo).not.toHaveBeenCalled();
    expect(screen.getByTestId('path')).toHaveTextContent('/planen');
  });

  it('an entry that is not the current page keeps navigating, also far down', () => {
    asPhone(true);
    nav();
    scrollTo(1200);
    fireEvent.click(screen.getByRole('link', { name: t.nav.home }));
    expect(window.scrollTo).not.toHaveBeenCalled();
    expect(screen.getByTestId('path')).toHaveTextContent(/^\/$/);
  });
});
